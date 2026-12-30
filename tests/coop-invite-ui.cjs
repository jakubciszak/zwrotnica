'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createServer}=require('../online-server/server.cjs');
const {readFile}=require('node:fs/promises');const {join}=require('node:path');
const {chromium}=require('playwright');
const root=join(__dirname,'..'),origin='https://zwrotnica.miedzykodem.dev',native='https://appassets.androidplatform.net';
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','locomotive-art.js','land.js','art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
test('Invitation URL joins exactly one private seat; expiry, malformed links, full rooms, same/other room and native intent simulation', {timeout:90000},async t=>{
    const backend=createServer({allowedOrigins:[origin,native]});await new Promise(r=>backend.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>backend.close(r)));
    const api='http://127.0.0.1:'+backend.address().port;
    async function create(){const r=await fetch(api+'/api/v1/family/coop/create?rules=3',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({level:0,difficulty:'easy'})});assert.equal(r.status,201);return r.json();}
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
    const network=[],errors=[];
    async function pageAt(url,isPilot=false){
        const ctx=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true});
        if(isPilot)await ctx.addInitScript(()=>{window.SwitchyardPlayGamesPilot=true;});
        await ctx.route(/https:\/\/(zwrotnica\.miedzykodem\.dev|appassets\.androidplatform\.net)\//,async r=>{
            const u=new URL(r.request().url()),name=(u.pathname==='/'||u.pathname==='/coop')?'index.html':u.pathname.replace(/^\/(assets\/)?/,'');
            if(!assets.has(name)){await r.fulfill({status:404,body:''});return;}
            await r.fulfill({status:200,contentType:assets.get(name)+'; charset=utf-8',body:await readFile(join(root,name))});
        });
        await ctx.route('https://switchyard.srv1201847.hstgr.cloud/**',async route=>{
            const u=new URL(route.request().url()),method=route.request().method(),data=route.request().postDataJSON();
            const headers={...route.request().headers()};network.push({method,path:u.pathname,data,auth:headers.authorization||null});delete headers.host;delete headers['content-length'];
            const response=await fetch(api+u.pathname+u.search,{method,headers,body:route.request().postDataBuffer()??undefined});await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
        });
        const page=await ctx.newPage();page.on('pageerror',err=>errors.push(String(err)));await page.goto(url);await page.locator('#home:not([hidden])').waitFor();return page;
    }
    const ordinary=await pageAt(origin+'/');assert.equal(network.length,0);
    await ordinary.locator('#homeOnline').tap();await ordinary.getByRole('button',{name:'Family online mode',exact:true}).tap();await ordinary.getByRole('button',{name:'Start online play'}).tap();await ordinary.getByRole('button',{name:'Live co-op',exact:true}).tap();await ordinary.getByRole('button',{name:'New co-op room'}).tap();
    const code=await ordinary.getByLabel('Co-op code').inputValue(),url=await ordinary.getByLabel('Co-op invite link').inputValue();assert.equal(url,origin+'/coop?code='+code);assert.match(code,/^[0-9a-f]{16}$/);
    const guest=await pageAt(url);await guest.locator('#coopBoard').waitFor();assert.equal(new URL(guest.url()).pathname,'/');assert.equal(new URL(guest.url()).search,'');
    const joins=()=>network.filter(x=>x.method==='POST'&&x.path.endsWith('/coop/join'));
    assert.deepEqual(joins().map(x=>x.data),[{code}]);assert.equal(joins()[0].auth,null);
    const full=await pageAt(url);await full.getByText('Room already has two players.',{exact:true}).waitFor();assert.equal(joins().length,2);
    const expired=await pageAt(origin+'/coop?code='+'0'.repeat(16));await expired.getByText('Room expired or was closed.',{exact:true}).waitFor();assert.equal(joins().length,3);
    for(const bad of ['/coop?code=bad','/coop?code='+code+'&code='+code,'/coop?code='+code+'#unexpected','/coop?code='+code+'#google-return=cancelled','/coop?code='+code+'&token=bogus']){
        const malformed=await pageAt(origin+bad);await malformed.getByText('Invalid room link.',{exact:false}).waitFor();assert.equal(joins().length,3);
    }
    await guest.reload();await guest.locator('#home:not([hidden])').waitFor();assert.equal(joins().length,3,'cleaned URL cannot replay join after reload');
    const fresh=await create(),other=await create(),mobile=await pageAt(native+'/assets/index.html',true);
    // Native WebView postWebMessage arrives with no Window source (a normal
    // cross-frame web postMessage always has a WindowProxy source).
    const send=(data,forged=false)=>mobile.evaluate(({data,forged})=>window.dispatchEvent(new MessageEvent('message',{data,source:forged?window:null})),{data,forged});
    await send('switchyard-coop-invite:'+fresh.code,true);await send('switchyard-coop-invite:invalid');assert.equal(joins().length,3);
    await send('switchyard-coop-invite:'+fresh.code);await mobile.locator('#coopBoard').waitFor();assert.equal(joins().length,4);
    await send('switchyard-coop-invite:'+fresh.code);assert.equal(joins().length,4);
    await send('switchyard-coop-invite:'+other.code);await mobile.getByText('You already have an active room.',{exact:false}).waitFor();assert.equal(await mobile.locator('#coopGame .coop-room-status #coopInviteConflict').count(),1);const conflictBoard=await mobile.locator('#coopBoard').boundingBox();assert.ok(conflictBoard&&conflictBoard.width>=120&&conflictBoard.height>=120);assert.equal(joins().length,4);assert.equal((await mobile.getByLabel('Co-op code').inputValue()),fresh.code);assert.equal(network.filter(x=>x.method==='DELETE').length,0);
    assert.ok(joins().every(x=>Object.keys(x.data).join()==='code'&&!x.auth));assert.deepEqual(errors,[]);
});
