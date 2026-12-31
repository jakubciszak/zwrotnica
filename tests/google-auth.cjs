'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {generateKeyPairSync,sign,createHash}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {createServer}=require('../online-server/server.cjs');
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const origin='https://switchyard.example.test',clientId='test.apps.googleusercontent.com',prefix='/api/v1/auth/google';
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function jwt(claims){const payload=b64({alg:'RS256',kid:'key'})+'.'+b64(claims);return payload+'.'+sign('RSA-SHA256',Buffer.from(payload),privateKey).toString('base64url');}
async function fixture(t,{disabled=false,dbPath=':memory:'}={}){
    let now=new Date('2026-12-23T12:00:00Z'),exchanges=0;const codes=new Map();
    const fetchImpl=async(url,options)=>{
        if(url==='https://www.googleapis.com/oauth2/v3/certs')return new Response(JSON.stringify({keys:[{...publicKey.export({format:'jwk'}),kid:'key',alg:'RS256',use:'sig'}]}),{headers:{'cache-control':'max-age=300'}});
        assert.equal(url,'https://oauth2.googleapis.com/token');exchanges++;
        const p=options.body,record=codes.get(p.get('code'));
        assert.ok(record);assert.equal(p.get('client_secret'),'secret-test');assert.equal(p.get('client_id'),clientId);
        assert.equal(p.get('redirect_uri'),origin+prefix+'/callback');
        assert.equal(createHash('sha256').update(p.get('code_verifier')).digest('base64url'),record.challenge);
        let token=jwt(record.claims);
        if(record.invalidSignature)token=token.slice(0,token.lastIndexOf('.')+1)+Buffer.alloc(256).toString('base64url');
        return new Response(JSON.stringify({id_token:token}));
    };
    const server=createServer({dbPath,clock:()=>now,googleOptions:disabled?{}:{clientId,clientSecret:'secret-test',publicBaseUrl:origin,fetchImpl}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
    const base='http://127.0.0.1:'+server.address().port;
    async function req(path,{method='GET',token,data,cookie,form,requestOrigin}={}){
        const headers={};if(token)headers.authorization='Bearer '+token;if(cookie)headers.cookie=cookie;
        if(requestOrigin)headers.origin=requestOrigin;
        if(data!==undefined)headers['content-type']='application/json';
        if(form)headers['content-type']='application/x-www-form-urlencoded';
        return fetch(base+path,{method,headers,body:form|| (data!==undefined?JSON.stringify(data):undefined),redirect:'manual'});
    }
    const post=(path,data={},token)=>req(prefix+path,{method:'POST',data,token});
    async function begin(token){
        const r=await post('/start',{},token);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
        const b=await r.json();assert.match(b.verificationCode,/^\d{6}$/);assert.match(b.pollSecret,/^[A-Za-z0-9_-]{43}$/);
        assert.equal(new URL(b.browserUrl).origin,origin);assert.ok(!b.browserUrl.includes(b.pollSecret));return b;
    }
    async function launch(b){
        const r=await req(new URL(b.browserUrl).pathname+new URL(b.browserUrl).search);
        assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/);
        const cookie=r.headers.get('set-cookie').split(';')[0],html=await r.text();
        const state=html.match(/name="state" value="([^"]+)"/)[1];
        return {cookie,state};
    }
    async function confirm(b,{cookie,state},code=b.verificationCode){
        return req(prefix+'/confirm',{method:'POST',cookie,requestOrigin:origin,form:new URLSearchParams({state,code})});
    }
    async function verifyFlow(b,sub='google-user-1',overrides={},invalidSignature=false){
        let browser,r;
        if(b.verificationCode===undefined){
            r=await req(new URL(b.browserUrl).pathname+new URL(b.browserUrl).search);assert.equal(r.status,303);
            browser={cookie:r.headers.get('set-cookie').split(';')[0],state:new URL(r.headers.get('location')).searchParams.get('state')};
        }else{browser=await launch(b);r=await confirm(b,browser);assert.equal(r.status,303);}
        const url=new URL(r.headers.get('location')),q=url.searchParams;
        assert.equal(url.origin,'https://accounts.google.com');assert.equal(q.get('scope'),'openid');assert.equal(q.get('code_challenge_method'),'S256');assert.equal(q.get('state'),browser.state);
        const code='code-'+codes.size;
        codes.set(code,{challenge:q.get('code_challenge'),invalidSignature,claims:{iss:'https://accounts.google.com',aud:clientId,sub,iat:Math.floor(+now/1000),exp:Math.floor(+now/1000)+3600,nonce:q.get('nonce'),...overrides}});
        const cb=prefix+'/callback?'+new URLSearchParams({state:browser.state,code});
        const forged=await req(cb);assert.equal(forged.status,400);
        const valid=await req(cb,{cookie:browser.cookie});
        return {valid,cb,cookie:browser.cookie};
    }
    return {req,post,begin,launch,confirm,verifyFlow,setNow:v=>{now=v;},getExchanges:()=>exchanges,now:()=>now};
}
test('Disabled configuration, CORS and authentication are fail-closed',async t=>{
    const f=await fixture(t,{disabled:true});
    assert.deepEqual(await(await f.req(prefix+'/enabled')).json(),{enabled:false});
    assert.equal((await f.post('/start')).status,503);
    assert.equal((await f.req(prefix+'/start',{method:'POST',data:{},requestOrigin:'https://attacker.example'})).status,403);
    assert.equal((await f.post('/logout')).status,401);
});
test('Google OIDC links an existing guest without losing scores, grants independent sessions and revokes only current session',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'switchyard-google-')),dbPath=join(dir,'test.db');
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const f=await fixture(t,{dbPath});
    const guest=await(await f.req('/api/v1/players',{method:'POST',data:{}})).json();
    const db=new DatabaseSync(dbPath);const player=db.prepare('SELECT id FROM players WHERE alias=?').get(guest.alias).id;
    db.prepare('INSERT INTO results VALUES (?,?,?,?,?,?)').run('d:2026-12-23',player,100,5,3,f.now().toISOString());db.close();
    assert.deepEqual(await(await f.req(prefix+'/enabled')).json(),{enabled:true});
    const a=await f.begin(guest.token);
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret})).status,202);
    const {valid,cb,cookie}=await f.verifyFlow(a);assert.equal(valid.status,200);assert.doesNotMatch(await valid.text(),/token|pollSecret/);
    const completed=await f.post('/finish',{pollSecret:a.pollSecret});
    assert.equal(completed.status,200);const linked=await completed.json();
    assert.equal(linked.alias,guest.alias);assert.equal(linked.googleLinked,true);assert.equal(linked.retainedGuest,true);
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret})).status,410);
    assert.equal((await f.req(cb,{cookie})).status,400);
    assert.equal(f.getExchanges(),1);
    const b=await f.begin();assert.equal((await f.verifyFlow(b)).valid.status,200);
    const second=await(await f.post('/finish',{pollSecret:b.pollSecret})).json();
    assert.equal(second.alias,linked.alias);assert.notEqual(second.token,linked.token);assert.equal(second.retainedGuest,false);
    const me=async token=>f.req('/api/v1/me',{token});
    assert.deepEqual(await(await me(guest.token)).json(),{alias:guest.alias,googleLinked:true,googleSession:false});
    assert.deepEqual(await(await me(linked.token)).json(),{alias:guest.alias,googleLinked:true,googleSession:true});
    const daily=await(await f.req('/api/v1/daily',{token:second.token})).json();assert.deepEqual(daily.own,{points:100,moves:5,stars:3});
    assert.equal((await f.post('/logout',{},guest.token)).status,409);
    assert.equal((await f.post('/logout',{},linked.token)).status,200);
    assert.equal((await me(linked.token)).status,401);assert.equal((await me(second.token)).status,200);assert.equal((await me(guest.token)).status,200);
    f.setNow(new Date('2027-06-01T12:00:00Z'));
    assert.equal((await me(second.token)).status,200);
    assert.equal((await f.req('/api/v1/me',{token:second.token,method:'DELETE'})).status,200);
    assert.equal((await me(guest.token)).status,401);assert.equal((await me(second.token)).status,401);
});
test('Conflicting guest and linked identities are rejected without replacing accounts',async t=>{
    const f=await fixture(t);
    const a=await f.begin();assert.equal((await f.verifyFlow(a)).valid.status,200);
    const google=await(await f.post('/finish',{pollSecret:a.pollSecret})).json();
    const guest=await(await f.req('/api/v1/players',{method:'POST',data:{}})).json();
    const b=await f.begin(guest.token);assert.equal((await f.verifyFlow(b)).valid.status,200);
    assert.equal((await f.post('/finish',{pollSecret:b.pollSecret})).status,409);
    const c=await f.begin(google.token);assert.equal((await f.verifyFlow(c,'different-google-sub')).valid.status,200);
    assert.equal((await f.post('/finish',{pollSecret:c.pollSecret})).status,409);
    assert.equal((await(await f.req('/api/v1/me',{token:guest.token})).json()).googleLinked,false);
    assert.equal((await(await f.req('/api/v1/me',{token:google.token})).json()).googleLinked,true);
});
test('Verification code, expiry, launch replay and polling capability',async t=>{
    const f=await fixture(t);
    const a=await f.begin(),browser=await f.launch(a);
    assert.equal((await f.req(new URL(a.browserUrl).pathname+new URL(a.browserUrl).search)).status,400);
    assert.equal((await f.confirm(a,{...browser,cookie:''})).status,400);
    for(let i=0;i<5;i++)assert.equal((await f.confirm(a,browser,a.verificationCode==='000000'?'111111':'000000')).status,400);
    assert.equal((await f.confirm(a,browser)).status,429);
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret})).status,400);
    const b=await f.begin();f.setNow(new Date('2026-12-23T12:11:00Z'));
    assert.equal((await f.post('/finish',{pollSecret:b.pollSecret})).status,410);
    assert.equal((await f.req(new URL(b.browserUrl).pathname+new URL(b.browserUrl).search)).status,400);
    assert.equal((await f.post('/finish',{pollSecret:'x'.repeat(43)})).status,410);
});
test('Reject signed wrong issuer, audience, nonce, expired ID tokens and invalid signatures',async t=>{
    const f=await fixture(t);
    for(const override of [{iss:'https://attacker.example'},{aud:'wrong.apps.googleusercontent.com'},{nonce:'wrong'},{exp:1},{}]){
        const a=await f.begin(),{valid}=await f.verifyFlow(a,'google-user-1',override,Object.keys(override).length===0);
        assert.equal(valid.status,400);
        assert.equal((await f.post('/finish',{pollSecret:a.pollSecret})).status,400);
    }
});

