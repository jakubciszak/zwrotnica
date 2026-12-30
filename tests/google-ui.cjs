'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const http=require('node:http');
const root=join(__dirname,'..');
const tokenGuest='a'.repeat(64),tokenGoogle='b'.repeat(64),tokenOther='c'.repeat(64),pollSecret='p'.repeat(43),launch='l'.repeat(43);
const returnProof='r'.repeat(43);
const guest={token:tokenGuest,alias:'Rail-AAAAAAAAAAAA'},google={token:tokenGoogle,alias:guest.alias},other={token:tokenOther,alias:'Rail-BBBBBBBBBBBB'};
const api='https://switchyard.srv1201847.hstgr.cloud/api';
const assetTypes={html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'};
const keys={profile:'switchyard:online:profile:1',pending:'switchyard:online:pending:1'};
async function declareAdult(page){await page.getByLabel('Day',{exact:true}).fill('10');await page.getByLabel('Month',{exact:true}).fill('4');await page.getByLabel('Year',{exact:true}).fill('1980');await page.getByRole('button',{name:'Continue',exact:true}).click();}
const daily={date:'2026-12-01',season:'2026-12',config:{kind:'daily',id:'d:2026-12-01',level:0,seed:1,difficulty:'normal'},rows:[],standings:[]};

test('Web Google sign-in redirects and completes automatically, retains guest scores, supports safe conflict, logout, disabled and invalid URL', {timeout:90000},async()=>{
    const frontend=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(name)){res.writeHead(404);res.end();return;}
        try{res.writeHead(200,{'Content-Type':assetTypes[name.split('.').pop()]+'; charset=utf-8'});res.end(await readFile(join(root,name)));}catch{res.end();}
    });await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+frontend.address().port;
    let browser;
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        async function create({seedGuest=false,disabled=false,invalidURL=false,conflict=false,mainEntry=false,cancelled=false}={}){
            const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
            let starts=0,polls=0,opens=0,requests=[],errors=[],logout=0,allowResult=false;
            await context.route(api+'/**',async route=>{
                const req=route.request(),path=new URL(req.url()).pathname.replace('/api',''),auth=req.headers().authorization,payload=req.postDataJSON()||{};
                requests.push([req.method(),path,auth,payload]);
                const answer=(value,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':url,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'},body:JSON.stringify(value)});
                if(req.method()==='OPTIONS')return answer({});
                if(path.endsWith('/enabled'))return answer({enabled:!disabled});
                if(path.endsWith('/web-start')){starts++;return answer({browserUrl:invalidURL?'https://evil.invalid/api/v1/auth/google/browser?launch='+launch:api+'/v1/auth/google/browser?launch='+launch,pollSecret,expiresIn:600});}
                if(path.endsWith('/browser')){
                    opens++;assert.equal(new URL(req.url()).searchParams.get('launch'),launch);assert.equal(new URL(req.url()).searchParams.has('pollSecret'),false);
                    // The actual provider/callback is exercised in server tests.
                    // Simulate the final redirect to this SAME browser tab.
                    return route.fulfill({status:303,headers:{location:url+'/#google-return='+(cancelled?'cancelled':returnProof),'referrer-policy':'no-referrer'},body:''});
                }
                if(path.endsWith('/finish')){
                    assert.deepEqual(payload,{pollSecret,proof:returnProof});assert.equal(auth,undefined);polls++;
                    if(conflict&&starts===1)return answer({error:'google_account_conflict'},409);
                    return answer({status:'complete',...(conflict?other:google),googleLinked:true,retainedGuest:seedGuest&&!conflict});
                }
                if(path.endsWith('/logout')){logout++;assert.match(auth,/Bearer [bc]/);return answer({loggedOut:true});}
                if(path==='/v1/daily')return answer(daily);
                if(path==='/v1/duels')return answer({duels:[]});
                if(path==='/v1/me')return answer({alias:auth==='Bearer '+tokenOther?other.alias:guest.alias,googleLinked:auth!=='Bearer '+tokenGuest,googleSession:auth!=='Bearer '+tokenGuest});
                if(path==='/v1/results'){if(!allowResult)return answer({error:'unavailable'},503);return answer({result:{points:8}});}
                throw Error('unexpected path '+path);
            });
            if(seedGuest)await context.addInitScript(({keys,guest})=>{
                if(!sessionStorage.getItem('seeded')){
                    localStorage.setItem(keys.profile,JSON.stringify(guest));localStorage.setItem(keys.pending,JSON.stringify([{token:guest.token,id:'d:2026-12-01',proof:{ticks:1,actions:[]}}]));sessionStorage.setItem('seeded','1');
                }
            },{keys,guest});
            const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
            assert.equal(requests.length,0);await page.locator(mainEntry?'#homeGoogle':'#homeOnline').click();if(!mainEntry){await page.getByRole('button',{name:'Family online mode',exact:true}).waitFor();assert.equal(await page.getByLabel('Day',{exact:true}).count(),0);await page.getByRole('button',{name:'Rankings and Google profile'}).click();}await page.getByRole('heading',{name:'Choose age group'}).waitFor();assert.equal(await page.locator('#switchyard-online-dialog input').count(),0);assert.equal(requests.length,0);await page.getByRole('button',{name:'18 or older',exact:true}).click();
            const btn=page.getByRole('button',{name:seedGuest?'Link Google account':'Sign in with Google',exact:true});if(!mainEntry)await btn.waitFor();
            const storage=key=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
            const stats=()=>({starts,polls,opens,requests,errors,logout});
            return {context,page,btn,storage,stats,allowResults:()=>{allowResult=true;}};
        }
        async function expectDirect(e,expectedText='Sign out of Google'){
            await e.page.getByRole('button',{name:expectedText,exact:true}).waitFor();
            assert.equal(await e.page.getByLabel('Verification code').count(),0);
            assert.equal(await e.page.getByRole('button',{name:'Check sign-in'}).count(),0);
            assert.equal(e.context.pages().length,1);
            assert.equal(new URL(e.page.url()).hash,'');
            assert.equal(await e.page.evaluate(()=>sessionStorage.getItem('switchyard:online:google-web:1')),null);
        }
        const linked=await create({seedGuest:true});
        await linked.btn.click();await expectDirect(linked);
        assert.equal(linked.stats().opens,1);assert.equal(linked.stats().polls,1);
        assert.equal((await linked.storage(keys.profile)).token,tokenGoogle);
        assert.equal((await linked.storage(keys.pending))[0].token,tokenGoogle);
        linked.allowResults();
        await linked.page.getByRole('button',{name:'Sign out of Google'}).click();
        await linked.page.getByRole('button',{name:'Sign out of Google'}).click();
        await linked.page.getByRole('button',{name:'Sign in with Google',exact:true}).waitFor();
        assert.equal(await linked.storage(keys.profile),null);assert.equal(linked.stats().logout,1);
        assert.deepEqual(linked.stats().errors,[]);await linked.context.close();

        const newUser=await create({mainEntry:true});
        await expectDirect(newUser);assert.equal(newUser.stats().opens,1);assert.equal(newUser.stats().polls,1);
        assert.equal((await newUser.storage(keys.profile)).token,tokenGoogle);
        const beforeReplay=newUser.stats().requests.length;
        await newUser.page.goto(url+'/#google-return='+returnProof);await newUser.page.waitForFunction(()=>location.hash==='');await newUser.page.locator('#home:not([hidden])').waitFor();
        assert.equal(newUser.stats().requests.length,beforeReplay);assert.equal(new URL(newUser.page.url()).hash,'');
        // A pasted callback in another tab without the tab-local secret is inert.
        const pasted=await newUser.context.newPage();await pasted.goto(url+'/#google-return='+returnProof);await pasted.locator('#home:not([hidden])').waitFor();
        assert.equal(newUser.stats().requests.length,beforeReplay);await pasted.close();
        // Full navigations with expired/mismatched/restricted pending state
        // never initiate a GET or POST to the account API.
        for(const [i,scenario] of ['expired','mismatch','invalid-proof','restricted'].entries()){
            await newUser.page.evaluate(({scenario,pollSecret,tokenGoogle})=>{
                sessionStorage.setItem('switchyard:online:google-web:1',JSON.stringify({version:1,pollSecret,expires:Date.now()+(scenario==='expired'?-1000:300000),originalToken:scenario==='mismatch'?'d'.repeat(64):tokenGoogle,separate:false,returnPath:'/'}));
                if(scenario==='restricted')localStorage.setItem('switchyard:online:restriction:1','true');
            },{scenario,pollSecret,tokenGoogle});
            await newUser.page.goto(url+'/?probe='+i+'#google-return='+(scenario==='invalid-proof'?'wrong':returnProof));
            await newUser.page.locator('#home:not([hidden])').waitFor();
            assert.equal(newUser.stats().requests.length,beforeReplay);
            assert.equal(new URL(newUser.page.url()).hash,'');
            assert.equal(await newUser.page.evaluate(()=>window.SwitchyardOnline.externalAllowed()),false);
            assert.equal(await newUser.page.evaluate(()=>sessionStorage.getItem('switchyard:online:google-web:1')),null);
        }
        await newUser.context.close();
        const cancelled=await create({seedGuest:true,cancelled:true});
        await cancelled.btn.click();await expectDirect(cancelled,'Try again');
        assert.equal(cancelled.stats().opens,1);assert.equal(cancelled.stats().polls,0);
        assert.equal((await cancelled.storage(keys.profile)).token,tokenGuest);await cancelled.context.close();

        const contested=await create({seedGuest:true,conflict:true});
        await contested.btn.click();await expectDirect(contested,'Keep guest profile');
        assert.equal((await contested.storage(keys.profile)).token,tokenGuest);
        await contested.page.getByRole('button',{name:'Sign in separately, keep guest'}).click();
        await expectDirect(contested);
        assert.equal((await contested.storage(keys.profile)).token,tokenOther);
        assert.equal((await contested.storage(keys.profile)).previousGuest.token,tokenGuest);
        assert.equal((await contested.storage(keys.pending))[0].token,tokenGuest);
        const starts=contested.stats().requests.filter(x=>x[1].endsWith('/web-start'));
        assert.equal(starts[0][2],'Bearer '+tokenGuest);assert.equal(starts[1][2],undefined);
        await contested.page.getByRole('button',{name:'Sign out of Google'}).click();await contested.page.getByRole('button',{name:'Sign out of Google'}).click();
        await contested.page.getByRole('button',{name:'Link Google account'}).waitFor();
        assert.equal((await contested.storage(keys.profile)).token,tokenGuest);assert.equal((await contested.storage(keys.pending))[0].token,tokenGuest);
        assert.deepEqual(contested.stats().errors,[]);await contested.context.close();

        for(const settings of [{disabled:true},{invalidURL:true}]){
            const e=await create(settings);await e.btn.click();
            await e.page.getByRole('button',{name:'Try again'}).waitFor();
            assert.equal(await e.page.getByRole('link',{name:'Open sign-in in browser'}).count(),0);
            assert.equal(e.stats().opens,0);assert.equal(e.stats().polls,0);assert.equal(await e.storage(keys.profile),null);
            await e.context.close();
        }
    }finally{if(browser)await browser.close();await new Promise(r=>frontend.close(r));}
});

