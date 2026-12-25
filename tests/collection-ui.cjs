'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const http=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('collection: earn a real locomotive, preview its facts, equip and preserve it on a mobile browser',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];try{for(const locale of ['pl-PL','en']){
        const context=await b.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75,reducedMotion:locale==='en'?'reduce':'no-preference'});const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));const external=[];
        await page.route('**/*',route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url());return route.abort()}return route.continue()});
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();assert.equal(await page.locator('#homeCollection').textContent(),'0/12');assert.equal(await page.locator('#collectionUnread').isHidden(),true);
        const portraits=await page.evaluate(()=>locomotiveCollection.map(m=>collectionTrainSprite(m.id).toDataURL()));assert.equal(new Set(portraits).size,12);
        assert.ok(await page.evaluate(()=>locomotiveCollection.every(m=>{const c=collectionTrainSprite(m.id);return c.width===60&&c.height===40})));assert.notEqual(await page.evaluate(()=>collectionTrainSprite('pt47',0).toDataURL()),await page.evaluate(()=>collectionTrainSprite('pt47',.8).toDataURL()));
        await page.locator('#homeProfile').tap();assert.equal(await page.locator('.collection-card').count(),12);assert.equal(await page.locator('.collection-card.locked').count(),12);
        await page.locator('[data-model="pt47"]').tap();assert.equal(await page.locator('#equip-model').count(),0);assert.ok((await page.locator('.collection-goal').innerText()).includes('0/1'));
        await page.locator('#back-collection').tap();await page.locator('#close').tap();await page.locator('#homePlay').tap();await page.locator('#tutorialSkip').tap();
        // Play the first route; only valid moves earn the reward.
        for(let attempts=0;attempts<30&&await page.evaluate(()=>corrections().length);attempts++){
            const i=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+i+'"]').tap();
        }
        assert.equal(await page.evaluate(()=>corrections().length),0);await page.locator('#go').tap();await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
        await page.locator('#reward-collection').waitFor();
        const cards=page.locator('.reward-card'),firstModel=page.locator('[data-reward-key="model:pt47"]');
        assert.equal(await cards.count(),4);assert.equal(await page.locator('.reward-card.revealed').count(),0);
        assert.equal(await page.locator('.reward-cards').innerText().then(s=>s.includes('Pt47')),false);
        assert.equal(await page.locator('[data-reward-key="outfit:pl-steam"]').count(),1);
        assert.equal(await page.locator('[data-reward-key="badge:first"]').count(),1);
        const beforeReveal=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
        assert.equal(await page.evaluate(()=>locomotiveProgress(locomotiveById('pt47'),loadCampaignProgress()).unlocked),true);
        await firstModel.tap();assert.match(await firstModel.innerText(),/Pt47/);
        assert.equal(await firstModel.locator('canvas[data-train="pt47"]').count(),1);
        assert.equal(await page.locator('.reward-card.revealed').count(),1);
        assert.equal(await firstModel.getAttribute('aria-disabled'),'true');
        if(locale==='en')assert.equal(await firstModel.locator('.reward-art').evaluate(el=>getComputedStyle(el).animationName),'none');
        assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),beforeReveal);
        // Reopening the victory modal via the workshop preserves revealed cards.
        await page.locator('#reward-workshop').tap();await page.locator('#workshop-back').tap();
        await firstModel.waitFor();assert.equal(await firstModel.getAttribute('aria-disabled'),'true');
        assert.equal(await page.locator('.reward-card.revealed').count(),1);
        await page.locator('#reward-collection').tap();
        assert.equal(await page.locator('.collection-card.unlocked').count(),1);assert.equal(await page.locator('[data-model="pt47"].unseen').count(),0);await page.locator('[data-model="pt47"]').tap();assert.ok((await page.locator('.collection-facts').innerText()).includes('1948–1951'));assert.ok((await page.locator('.collection-story').innerText()).includes('180'));assert.ok((await page.locator('.technical-specs').innerText()).includes('110 km/h'));assert.ok((await page.locator('.technical-specs').innerText()).includes('127 kN'));
        await page.locator('#equip-model').tap();assert.equal(await page.evaluate(()=>campaignProgress.skin),'pt47');assert.equal(await page.locator('[data-model="pt47"].selected').count(),1);assert.equal(await page.locator('[data-model="pt47"].unseen').count(),0);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();assert.equal(await page.locator('#homeCollection').textContent(),'1/12');assert.equal(await page.evaluate(()=>campaignProgress.skin),'pt47');
        assert.equal(await page.locator('#homeProfile.has-unread').count(),1);await page.locator('#homeProfile').tap();assert.equal(await page.locator('[data-model="pt47"].selected').count(),1);assert.equal(await page.locator('[data-model="pt47"].unseen').count(),0);await page.locator('[data-extra=badge] summary').tap();await page.waitForFunction(()=>collectionUnread().length===0);assert.equal(await page.locator('#homeProfile.has-unread').count(),0);
        await page.locator('#close').tap();await page.locator('#homeDriver').tap();assert.equal(await page.locator('[data-uniform=pl-steam]').isEnabled(),true);await page.locator('#driverBack').tap();
        // Fixture progress grants an electric locomotive; both home and in-game steam depend on traction.
        const steamChecks=await page.evaluate(()=>{
            while(campaignTotals(campaignProgress).completed<locomotiveProgress(locomotiveById('eu07'),campaignProgress).target){const {id,stage}=campaignResume(campaignProgress);awardCampaign(campaignProgress,id,stage,3,200);}
            selectLocomotive('eu07');
            const electricHome=document.querySelector('.home-engine').classList.contains('no-steam');
            const ctx2=ctx(game),f=fleet[0],original=oval;let smoke=0;
            oval=(...args)=>{if(args[1]==='#d7e4ea')smoke++;return original(...args)};
            try {
                drawTrain(ctx2,f);const electricSmoke=smoke;
                selectLocomotive('pt47');drawTrain(ctx2,f);
                return {electricHome,electricSmoke,steamSmoke:smoke,steamHome:!document.querySelector('.home-engine').classList.contains('no-steam'),hybrid:engineHasSteam('eu07')};
            } finally {oval=original;}
        });
        assert.deepEqual(steamChecks,{electricHome:true,electricSmoke:0,steamSmoke:6,steamHome:true,hybrid:false});
        await context.close();assert.deepEqual(external,[]);
    }assert.deepEqual(errors,[]);}finally{await b.close();await new Promise(r=>server.close(r));}
});
