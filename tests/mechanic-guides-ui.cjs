'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');const root=path.join(__dirname,'..');

test('Actual mobile mechanic guides: first encounter pauses before planning; skip/next, animation, replay and persisted once-only PL/EN with reduced motion',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[],network=[];
    try{for(const locale of ['pl-PL','en-GB']){
        const reduced=locale==='en-GB';const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:reduced?'reduce':'no-preference'});const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));await page.route('**/*',r=>{if(r.request().url().startsWith(url))return r.continue();network.push(r.request().url());return r.abort()});await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#mechanicCanvas').count(),0);assert.deepEqual(await page.evaluate(()=>[...mechanicSeen]),[]);
        // Unlock only the first four stages, then use the real campaign picker.
        await page.evaluate(()=>{selectCampaignCountry('pl');campaignProgress=createCampaignProgress(null);campaignProgress.layoutSeed=12345;for(let i=0;i<4;i++)awardCampaign(campaignProgress,'city',i,3,200);saveCampaignProgress(campaignProgress);showHome();});
        await page.locator('#homeCampaigns').tap();await page.locator('[data-region="city"]').tap();await page.locator('[data-stage="4"]').tap();
        await page.locator('#mechanicCanvas').waitFor();assert.equal(await page.locator('#modalName').innerText(),locale==='pl-PL'?'Rozjazdy i objazdy':'Switches and detours');
        const state=await page.evaluate(()=>({mode,paused,clock:remaining,points:points().total,moves,board:l.grid,progress:JSON.stringify(campaignProgress),ids:mechanicsForRun()}));
        assert.equal(state.mode,'ready');assert.equal(state.paused,true);assert.equal(state.moves,0);assert.ok(state.ids.includes('switch')&&state.ids.includes('loop'));
        await page.evaluate(()=>advance(50));assert.equal(await page.evaluate(()=>remaining),state.clock);
        const image0=await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL());
        if(reduced){await page.waitForTimeout(150);assert.equal(await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL()),image0);}
        await page.locator('#mechanicNextStep').tap();assert.notEqual(await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL()),image0);
        if(!reduced){const first=await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL());await page.waitForFunction(v=>document.querySelector('#mechanicCanvas').toDataURL()!==v,first);await page.locator('#mechanicPlay').tap();const still=await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL());await page.waitForTimeout(150);assert.equal(await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL()),still);}
        for(const view of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){await page.setViewportSize(view);await page.locator('#mechanicContinue').scrollIntoViewIfNeeded();const box=await page.locator('#mechanicContinue').boundingBox();assert.ok(box.width>=100&&box.height>=44&&box.x>=0&&box.y>=0&&box.y+box.height<=view.height+1,JSON.stringify({view,box}));}
        if(process.env.GUIDE_SCREEN&&locale==='pl-PL')await page.screenshot({path:process.env.GUIDE_SCREEN});
        await page.locator('#mechanicContinue').tap();assert.equal(await page.locator('#modalName').innerText(),locale==='pl-PL'?'Pętla powrotna':'Return loop');
        assert.deepEqual(await page.evaluate(()=>[...mechanicSeen]),['switch']);await page.locator('#mechanicSkip').tap();assert.equal(await page.locator('#modal').evaluate(d=>d.open),false);assert.equal(await page.evaluate(()=>paused),false);
        assert.equal(await page.evaluate(()=>JSON.stringify(campaignProgress)),state.progress);assert.equal(await page.evaluate(()=>l.grid),state.board);assert.equal(await page.evaluate(()=>remaining),state.clock);assert.equal(await page.evaluate(()=>moves),0);
        await page.evaluate(()=>retry());assert.equal(await page.locator('#modal').evaluate(d=>d.open),false);
        // The user can reopen by name from the current objectives. Replay does
        // not touch the live board or pending timer.
        await page.locator('#mission').tap();await page.locator('#missionMechanics').tap();await page.locator('[data-mechanic-id="loop"]').tap();await page.locator('#mechanicCanvas').waitFor();await page.locator('#close').tap();await page.locator('#mechanicLibraryBack').tap();await page.locator('#back').tap();assert.equal(await page.evaluate(()=>moves),0);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();await page.locator('#homePlay').tap();assert.equal(await page.locator('#mechanicCanvas').count(),0);
        // Encounter every new mechanic from real later campaign boards; never
        // mark anything just from choosing a country or loading the home menu.
        const visited=await page.evaluate(()=>{
            for(const c of campaignList){for(let j=campaignRoutes(campaignProgress,c.id).length;j<c.tiers.length;j++)awardCampaign(campaignProgress,c.id,j,3,200);}
            const boards=[['city',6],['city',7],['mountain',7],['port',0],['port',7],['podlasie',2],['gorny-slask',7]];const found=[];
            for(const [id,n] of boards){startCampaign(id,n);const active=mechanicsForRun(),pending=active.filter(x=>!mechanicSeen.has(x));if(pending.length){if(!modal.open||!document.querySelector('#mechanicCanvas'))throw Error('Missing first-exposure guide: '+pending);for(const x of pending)found.push(x);document.querySelector('#mechanicSkip').click();}if(modal.open)throw Error('Guide did not close');}
            return found;
        });
        for(const id of ['bonus','multi','mountain','bridge','station','dispatch','three','key-loop','cargo','crossing'])assert.ok(visited.includes(id),JSON.stringify(visited));
        // All lessons also render through the manual tutorial library,
        // independently of whether that mechanic is currently unlocked.
        await page.evaluate(()=>showHome());await page.locator('#homeTutorial').tap();await page.locator('#tutorialMechanics').tap();
        const libraryIds=await page.locator('[data-mechanic-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.mechanicId));
        assert.equal(libraryIds.length,15);
        for(const id of libraryIds){await page.locator('[data-mechanic-id="'+id+'"]').tap();await page.locator('#mechanicCanvas').waitFor();await page.locator('#mechanicNextStep').tap();assert.ok((await page.locator('#mechanicCanvas').evaluate(c=>c.toDataURL())).length>1000);await page.locator('#close').tap();}
        assert.match(await page.locator('#modalName').innerText(),locale==='pl-PL'?/Instruktaże mechanik/:/Mechanic guides/);await context.close();
    }assert.deepEqual(errors,[]);assert.deepEqual(network,[]);}finally{await browser.close();await new Promise(r=>server.close(r))}
});
