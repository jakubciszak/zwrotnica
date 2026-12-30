'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const {createServer}=require('../online-server/server.cjs');
const origin='https://ios-switchyard.test';
test('iOS family mode: offline startup, no sign-in, PL/EN and native bridge co-op',{timeout:60000},async()=>{
    const backend=createServer();await new Promise(r=>backend.listen(0,'127.0.0.1',r));
    const api='http://127.0.0.1:'+backend.address().port;
    let browser;const calls=[],copies=[],errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        async function open(locale,viewport){
            const ctx=await browser.newContext({locale,viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
            await ctx.exposeBinding('nativeRequest',async(_,data)=>{
                assert.match(data.path,/^\/v1\/family\/(daily|create|join|room|result|attempt|live|coop\/(create|join|room|action))\?rules=3$/);
                assert.ok(data.token===null||/^[a-f0-9]{64}$/.test(data.token));
                calls.push(data);
                const res=await fetch(api+'/api'+data.path,{method:data.method,headers:{...(data.token?{Authorization:'Bearer '+data.token}:{}),...(data.body?{'Content-Type':'application/json'}:{})},body:data.body??undefined});
                return {status:res.status,body:await res.text()};
            });
            await ctx.exposeBinding('nativeCopy',(_,data)=>{copies.push(data);return true;});
            await ctx.addInitScript(()=>{Object.defineProperty(window,'SwitchyardIOS',{value:true});window.webkit={messageHandlers:{familyRequest:{postMessage:window.nativeRequest},inviteCopy:{postMessage:window.nativeCopy}}};});
            await ctx.route('**/*',async route=>{
                const u=new URL(route.request().url());assert.equal(u.origin,origin);const f=u.pathname.split('/').pop();assert.match(f,/^[a-z0-9-]+\.(js|css|html|webp)$/);
                return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:await fs.readFile(path.join(__dirname,'..',f))});
            });
            const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
            await p.goto(origin+'/index.html');await p.locator('#home:not([hidden])').waitFor();
            assert.equal(await p.locator('#homeGoogle').isVisible(),false);
            await p.locator('#homeOnline').tap();
            const pl=locale.startsWith('pl');await p.getByRole('heading',{name:pl?'Graj online':'Play online',exact:true}).waitFor();
            assert.equal(await p.getByRole('button',{name:pl?'Nowy pojedynek':'New duel',exact:true}).count(),1);
            assert.equal(await p.evaluate(()=>SwitchyardOnline.externalAllowed()),false);
            await p.getByRole('button',{name:pl?'Kooperacja na żywo':'Live co-op',exact:true}).tap();
            return p;
        }
        const a=await open('en-GB',{width:390,height:844}),b=await open('pl-PL',{width:834,height:1194});
        assert.deepEqual(calls,[]);
        await a.setViewportSize({width:750,height:381});
        const join=a.getByRole('button',{name:'Join co-op',exact:true});
        await join.waitFor();
        const rect=await join.boundingBox();
        assert.ok(rect.y>=0&&rect.y+rect.height<=382,JSON.stringify(rect));
        await a.setViewportSize({width:390,height:844});
        await a.getByRole('button',{name:'New co-op room',exact:true}).tap();
        await a.getByLabel('Co-op code',{exact:true}).waitFor();const code=await a.getByLabel('Co-op code',{exact:true}).inputValue();
        await a.getByRole('button',{name:'Copy link',exact:true}).tap();
        assert.equal(copies[0],'https://zwrotnica.miedzykodem.dev/coop?code='+code);
        await b.getByLabel('Kod zaproszenia do kooperacji',{exact:true}).fill(code);
        await b.getByRole('button',{name:'Dołącz do kooperacji',exact:true}).tap();await b.locator('#coopGame').waitFor();
        assert.ok(calls.some(c=>c.path.startsWith('/v1/family/coop/create')));
        assert.ok(calls.some(c=>c.path.startsWith('/v1/family/coop/join')));
        assert.ok(calls.filter(c=>c.path.includes('/coop/create')||c.path.includes('/coop/join')).every(c=>c.token===null));
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>backend.close(r));}
});