test('Android message-port entry point opens one trusted URL and automatically completes without manual code', {timeout:30000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const nativeOrigin='https://appassets.androidplatform.net',proof='r'.repeat(43),calls=[];
    try{
        const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        await context.route(nativeOrigin+'/**',async route=>{
            const name=new URL(route.request().url()).pathname.split('/').pop()||'index.html';
            if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(name))return route.abort();
            return route.fulfill({status:200,contentType:assetTypes[name.split('.').pop()],body:await readFile(join(root,name))});
        });
        await context.route(api+'/**',async route=>{
            const req=route.request(),path=new URL(req.url()).pathname.replace('/api','');
            const answer=(value,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':nativeOrigin,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'},body:JSON.stringify(value)});
            if(req.method()==='OPTIONS')return answer({});
            calls.push([path,req.postDataJSON()||{}]);
            if(path.endsWith('/enabled'))return answer({enabled:true});
            if(path.endsWith('/native-start'))return answer({browserUrl:api+'/v1/auth/google/browser?launch='+launch,pollSecret,expiresIn:600});
            if(path.endsWith('/finish')){assert.deepEqual(req.postDataJSON(),{pollSecret,proof});return answer({status:'complete',...google,googleLinked:true,retainedGuest:false});}
            if(path==='/v1/daily')return answer(daily);
            if(path==='/v1/duels')return answer({duels:[]});
            if(path==='/v1/me')return answer({alias:google.alias,googleLinked:true,googleSession:true});
            throw Error('unexpected path '+path);
        });
        const page=await context.newPage();await page.goto(nativeOrigin+'/assets/index.html');
        // Simulate Android's origin-targeted native message port. Actual Google OAuth and
        // platform App Links still need one device smoke test after deployment.
        await page.evaluate(()=>{
            const channel=new MessageChannel();window.testNative=channel.port1;window.testMessages=[];
            channel.port1.onmessage=e=>window.testMessages.push(e.data);
            window.postMessage('switchyard-native-google',location.origin,[channel.port2]);
        });
        await page.waitForFunction(()=>window.testMessages.includes('ready'));
        await page.locator('#home:not([hidden])').waitFor();await page.locator('#homeOnline').click();await page.getByRole('heading',{name:'Date of birth'}).waitFor();assert.equal(calls.length,0);await declareAdult(page);
        const btn=page.getByRole('button',{name:'Continue with Google'});await btn.click();
        await page.waitForFunction(()=>window.testMessages.some(s=>s.startsWith('launch:')));
        assert.deepEqual(await page.evaluate(()=>window.testMessages),['ready','launch:'+api+'/v1/auth/google/browser?launch='+launch]);
        assert.equal(await page.getByLabel('Verification code').count(),0);assert.equal(await page.getByRole('button',{name:'Check sign-in'}).count(),0);
        assert.ok(!calls.some(([path])=>path.endsWith('/finish')));
        await page.evaluate(proof=>window.testNative.postMessage('proof:'+proof),proof);
        await page.getByRole('button',{name:'Sign out of Google'}).waitFor();
        assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).token,keys.profile),tokenGoogle);
        assert.equal(calls.filter(([path])=>path.endsWith('/finish')).length,1);
        assert.equal(calls.filter(([path])=>path.endsWith('/native-start')).length,1);
        await page.evaluate(proof=>window.testNative.postMessage('proof:'+proof),proof);
        await page.waitForTimeout(100);
        assert.equal(calls.filter(([path])=>path.endsWith('/finish')).length,1);
        const beforeReload=calls.length;await page.reload();await page.locator('#home:not([hidden])').waitFor();await page.locator('#homeOnline').click();await page.getByRole('heading',{name:'Date of birth'}).waitFor();
        assert.equal(calls.length,beforeReload);await declareAdult(page);await page.getByRole('button',{name:'Sign out of Google'}).waitFor();
    }finally{await browser.close();}
});

