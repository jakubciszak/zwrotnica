'use strict';
const {createHash,randomBytes,randomInt,createPublicKey,verify}=require('node:crypto');
const PREFIX='/v1/auth/google';
const WEB_ORIGIN='https://jakubciszak.github.io';
const WEB_RETURNS=new Map([[WEB_ORIGIN,WEB_ORIGIN+'/zwrotnica/#google-return='],['https://zwrotnica.miedzykodem.dev','https://zwrotnica.miedzykodem.dev/#google-return=']]);
const TTL=600000;
const secret=()=>randomBytes(32).toString('base64url');
const hash=s=>createHash('sha256').update(s).digest('hex');
const isSecret=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const error=(status,code)=>Object.assign(new Error(code),{status,code});
const decode=s=>JSON.parse(Buffer.from(s,'base64url').toString('utf8'));
const transaction=(db,fn)=>{
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
};
function googleConfig({clientId,clientSecret,publicBaseUrl,fetchImpl=fetch}={}){
    let origin;
    try{
        const u=new URL(publicBaseUrl);
        if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return null;
        origin=u.origin;
    }catch{return null;}
    if(typeof clientId!=='string'||!clientId.endsWith('.apps.googleusercontent.com')||typeof clientSecret!=='string'||!clientSecret.trim())return null;
    return {clientId,clientSecret,origin,redirectUri:origin+'/api'+PREFIX+'/callback',fetchImpl};
}
function provider(config){
    let cache=null;
    const get=async(url,options={})=>{
        const r=await config.fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
        if(!r.ok)throw error(502,'google_unavailable');
        return r;
    };
    async function keys(now,force=false){
        if(cache&&!force&&cache.expires>now)return cache.keys;
        const r=await get('https://www.googleapis.com/oauth2/v3/certs');
        const result=await r.json();
        if(!Array.isArray(result.keys))throw error(502,'google_unavailable');
        const age=Number(r.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]||0);
        cache={keys:result.keys,expires:now+Math.min(age,86400)*1000};
        return cache.keys;
    }
    return {
        authorization(flow){
            const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
            u.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'code',scope:'openid',state:flow.state,nonce:flow.nonce,prompt:'select_account',code_challenge:createHash('sha256').update(flow.verifier).digest('base64url'),code_challenge_method:'S256'}).toString();
            return u.href;
        },
        async exchange(code,flow,now){
            const r=await get('https://oauth2.googleapis.com/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.redirectUri,grant_type:'authorization_code',code_verifier:flow.verifier})});
            const data=await r.json(),jwt=data.id_token;
            if(typeof jwt!=='string'||jwt.length>16384)throw error(400,'google_invalid_identity');
            const parts=jwt.split('.');
            if(parts.length!==3||!parts.every(s=>/^[A-Za-z0-9_-]+$/.test(s)))throw error(400,'google_invalid_identity');
            const header=decode(parts[0]),claims=decode(parts[1]);
            if(header.alg!=='RS256'||typeof header.kid!=='string'||header.kid.length>256)throw error(400,'google_invalid_identity');
            const matching=k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig');
            let key=(await keys(now)).find(matching);
            if(!key)key=(await keys(now,true)).find(matching);
            if(!key||!verify('RSA-SHA256',Buffer.from(parts[0]+'.'+parts[1]),createPublicKey({key,format:'jwk'}),Buffer.from(parts[2],'base64url')))throw error(400,'google_invalid_identity');
            const ts=Math.floor(now/1000);
            if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==config.clientId||(claims.azp!==undefined&&claims.azp!==config.clientId)||claims.nonce!==flow.nonce||!Number.isSafeInteger(claims.exp)||claims.exp<=ts||!Number.isSafeInteger(claims.iat)||claims.iat>ts+60||claims.iat<Math.floor(flow.created/1000)-60||typeof claims.sub!=='string'||!claims.sub.length||claims.sub.length>255)throw error(400,'google_invalid_identity');
            return claims.sub;
        }
    };
}
function createGoogleAuth({db,options,clock,body,auth,limited}){
    const st=sql=>db.prepare(sql);
    db.exec(`CREATE TABLE IF NOT EXISTS google_identities(player INTEGER PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,sub TEXT UNIQUE NOT NULL);
        CREATE TABLE IF NOT EXISTS player_sessions(token_hash TEXT PRIMARY KEY, player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,created TEXT NOT NULL);
        CREATE INDEX IF NOT EXISTS session_player ON player_sessions(player);
        CREATE TABLE IF NOT EXISTS google_flows(poll_hash TEXT PRIMARY KEY,launch_hash TEXT UNIQUE NOT NULL,state TEXT UNIQUE NOT NULL,nonce TEXT NOT NULL,verifier TEXT NOT NULL,
            browser_hash TEXT,code_hash TEXT NOT NULL,player INTEGER REFERENCES players(id) ON DELETE CASCADE,created INTEGER NOT NULL,expires INTEGER NOT NULL,status TEXT NOT NULL,sub TEXT);
        CREATE INDEX IF NOT EXISTS google_flows_expiry ON google_flows(expires);`);
    // Additive migration; existing web flows retain their manual-proof contract.
    if(!st('PRAGMA table_info(google_flows)').all().some(column=>column.name==='native')){
        db.exec('ALTER TABLE google_flows ADD COLUMN native INTEGER NOT NULL DEFAULT 0');
    }
    // A web flow also uses native=1 as the existing proof-required flag: even a
    // rollback to the older server cannot redeem a verified web flow with poll alone.
    if(!st('PRAGMA table_info(google_flows)').all().some(column=>column.name==='web')){
        db.exec('ALTER TABLE google_flows ADD COLUMN web INTEGER NOT NULL DEFAULT 0');
    }
    if(!st('PRAGMA table_info(google_flows)').all().some(column=>column.name==='web_origin')){
        db.exec("ALTER TABLE google_flows ADD COLUMN web_origin TEXT NOT NULL DEFAULT 'https://jakubciszak.github.io'");
    }
    const config=googleConfig(options),google=config&&provider(config);
    function webReturn(res,flow,proof){
        const destination=WEB_RETURNS.get(flow.web_origin);
        if(!destination){page(res,400,'Invalid return origin / Nieprawidłowy adres powrotu.');return;}
        res.statusCode=303;res.setHeader('location',destination+proof);res.end();
    }
    function page(res,status,message){
        res.statusCode=status;
        res.setHeader('content-type','text/plain; charset=utf-8');
        res.setHeader('content-security-policy',"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        res.setHeader('x-frame-options','DENY');
        res.end(message);
    }
    function confirmationPage(res,state,incorrect=false){
        res.statusCode=incorrect?400:200;
        res.setHeader('content-type','text/html; charset=utf-8');
        res.setHeader('content-security-policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
        res.setHeader('x-frame-options','DENY');
        res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Switchyard • Google</title><style>body{background:#122031;color:#f8fafc;font:18px system-ui;margin:0;padding:24px}main{max-width:460px;margin:6vh auto}p{line-height:1.55}input,button{box-sizing:border-box;width:100%;margin:.5rem 0;padding:14px;font:inherit;border:0;border-radius:10px}button{background:#d6b66f;color:#122031;font-weight:700}</style><main><h1>Switchyard / Zwrotnica</h1><p>Enter the code displayed in your own game. Never use a code sent by another person.</p><p>Wpisz kod wyświetlony w Twojej grze. Nie używaj kodu przesłanego przez inną osobę.</p>'+(incorrect?'<p role="alert">Incorrect code / Nieprawidłowy kod</p>':'')+'<form method="post" action="/api'+PREFIX+'/confirm"><input type="hidden" name="state" value="'+state+'"><label for="code">Verification code / Kod weryfikacyjny</label><input id="code" name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required autocomplete="one-time-code"><button type="submit">Continue / Kontynuuj</button></form></main></html>');
    }
    const cookieName='__Host-switchyard-google';
    const cookie=(res,value,age)=>res.setHeader('set-cookie',cookieName+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax');
    const readCookie=req=>String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const getFlow=state=>isSecret(state)&&st('SELECT * FROM google_flows WHERE state=?').get(state);
    function fail(flow){
        st("UPDATE google_flows SET status='failed',nonce='',verifier='',browser_hash=NULL WHERE poll_hash=? AND status='exchanging'").run(flow.poll_hash);
    }
    return {
        enabled:!!config,
        confirmOrigin:config?.origin,
        prune:now=>st('DELETE FROM google_flows WHERE expires<=?').run(now.getTime()),
        async route({req,res,url,path,send,now,ip}){
            if(path===PREFIX+'/enabled'&&req.method==='GET'){send(200,{enabled:!!config});return true;}
            if(!path.startsWith(PREFIX+'/'))return false;
            const time=now.getTime();
            if(path===PREFIX+'/logout'&&req.method==='POST'){
                await body(req);
                const p=auth(req,now);
                if(!p.googleSession)throw error(409,'google_session_required');
                const token=String(req.headers.authorization).slice(7);
                st('DELETE FROM player_sessions WHERE player=? AND token_hash=?').run(p.id,hash(token));
                send(200,{loggedOut:true});return true;
            }
            if(!config)throw error(503,'google_disabled');
            if([PREFIX+'/start',PREFIX+'/native-start',PREFIX+'/web-start'].includes(path)&&req.method==='POST'){
                const web=path===PREFIX+'/web-start';
                const native=path===PREFIX+'/native-start'||web;
                if(web&&!WEB_RETURNS.has(req.headers.origin))throw error(403,'origin_not_allowed');
                if(limited('google-start:'+ip,8,now,600000))throw error(429,'rate_limited');
                await body(req);
                const player=req.headers.authorization!==undefined?auth(req,now).id:null;
                const launch=secret(),pollSecret=secret(),state=secret(),verificationCode=String(randomInt(1000000)).padStart(6,'0');
                st("INSERT INTO google_flows(poll_hash,launch_hash,state,nonce,verifier,code_hash,player,created,expires,status,native,web,web_origin) VALUES (?,?,?,?,?,?,?,?,?,'new',?,?,?)").run(hash(pollSecret),hash(launch),state,secret(),secret(),native?'':hash(state+':'+verificationCode),player,time,time+TTL,native?1:0,web?1:0,web?req.headers.origin:WEB_ORIGIN);
                send(200,{browserUrl:config.origin+'/api'+PREFIX+'/browser?launch='+launch,pollSecret,...(native?{}:{verificationCode}),expiresIn:TTL/1000});return true;
            }
            if(path===PREFIX+'/browser'&&req.method==='GET'){
                const launch=url.searchParams.get('launch'),flow=isSecret(launch)&&st("SELECT * FROM google_flows WHERE launch_hash=? AND status='new' AND expires>?").get(hash(launch),time);
                if(!flow){page(res,400,'Link expired or invalid. Return to Switchyard. / Link wygasł lub jest nieprawidłowy. Wróć do Zwrotnicy.');return true;}
                const browser=secret();
                st("UPDATE google_flows SET status=?,browser_hash=? WHERE poll_hash=?").run(flow.native?'browser':'confirm',hash(browser),flow.poll_hash);
                cookie(res,browser,TTL/1000);
                if(flow.native){res.statusCode=303;res.setHeader('location',google.authorization(flow));res.end();return true;}
                confirmationPage(res,flow.state);return true;
            }
            if(path===PREFIX+'/confirm'&&req.method==='POST'){
                if(req.headers.origin&&req.headers.origin!==config.origin)throw error(403,'origin_not_allowed');
                if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/x-www-form-urlencoded'))throw error(415,'form_required');
                let length=0,chunks=[];
                for await(const chunk of req){length+=chunk.length;if(length>1024)throw error(413,'body_too_large');chunks.push(chunk);}
                const form=new URLSearchParams(Buffer.concat(chunks).toString('utf8')),flow=getFlow(form.get('state')),browser=readCookie(req);
                if(!flow||flow.status!=='confirm'||flow.expires<=time||!isSecret(browser)||hash(browser)!==flow.browser_hash){
                    page(res,400,'Invalid or expired request. / Nieprawidłowe lub wygasłe żądanie.');return true;
                }
                if(limited('google-confirm:'+flow.poll_hash,5,now,TTL)){
                    st("UPDATE google_flows SET status='failed',nonce='',verifier='',code_hash='',browser_hash=NULL WHERE poll_hash=?").run(flow.poll_hash);
                    cookie(res,'',0);
                    page(res,429,'Too many attempts. Return to Switchyard. / Za dużo prób. Wróć do Zwrotnicy.');return true;
                }
                const code=form.get('code');
                if(!/^\d{6}$/.test(code||'')||hash(flow.state+':'+code)!==flow.code_hash){
                    confirmationPage(res,flow.state,true);return true;
                }
                st("UPDATE google_flows SET status='browser',code_hash='' WHERE poll_hash=?").run(flow.poll_hash);
                res.statusCode=303;res.setHeader('location',google.authorization(flow));res.end();return true;
            }
            if(path===PREFIX+'/callback'&&req.method==='GET'){
                const flow=getFlow(url.searchParams.get('state')),browser=readCookie(req);
                if(!flow||flow.status!=='browser'||flow.expires<=time||!isSecret(browser)||hash(browser)!==flow.browser_hash){
                    page(res,400,'Invalid sign-in request. / Nieprawidłowe logowanie.');return true;
                }
                cookie(res,'',0);
                st("UPDATE google_flows SET status='exchanging',browser_hash=NULL WHERE poll_hash=?").run(flow.poll_hash);
                const code=url.searchParams.get('code');
                try{
                    if(url.searchParams.has('error')||typeof code!=='string'||!code.length||code.length>4096)throw error(400,'google_cancelled');
                    const sub=await google.exchange(code,flow,time);
                    if(flow.expires<=clock().getTime())throw error(410,'google_expired');
                    // Browser proof must travel back to the device which holds the separate poll secret.
                    // A stolen launch URL alone can never link an account.
                    const proof=flow.native?secret():null;
                    const changed=st("UPDATE google_flows SET status='verified',sub=?,nonce='',verifier='',code_hash=? WHERE poll_hash=? AND expires>? AND status='exchanging'").run(sub,proof?hash(proof):'',flow.poll_hash,clock().getTime()).changes;
                    if(changed!==1)throw error(410,'google_expired');
                    if(flow.web){webReturn(res,flow,proof);return true;}
                    if(proof){res.statusCode=303;res.setHeader('location',config.origin+'/api'+PREFIX+'/app-return?proof='+proof);res.end();return true;}
                    page(res,200,'Sign-in verified. Return to Switchyard to finish. / Logowanie zweryfikowane. Wróć do Zwrotnicy.');
                }catch{fail(flow);if(flow.web){webReturn(res,flow,'cancelled');return true;}page(res,400,'Sign-in failed or cancelled. Return to Switchyard. / Logowanie nie powiodło się lub zostało anulowane. Wróć do Zwrotnicy.');}
                return true;
            }
            if(path===PREFIX+'/app-return'&&req.method==='GET'){
                const proof=url.searchParams.get('proof');
                if(!isSecret(proof)||!st("SELECT 1 FROM google_flows WHERE code_hash=? AND native=1 AND web=0 AND status='verified' AND expires>?").get(hash(proof),time)){page(res,400,'Link expired / Link wygasł');return true;}
                res.statusCode=200;res.setHeader('content-type','text/html; charset=utf-8');
                res.setHeader('content-security-policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
                res.setHeader('x-frame-options','DENY');
                // Chrome can suppress redirect-launched apps. A user tap on the validated HTTPS
                // destination provides the fallback; Android still verifies the domain association.
                const link=config.origin+'/api'+PREFIX+'/app-return?proof='+proof;
                res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Switchyard</title><style>body{font:18px system-ui;background:#122031;color:white;padding:2rem}a{display:inline-block;background:#d6b66f;color:#122031;padding:1rem;border-radius:10px;font-weight:bold}</style><h1>Switchyard / Zwrotnica</h1><p>Google verified your account. / Google potwierdziło konto.</p><a href="'+link+'">Return to game / Wróć do gry</a><p>If the app does not open, allow supported links for Switchyard in Android settings. / Jeśli gra się nie otwiera, zezwól na otwieranie obsługiwanych linków w ustawieniach aplikacji Android.</p>');return true;
            }
            if(path===PREFIX+'/finish'&&req.method==='POST'){
                const b=await body(req);
                if(!isSecret(b.pollSecret))throw error(400,'google_invalid_poll');
                const pollHash=hash(b.pollSecret);
                if(limited('google-poll:'+pollHash,30,now))throw error(429,'rate_limited');
                const result=transaction(db,()=>{
                    const flow=st('SELECT * FROM google_flows WHERE poll_hash=?').get(pollHash);
                    if(!flow||flow.expires<=time)return [410,{error:'google_expired'}];
                    if(flow.web&&req.headers.origin!==flow.web_origin)return [403,{error:'origin_not_allowed'}];
                    if(['new','confirm','browser','exchanging'].includes(flow.status))return [202,{status:'pending'}];
                    if(flow.native&&flow.status==='verified'&&(!isSecret(b.proof)||hash(b.proof)!==flow.code_hash))return [403,{error:'google_invalid_return'}];
                    st('DELETE FROM google_flows WHERE poll_hash=?').run(pollHash);
                    if(flow.status!=='verified')return [400,{error:'google_sign_in_failed'}];
                    const existing=st('SELECT player FROM google_identities WHERE sub=?').get(flow.sub);
                    const linked=flow.player!==null&&st('SELECT sub FROM google_identities WHERE player=?').get(flow.player);
                    if(flow.player!==null&&((existing&&existing.player!==flow.player)||(linked&&linked.sub!==flow.sub)))return [409,{error:'google_account_conflict'}];
                    let player=existing?.player??flow.player;
                    if(player===null){
                        // Original mandatory token hash retained as a random, never issued value.
                        const alias='Rail-'+randomBytes(6).toString('hex').toUpperCase();
                        player=Number(st('INSERT INTO players(token_hash,alias,created,last_seen) VALUES (?,?,?,?)').run(hash(secret()),alias,now.toISOString(),now.toISOString()).lastInsertRowid);
                    }
                    if(!existing)st('INSERT INTO google_identities(player,sub) VALUES (?,?)').run(player,flow.sub);
                    const token=randomBytes(32).toString('hex'),alias=st('SELECT alias FROM players WHERE id=?').get(player).alias;
                    st('INSERT INTO player_sessions(token_hash,player,created) VALUES (?,?,?)').run(hash(token),player,now.toISOString());
                    st('UPDATE players SET last_seen=? WHERE id=?').run(now.toISOString(),player);
                    return [200,{status:'complete',token,alias,googleLinked:true,retainedGuest:flow.player!==null}];
                });
                send(...result);return true;
            }
            throw error(404,'not_found');
        }
    };
}
module.exports={createGoogleAuth};