test('Native verified return proof is required in addition to original device secret; no code or session token in URL',async t=>{
    const f=await fixture(t);
    const guest=await(await f.req('/api/v1/players',{method:'POST',data:{}})).json();
    const start=async(token)=>{
        const r=await f.post('/native-start',{},token);assert.equal(r.status,200);const b=await r.json();
        assert.equal(b.verificationCode,undefined);assert.match(b.pollSecret,/^[A-Za-z0-9_-]{43}$/);assert.ok(!b.browserUrl.includes(b.pollSecret));return b;
    };
    const a=await start(guest.token),b=await start();
    const first=await f.verifyFlow(a,'native-user'),second=await f.verifyFlow(b,'native-user-two');
    const returned=first.valid.headers.get('location');assert.equal(first.valid.status,303);
    const url=new URL(returned),proof=url.searchParams.get('proof'),otherProof=new URL(second.valid.headers.get('location')).searchParams.get('proof');
    assert.equal(url.origin,origin);assert.equal(url.pathname,prefix+'/app-return');assert.match(proof,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(proof,otherProof);assert.ok(!returned.includes(a.pollSecret));
    // Knowing a launch URL and polling secret is insufficient after a victim chooses their Google account.
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret})).status,403);
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret,proof:otherProof})).status,403);
    assert.equal((await f.post('/finish',{pollSecret:b.pollSecret,proof})).status,403);
    assert.equal((await f.post('/finish',{pollSecret:'x'.repeat(43),proof})).status,410);
    assert.equal((await f.req(first.cb,{cookie:first.cookie})).status,400);
    const done=await f.post('/finish',{pollSecret:a.pollSecret,proof});assert.equal(done.status,200);const linked=await done.json();assert.equal(linked.alias,guest.alias);assert.equal(linked.retainedGuest,true);
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret,proof})).status,410);
    assert.equal((await f.req(url.pathname+url.search)).status,400);
    assert.equal((await f.post('/finish',{pollSecret:b.pollSecret,proof:otherProof})).status,200);
});
test('Native path rejects wrong nonce, expires, and cannot bypass ordinary web confirmation',async t=>{
    const f=await fixture(t),native=await(await f.post('/native-start')).json();
    const result=await f.verifyFlow(native,'native-user',{nonce:'attacker-nonce'});assert.equal(result.valid.status,400);
    assert.equal((await f.post('/finish',{pollSecret:native.pollSecret,proof:'x'.repeat(43)})).status,400);
    const web=await f.begin(),browser=await f.launch(web);
    assert.equal((await f.post('/finish',{pollSecret:web.pollSecret,proof:'x'.repeat(43)})).status,202);
    assert.equal((await f.confirm(web,browser,'000000'===web.verificationCode?'111111':'000000')).status,400);
    const old=await(await f.post('/native-start')).json();f.setNow(new Date('2026-12-23T12:11:00Z'));
    assert.equal((await f.post('/finish',{pollSecret:old.pollSecret,proof:'x'.repeat(43)})).status,410);
});

