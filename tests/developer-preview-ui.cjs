'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const root=path.join(__dirname,'..');
test('owner-only preview opens later campaign junctions without saving a fake win, and revokes access on sign-out',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{
        const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!/^[a-zA-Z0-9._-]+$/.test(file)){res.writeHead(404);res.end();return;}
        try{res.setHeader('content-type',file.endsWith('.html')?'text/html':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'image/webp');res.end(await fs.readFile(path.join(root,file)));}catch{res.writeHead(404);res.end();}
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const page=await browser.newPage({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[];
    try{
        await experiencedMechanics(page);
        await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
        page.on('pageerror',err=>errors.push(String(err)));
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        await page.locator('#homeSettings').tap();assert.equal(await page.locator('#developerUnlock').count(),0);
        await page.evaluate(()=>{window.SwitchyardPlayGamesBackup={developerAuthorized:()=>false};homeSettings();});
        assert.equal(await page.locator('#developerUnlock').count(),0);
        await page.evaluate(()=>{window.SwitchyardPlayGamesBackup={developerAuthorized:()=>true};homeSettings();});
        await page.locator('#developerUnlock').tap();await page.locator('[data-developer-region=dolny-slask]').tap();
        assert.equal(await page.locator('[data-developer-stage]').count(),8);
        const snapshot=()=>page.evaluate(()=>({campaigns:JSON.stringify(campaignProgress),tourist:JSON.stringify(touristProgress),stored:localStorage.getItem(campaignStorageKey()),stars:JSON.stringify(stamps),records:JSON.stringify(records)}));
        const before=await snapshot();
        const signal=page.locator('[data-developer-stage]').filter({hasText:'🚦'}).first();await signal.tap();
        assert.equal(await page.evaluate(()=>campaignId),'dolny-slask');
        assert.equal(await page.evaluate(()=>!!developerRun&&l.signals.length>=2),true);
        assert.equal(await page.locator('#signalControls').isVisible(),true);
        // Exercise the real scoring endpoint, not fake progress in storage.
        await page.evaluate(()=>{endGame(true);result();});
        assert.deepEqual(await snapshot(),before);
        await page.locator('#developer-exit').tap();
        assert.deepEqual(await snapshot(),before);
        await page.locator('#homeSettings').tap();await page.locator('#developerUnlock').tap();await page.locator('[data-developer-region=malopolska]').tap();await page.locator('[data-developer-stage="7"]').tap();
        await page.evaluate(()=>{window.SwitchyardPlayGamesBackup={developerAuthorized:()=>false};window.SwitchyardGame.developerAccessChanged()});
        await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>developerRun===null),true);
        await page.locator('#homeSettings').tap();assert.equal(await page.locator('#developerUnlock').count(),0);
        assert.deepEqual(await snapshot(),before);assert.deepEqual(errors,[]);
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});

test('native store bridge reveals owner button only after native verified pairing, sends no code or identifier through JS',{timeout:60000},async()=>{
    const origin='https://appassets.androidplatform.net';
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[];
    try{
        await context.route('**/*',async route=>{
            const url=new URL(route.request().url()),f=url.pathname.split('/').pop();
            if(url.origin!==origin||!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(f))return route.abort();
            let content=await fs.readFile(f.startsWith('play-games-')?path.join(root,'android/play-games-pilot/src/main/assets',f):path.join(root,f));
            if(f==='index.html')content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
            return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:content});
        });
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await experiencedMechanics(page);await page.goto(origin+'/assets/index.html');await page.locator('#home:not([hidden])').waitFor();
        await page.evaluate(()=>{
            window.mockRequests=[];const channel=new MessageChannel();window.mockPort=channel.port1;
            channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
            window.dispatchEvent(new MessageEvent('message',{origin:location.origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));
        });
        const state=(authenticated,store=true)=>page.evaluate(({authenticated,store})=>window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated,store,automatic:false})),{authenticated,store});
        const dev=authorized=>page.evaluate(authorized=>window.mockPort.postMessage(JSON.stringify({type:'developerState',authorized})),authorized);
        await state(false);await dev(true);await page.locator('#homeSettings').tap();
        assert.equal(await page.locator('#developerUnlock').count(),0);assert.equal(await page.locator('#developerVersion').count(),0);
        await page.locator('#homeSettingsBack').tap();await state(true,false);await dev(true);
        await page.locator('#homeSettings').tap();assert.equal(await page.locator('#developerUnlock').count(),0);assert.equal(await page.locator('#developerVersion').count(),0);
        await page.locator('#homeSettingsBack').tap();await state(true,true);await dev(false);
        await page.waitForFunction(()=>window.SwitchyardPlayGamesBackup.developerPairAvailable());
        await page.locator('#homeSettings').tap();assert.equal(await page.locator('#developerUnlock').count(),0);
        for(let i=0;i<6;i++)await page.locator('#developerVersion').tap();
        assert.deepEqual(await page.evaluate(()=>window.mockRequests),[]);
        await page.locator('#developerVersion').tap();await page.waitForFunction(()=>window.mockRequests.length===1);
        assert.deepEqual(await page.evaluate(()=>window.mockRequests),[{type:'developerPair'}]);
        await dev(true);await page.locator('#developerUnlock').waitFor();
        assert.equal(await page.locator('#developerVersion').count(),0);
        await page.locator('#developerUnlock').tap();await page.locator('[data-developer-region=malopolska]').tap();
        await state(false);await page.locator('#home:not([hidden])').waitFor();await page.locator('#homeSettings').tap();
        assert.equal(await page.locator('#developerUnlock').count(),0);assert.equal(await page.locator('#developerVersion').count(),0);
        assert.deepEqual(errors,[]);
    }finally{await browser.close();}
});