test('Unknown and underage users make zero API or third-party requests, even with old profile, replay and inbound native proof', {timeout:30000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const nativeOrigin='https://appassets.androidplatform.net',nativeKey='switchyard:online:google-native:1',restrictionKey='switchyard:online:restriction:1';
    try{
        const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        let external=[];
        await context.route('**/*',async route=>{
            const url=new URL(route.request().url());
            if(url.origin!==nativeOrigin){external.push(url.href);return route.abort();}
            const name=url.pathname.split('/').pop()||'index.html';
            if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(name))return route.abort();
            return route.fulfill({status:200,contentType:assetTypes[name.split('.').pop()],body:await readFile(join(root,name))});
        });
        await context.addInitScript(({keys,guest,nativeKey,pollSecret})=>{
            if(!localStorage.getItem('test-seeded')){
                localStorage.setItem(keys.profile,JSON.stringify(guest));
                localStorage.setItem(keys.pending,JSON.stringify([{token:guest.token,id:'d:2026-12-01',proof:{ticks:1,actions:[]}}]));
                localStorage.setItem(nativeKey,JSON.stringify({pollSecret,expires:Date.now()+500000,originalToken:guest.token,separate:false}));
                localStorage.setItem('test-seeded','true');
            }
        },{keys,guest,nativeKey,pollSecret});
        const page=await context.newPage();await page.goto(nativeOrigin+'/assets/index.html');
        const nativeBridge=async()=>{
            await page.evaluate(()=>{
                const channel=new MessageChannel();window.testNative=channel.port1;window.testMessages=[];
                channel.port1.onmessage=e=>window.testMessages.push(e.data);
                window.postMessage('switchyard-native-google',location.origin,[channel.port2]);
            });
            await page.waitForFunction(()=>window.testMessages.includes('ready'));
        };
        await nativeBridge();
        await page.evaluate(()=>window.testNative.postMessage('proof:'+'r'.repeat(43)));
        await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#switchyard-online-dialog[open]').count(),0);
        await page.locator('#homeOnline').click();await page.getByRole('heading',{name:'Date of birth'}).waitFor();
        for(const label of ['Day','Month','Year'])assert.equal(await page.getByLabel(label,{exact:true}).inputValue(),'');
        assert.doesNotMatch(await page.locator('#switchyard-online-dialog').innerText(),/18|adult|minimum age/i);
        assert.equal(await page.getByRole('button',{name:'Continue with Google'}).count(),0);
        assert.equal(external.length,0);
        await page.getByLabel('Day',{exact:true}).fill('31');await page.getByLabel('Month',{exact:true}).fill('2');await page.getByLabel('Year',{exact:true}).fill('2016');await page.getByRole('button',{name:'Continue',exact:true}).click();
        await page.getByText('Check the date you entered.').waitFor();assert.equal(external.length,0);
        await page.getByLabel('Day',{exact:true}).fill('10');await page.getByLabel('Month',{exact:true}).fill('4');await page.getByLabel('Year',{exact:true}).fill(String(new Date().getFullYear()-10));await page.getByRole('button',{name:'Continue',exact:true}).click();
        await page.getByRole('heading',{name:'Play without an account'}).waitFor();assert.equal(await page.getByRole('button',{name:'Continue with Google'}).count(),0);assert.equal(external.length,0);
        await page.getByRole('button',{name:'Privacy and deleting data'}).click();await page.getByText(/Ask a parent or guardian/).waitFor();
        assert.equal(await page.locator('#switchyard-online-dialog a').count(),0);
        const state=await page.evaluate(({keys,nativeKey,restrictionKey})=>({profile:JSON.parse(localStorage.getItem(keys.profile)),pending:JSON.parse(localStorage.getItem(keys.pending)),native:localStorage.getItem(nativeKey),restricted:JSON.parse(localStorage.getItem(restrictionKey)),keys:Object.keys(localStorage)}),{keys,nativeKey,restrictionKey});
        assert.deepEqual(state.profile,guest);assert.equal(state.pending.length,1);assert.equal(state.native,null);assert.equal(state.restricted,true);assert.ok(!state.keys.some(k=>/birth|dob/i.test(k)));
        await page.getByRole('button',{name:'Return to game'}).click();await page.goto(nativeOrigin+'/assets/index.html?duel=0123456789abcdef');await nativeBridge();
        await page.evaluate(()=>window.testNative.postMessage('proof:'+'r'.repeat(43)));
        await page.locator('#home:not([hidden])').waitFor();await page.getByRole('heading',{name:'Play without an account'}).waitFor();
        assert.equal(await page.getByRole('heading',{name:'Date of birth'}).count(),0);assert.equal(await page.getByRole('button',{name:'Enable rankings and duels'}).count(),0);
        await page.getByRole('button',{name:'Return to game'}).click();
        await page.locator('#privacyLink').click();await page.getByRole('heading',{name:'Privacy and deleting data'}).waitFor();
        await page.getByRole('button',{name:'Return to game'}).click();
        assert.deepEqual(external,[]);
        assert.deepEqual(await page.evaluate(()=>window.testMessages),['ready']);
    }finally{await browser.close();}
});