const webOrigin='https://jakubciszak.github.io',webReturn=webOrigin+'/zwrotnica/#google-return=';
const finishWeb=(f,data,requestOrigin=webOrigin)=>f.req(prefix+'/finish',{method:'POST',data,requestOrigin});
async function beginWeb(f,token,data={},requestOrigin=webOrigin){
    const r=await f.req(prefix+'/web-start',{method:'POST',data,token,requestOrigin});
    assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),requestOrigin);
    assert.equal(r.headers.get('cache-control'),'no-store');const b=await r.json();
    assert.deepEqual(Object.keys(b).sort(),['browserUrl','expiresIn','pollSecret']);
    assert.equal(b.expiresIn,600);assert.match(b.pollSecret,/^[A-Za-z0-9_-]{43}$/);
    assert.equal(new URL(b.browserUrl).origin,origin);assert.ok(!b.browserUrl.includes(b.pollSecret));return b;
}
test('Browser sign-in allows only the exact game origin, shares the start rate limit and retains the guest',async t=>{
    const f=await fixture(t);
    for(const requestOrigin of [undefined,'null','https://attacker.example','https://appassets.androidplatform.net']){
        assert.equal((await f.req(prefix+'/web-start',{method:'POST',data:{},requestOrigin})).status,403);
    }
    const guest=await(await f.req('/api/v1/players',{method:'POST',data:{}})).json();
    const a=await beginWeb(f,guest.token,{redirectUri:'https://attacker.example',returnUrl:'https://attacker.example'});
    const b=await beginWeb(f);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret})).status,202);
    const first=await f.verifyFlow(a,'browser-user'),second=await f.verifyFlow(b,'browser-user-two');
    assert.equal(first.valid.status,303);assert.equal(second.valid.status,303);
    const returned=first.valid.headers.get('location'),url=new URL(returned),proof=url.hash.slice('#google-return='.length),otherProof=new URL(second.valid.headers.get('location')).hash.slice('#google-return='.length);
    assert.equal(returned,webReturn+proof);assert.equal(url.search,'');assert.match(proof,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(proof,otherProof);
    assert.ok(!returned.includes(a.pollSecret));assert.equal(first.valid.headers.get('cache-control'),'no-store');assert.equal(first.valid.headers.get('referrer-policy'),'no-referrer');
    assert.match(first.valid.headers.get('set-cookie'),/Max-Age=0; Secure; HttpOnly; SameSite=Lax/);
    assert.equal((await f.req(new URL(a.browserUrl).pathname+new URL(a.browserUrl).search)).status,400);
    assert.equal((await f.req(first.cb,{cookie:first.cookie})).status,400);
    assert.equal((await f.req(prefix+'/app-return?proof='+proof)).status,400);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret})).status,403);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof:otherProof})).status,403);
    assert.equal((await finishWeb(f,{pollSecret:b.pollSecret,proof})).status,403);
    assert.equal((await finishWeb(f,{pollSecret:'x'.repeat(43),proof})).status,410);
    const complete=await finishWeb(f,{pollSecret:a.pollSecret,proof});assert.equal(complete.status,200);
    const linked=await complete.json();assert.equal(linked.alias,guest.alias);assert.equal(linked.retainedGuest,true);
    assert.deepEqual(await(await f.req('/api/v1/me',{token:linked.token})).json(),{alias:guest.alias,googleLinked:true,googleSession:true});
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof})).status,410);
    assert.equal((await finishWeb(f,{pollSecret:b.pollSecret,proof:otherProof})).status,200);
    for(let i=0;i<6;i++)await f.begin();
    assert.equal((await f.req(prefix+'/web-start',{method:'POST',data:{},requestOrigin:webOrigin})).status,429);
});
test('Browser cancellation and failed OIDC exchange redirect only a cookie-bound flow to fixed cancellation fragment',async t=>{
    const f=await fixture(t),a=await beginWeb(f),r=await f.req(new URL(a.browserUrl).pathname+new URL(a.browserUrl).search);
    assert.equal(r.status,303);assert.match(r.headers.get('set-cookie'),/Path=\/; Max-Age=600; Secure; HttpOnly; SameSite=Lax/);
    const cookie=r.headers.get('set-cookie').split(';')[0],state=new URL(r.headers.get('location')).searchParams.get('state');
    const cb=prefix+'/callback?'+new URLSearchParams({state,error:'access_denied',redirect_uri:'https://attacker.example'});
    assert.equal((await f.req(cb)).status,400);assert.equal((await f.req(cb,{cookie:'__Host-switchyard-google='+'x'.repeat(43)})).status,400);
    const cancelled=await f.req(cb,{cookie});assert.equal(cancelled.status,303);assert.equal(cancelled.headers.get('location'),webReturn+'cancelled');
    assert.equal((await f.req(cb,{cookie})).status,400);assert.equal(f.getExchanges(),0);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret})).status,400);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret})).status,410);
    const b=await beginWeb(f),invalid=await f.verifyFlow(b,'browser-user',{nonce:'wrong'});
    assert.equal(invalid.valid.status,303);assert.equal(invalid.valid.headers.get('location'),webReturn+'cancelled');
    assert.equal((await finishWeb(f,{pollSecret:b.pollSecret,proof:'x'.repeat(43)})).status,400);
});
test('Existing SQLite Google flow schema migrates additively without changing legacy or native flags',async t=>{
    const dir=mkdtempSync(join(tmpdir(),'switchyard-web-migration-')),dbPath=join(dir,'test.db');t.after(()=>rmSync(dir,{recursive:true,force:true}));
    // Exact previous schema; preserve a pre-existing, verified legacy flow.
    const db=new DatabaseSync(dbPath);db.exec(`CREATE TABLE players(id INTEGER PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL,alias TEXT NOT NULL,created TEXT NOT NULL,last_seen TEXT NOT NULL);
        CREATE TABLE google_flows(poll_hash TEXT PRIMARY KEY,launch_hash TEXT UNIQUE NOT NULL,state TEXT UNIQUE NOT NULL,nonce TEXT NOT NULL,verifier TEXT NOT NULL,browser_hash TEXT,code_hash TEXT NOT NULL,player INTEGER REFERENCES players(id) ON DELETE CASCADE,created INTEGER NOT NULL,expires INTEGER NOT NULL,status TEXT NOT NULL,sub TEXT,native INTEGER NOT NULL DEFAULT 0);`);
    const pollSecret='a'.repeat(43),now=+new Date('2026-12-23T12:00:00Z');
    db.prepare('INSERT INTO google_flows(poll_hash,launch_hash,state,nonce,verifier,code_hash,created,expires,status,sub) VALUES (?,?,?,?,?,?,?,?,?,?)').run(createHash('sha256').update(pollSecret).digest('hex'),'legacy-launch','legacy-state','','','',now,now+600000,'verified','legacy-user');db.close();
    const f=await fixture(t,{dbPath});
    const migrated=new DatabaseSync(dbPath);assert.deepEqual({...migrated.prepare('SELECT native,web,sub FROM google_flows').get()},{native:0,web:0,sub:'legacy-user'});migrated.close();
    assert.equal((await f.post('/finish',{pollSecret})).status,200);
    const a=await beginWeb(f);const {valid}=await f.verifyFlow(a,'new-browser-user');assert.equal(valid.status,303);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret})).status,403);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof:new URL(valid.headers.get('location')).hash.slice('#google-return='.length)})).status,200);
});

test('Custom origin returns only to the bound destination on success and cancellation; cross-origin finish fails',async t=>{
    const f=await fixture(t),custom='https://zwrotnica.miedzykodem.dev',destination=custom+'/#google-return=';
    for(const requestOrigin of [custom+'.evil.test','http://zwrotnica.miedzykodem.dev','https://evil.miedzykodem.dev'])assert.equal((await f.req(prefix+'/web-start',{method:'POST',data:{},requestOrigin})).status,403);
    const a=await beginWeb(f,undefined,{returnUrl:webOrigin},custom),b=await beginWeb(f),r=await f.verifyFlow(a,'custom-user'),legacy=await f.verifyFlow(b,'old-user');
    const proof=new URL(r.valid.headers.get('location')).hash.slice('#google-return='.length),oldProof=new URL(legacy.valid.headers.get('location')).hash.slice('#google-return='.length);
    assert.equal(r.valid.headers.get('location'),destination+proof);assert.equal(legacy.valid.headers.get('location'),webReturn+oldProof);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof})).status,403);
    assert.equal((await finishWeb(f,{pollSecret:b.pollSecret,proof:oldProof},custom)).status,403);
    assert.equal((await f.post('/finish',{pollSecret:a.pollSecret,proof})).status,403);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof:oldProof},custom)).status,403);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof},custom)).status,200);
    assert.equal((await finishWeb(f,{pollSecret:a.pollSecret,proof},custom)).status,410);
    assert.equal((await finishWeb(f,{pollSecret:b.pollSecret,proof:oldProof})).status,200);
    const c=await beginWeb(f,undefined,{},custom),failed=await f.verifyFlow(c,'custom-user',{nonce:'wrong'});assert.equal(failed.valid.headers.get('location'),destination+'cancelled');
    assert.equal((await finishWeb(f,{pollSecret:c.pollSecret},custom)).status,400);
});

test('private campaign backups are Google-session-only, revision-safe, restored across sessions and cascade on deletion',async t=>{
    const f=await fixture(t);
    const path='/api/v1/campaigns',guest=await(await f.req('/api/v1/players',{method:'POST',data:{}})).json();
    const save={version:1,locomotiveUnlockVersion:2,retainedLocomotives:[],routes:{city:[{stars:3,points:100}]},last:{id:'city',stage:1},skin:'classic',upgrades:[],equipment:{},layoutSeed:729,legacyRouteCounts:{}};
    const put=(token,revision,save)=>f.req(path+'/pl',{method:'POST',token,data:{revision,save}});
    assert.equal((await f.req(path)).status,401);assert.equal((await f.req(path,{token:guest.token})).status,403);assert.equal((await put(guest.token,0,save)).status,403);
    async function signIn(sub){const flow=await f.begin();await f.verifyFlow(flow,sub);return await(await f.post('/finish',{pollSecret:flow.pollSecret})).json();}
    const a=await signIn('backup-a');assert.equal(a.googleLinked,true);
    assert.deepEqual(await(await f.req(path,{token:a.token})).json(),{campaigns:{}});
    assert.equal((await put(a.token,0,{...save,name:'Private Name'})).status,400);
    assert.equal((await put(a.token,0,{...save,layoutSeed:0})).status,400);
    assert.deepEqual(await(await put(a.token,0,save)).json(),{revision:1});
    assert.equal((await put(a.token,0,save)).status,409);
    const a2=await signIn('backup-a'),b=await signIn('backup-b');assert.notEqual(a.token,a2.token);
    const read=async token=>(await(await f.req(path,{token})).json()).campaigns;
    assert.deepEqual(await read(a2.token),{pl:{revision:1,save}});assert.deepEqual(await read(b.token),{});
    const updated={...save,routes:{city:[{stars:3,points:150}]}};
    assert.deepEqual(await(await put(a2.token,1,updated)).json(),{revision:2});
    assert.equal((await put(a.token,1,save)).status,409);
    assert.deepEqual((await read(a.token)).pl.save,updated);
    assert.equal((await f.post('/logout',{},a.token)).status,200);assert.equal((await f.req(path,{token:a.token})).status,401);
    assert.deepEqual((await read(a2.token)).pl.save,updated);
    const modern=async token=>await (await f.req(path+'?format=2',{token})).json();
    const migrated=(await modern(a2.token)).campaigns.pl;
    assert.equal(migrated.revision,2);assert.equal(migrated.save.workshopVersion,2);assert.equal(migrated.save.skin,'pt47');
    assert.deepEqual((await read(a2.token)).pl.save,updated);
    const shared={...migrated.save,routes:{city:[...migrated.save.routes.city,{stars:3,points:200}]},last:{id:'city',stage:2},upgrades:[{skin:'shared',id:'precision',rank:1,cost:45,priceVersion:2}],equipment:{pt47:['precision']}};
    const modernPut=(revision,save)=>f.req(path+'/pl?format=2',{method:'POST',token:a2.token,data:{revision,save}});
    assert.deepEqual(await(await modernPut(2,shared)).json(),{revision:3});
    assert.equal((await modernPut(2,shared)).status,409);
    assert.equal((await f.req(path,{token:a2.token})).status,426);
    assert.equal((await put(a2.token,2,updated)).status,426);
    assert.equal((await put(a2.token,3,updated)).status,426);
    assert.deepEqual((await modern(a2.token)).campaigns.pl,{revision:3,save:shared});
    assert.deepEqual((await modern(b.token)).campaigns,{});
    const v3=await (await f.req(path+'?format=3',{token:a2.token})).json();
    assert.equal(v3.format,3);assert.equal(v3.campaigns.pl.save.workshopVersion,3);
    const changed={...v3.campaigns.pl.save,routes:{city:[{stars:3,points:100,reward:25},{stars:3,points:200,reward:17}]}};
    const v3Put=(revision,save)=>f.req(path+'/pl?format=3',{method:'POST',token:a2.token,data:{revision,save}});
    assert.equal((await v3Put(3,{...changed,routes:{city:[{stars:3,points:100,reward:1000}]}})).status,400);
    assert.deepEqual(await(await v3Put(3,changed)).json(),{revision:4});
    assert.equal((await f.req(path+'?format=2',{token:a2.token})).status,426);
    assert.equal((await modernPut(4,shared)).status,426);
    assert.deepEqual((await(await f.req(path+'?format=3',{token:a2.token})).json()).campaigns.pl,{revision:4,save:changed});
    const v4=async token=>await (await f.req(path+'?format=4',{token})).json(),geometry=(await v4(a2.token)).campaigns.pl;
    assert.equal(geometry.revision,4);assert.equal(geometry.save.geometryVersion,2);assert.deepEqual(geometry.save.legacyGeometryCounts,{city:3});assert.deepEqual(geometry.save.routes,changed.routes);
    // Merely reading new-format backup is a non-destructive migration.
    assert.deepEqual((await(await f.req(path+'?format=3',{token:a2.token})).json()).campaigns.pl,{revision:4,save:changed});
    const v4Put=(revision,save)=>f.req(path+'/pl?format=4',{method:'POST',token:a2.token,data:{revision,save}});
    assert.equal((await v4Put(4,{...geometry.save,legacyGeometryCounts:{city:99}})).status,400);
    assert.equal((await v4Put(4,{...geometry.save,geometryVersion:99})).status,400);
    assert.deepEqual(await(await v4Put(4,geometry.save)).json(),{revision:5});
    assert.equal((await v4Put(4,geometry.save)).status,409);
    assert.equal((await v3Put(4,changed)).status,426);assert.equal((await v3Put(5,changed)).status,426);
    assert.equal((await f.req(path+'?format=3',{token:a2.token})).status,426);
    assert.deepEqual((await v4(a2.token)).campaigns.pl,{revision:5,save:geometry.save});assert.deepEqual((await v4(b.token)).campaigns,{});
    const concurrentSaves=[1000,2000].map(points=>({...geometry.save,routes:{city:[{...geometry.save.routes.city[0],points},geometry.save.routes.city[1]]}}));
    const concurrent=await Promise.all(concurrentSaves.map(save=>v4Put(5,save)));
    assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
    const winningSave=concurrentSaves[concurrent.findIndex(r=>r.status===200)];
    assert.deepEqual((await v4(a2.token)).campaigns.pl,{revision:6,save:winningSave});
    assert.equal((await v3Put(6,changed)).status,426);assert.deepEqual((await v4(b.token)).campaigns,{});
    const v5=async token=>await (await f.req(path+'?format=5',{token})).json(),junction=(await v5(a2.token)).campaigns.pl;
    assert.equal(junction.revision,6);assert.equal(junction.save.geometryVersion,3);
    assert.deepEqual(junction.save.routes,winningSave.routes);assert.deepEqual(junction.save.legacyJunctionCounts,{city:3});
    assert.deepEqual((await v4(a2.token)).campaigns.pl,{revision:6,save:winningSave});
    const v5Put=(revision,save)=>f.req(path+'/pl?format=5',{method:'POST',token:a2.token,data:{revision,save}});
    assert.equal((await v5Put(6,{...junction.save,legacyJunctionCounts:{city:99}})).status,400);
    assert.deepEqual(await(await v5Put(6,junction.save)).json(),{revision:7});
    assert.equal((await v4Put(7,winningSave)).status,426);
    assert.equal((await f.req(path+'?format=4',{token:a2.token})).status,426);
    assert.deepEqual((await v5(a2.token)).campaigns.pl,{revision:7,save:junction.save});
    assert.equal((await f.req('/api/v1/me',{method:'DELETE',token:a2.token})).status,200);
    const a3=await signIn('backup-a');assert.deepEqual(await read(a3.token),{});
});

test('Old British campaign clients cannot overwrite an expanded save even with a guessed current revision',async t=>{
    const f=await fixture(t),{fixtures}=require('./fixtures/gb-0.9.12-saves.json'),old=fixtures.at(-1).save;
    const flow=await f.begin();await f.verifyFlow(flow,'british-catalog-test');const player=await(await f.post('/finish',{pollSecret:flow.pollSecret})).json();
    const token=player.token,base='/api/v1/campaigns',legacy='?format=5',modern='?format=5&catalog=gb2';
    const get=query=>f.req(base+query,{token}),put=(query,revision,save)=>f.req(base+'/gb'+query,{method:'POST',token,data:{revision,save}});
    assert.equal((await put(legacy,0,old)).status,200);
    assert.deepEqual(await(await get(legacy)).json(),{format:5,campaigns:{gb:{revision:1,save:old}}});
    assert.deepEqual(await(await get(modern)).json(),{format:5,catalog:'gb2',campaigns:{gb:{revision:1,save:old}}});
    const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
    const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
    const next=JSON.parse(vm.runInNewContext(source+'\nselectCampaignCountry("gb");const p=createCampaignProgress(input,3,3),r=campaignResume(p);if(!awardCampaign(p,r.id,r.stage,3,999))throw Error("locked");JSON.stringify(p)',{input:old}));
    assert.notEqual(Object.keys(next.routes).length,Object.keys(old.routes).length);
    assert.equal((await put(legacy,1,next)).status,426);
    assert.deepEqual(await(await put(modern,1,next)).json(),{revision:2});
    assert.equal((await get(legacy)).status,426);
    assert.equal((await put(legacy,2,old)).status,426);
    assert.equal((await put(modern,1,old)).status,409);
    assert.deepEqual(await(await get(modern)).json(),{format:5,catalog:'gb2',campaigns:{gb:{revision:2,save:next}}});
    assert.equal((await get('?format=5&catalog=unknown')).status,400);
    assert.equal((await put('?format=5&catalog=unknown',2,old)).status,400);
});
