'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const http=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('Earned reward cards: open all after real mobile win, preserve earned progress, do not repeat or grant in training',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];try{for(const [locale,language,model] of [['pl-PL','pl','pt47'],['en-GB','en','gb-scotsman']]){
        const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));const external=[];
        await page.route('**/*',route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url());return route.abort()}return route.continue()});
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();await page.locator('#homePlay').tap();await page.locator('#tutorialSkip').tap();
        async function complete(maxRemaining=null){
            if(await page.locator('#postcard-play').isVisible())await page.locator('#postcard-play').tap();
            if(await page.locator('#route-play').isVisible())await page.locator('#route-play').tap();
            assert.equal(await page.locator('#modal').evaluate(d=>d.open),false);
            // Solve through the visible touch controls, then advance the real simulation.
            for(let i=0;i<30&&await page.evaluate(()=>corrections().length);i++){const pos=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+pos+'"]').tap()}
            assert.equal(await page.evaluate(()=>corrections().length),0);
            if(maxRemaining!==null)await page.evaluate(n=>{remaining=Math.min(remaining,Math.max(1,n))},maxRemaining);
            await page.locator('#go').tap();await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
            await page.locator('#result-home').waitFor();assert.equal(await page.evaluate(()=>mode),'won');
        }
        await complete();assert.equal(await page.locator('.reward-cards h3').innerText(),language==='pl'?'Zdobyte nagrody':'Earned rewards');
        const cards=page.locator('.reward-card');assert.equal(await cards.count(),4);
        const before=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
        assert.equal(await page.locator('#reward-open-all').isEnabled(),true);
        const country=language==='pl'?'pl':'gb',outfit=country+'-steam';
        const equipModel=page.locator('[data-reward-equip="model:'+model+'"]'),equipOutfit=page.locator('[data-reward-equip="outfit:'+outfit+'"]');
        assert.equal(await equipModel.isHidden(),true);assert.equal(await equipOutfit.isHidden(),true);
        await page.locator('[data-reward-key="model:'+model+'"]').tap();
        assert.equal(await equipModel.isVisible(),true);assert.equal(await equipOutfit.isHidden(),true);
        // First real locomotive is automatically selected by existing game rules.
        assert.equal(await equipModel.innerText(),language==='pl'?'✓ Wybrana do gry':'✓ Selected for play');
        assert.equal(await equipModel.getAttribute('aria-pressed'),'true');
        assert.ok(await equipModel.evaluate(e=>e.getBoundingClientRect().height>=44));
        assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),before);
        await equipModel.tap();assert.equal(await equipModel.getAttribute('aria-pressed'),'true');
        assert.equal(await equipModel.innerText(),language==='pl'?'✓ Wybrana do gry':'✓ Selected for play');
        const after=JSON.parse(before);after.skin=model;assert.deepEqual(await page.evaluate(()=>loadCampaignProgress()),after);
        await page.locator('#reward-open-all').tap();assert.equal(await page.locator('.reward-card.revealed').count(),4);
        assert.equal(await page.locator('[data-reward-key="model:'+model+'"] canvas').count(),1);
        assert.equal(await page.locator('.reward-card canvas[data-reward-outfit]').count(),1);
        assert.equal(await page.locator('.reward-card .reward-medal').count(),2);
        assert.equal(await page.locator('#reward-open-all').isDisabled(),true);
        assert.deepEqual(await page.evaluate(()=>loadCampaignProgress()),after);
        assert.equal(await page.locator('[data-reward-equip]').count(),2);
        assert.equal(await equipOutfit.innerText(),language==='pl'?'Załóż strój':'Wear outfit');
        assert.equal(await equipOutfit.getAttribute('aria-pressed'),'false');
        await equipOutfit.tap();assert.equal(await equipOutfit.getAttribute('aria-pressed'),'true');
        assert.equal(await equipOutfit.innerText(),language==='pl'?'✓ Założony':'✓ Wearing');
        assert.equal(await page.evaluate(()=>loadDriver().uniform),outfit);
        await equipOutfit.tap();await equipModel.tap();
        assert.deepEqual(await page.evaluate(()=>loadCampaignProgress()),after);
        assert.equal(await page.evaluate(()=>collectionUnread().length),0);
        if(process.env.REWARD_SCREENSHOT){await page.locator('.reward-cards').scrollIntoViewIfNeeded();await page.screenshot({path:process.env.REWARD_SCREENSHOT+'-'+language+'.png'});}
        await page.locator('#reward-collection').tap();await page.locator('#close').tap();
        assert.equal(await page.locator('.reward-card.revealed').count(),4);
        assert.equal(await equipModel.getAttribute('aria-pressed'),'true');assert.equal(await equipOutfit.getAttribute('aria-pressed'),'true');
        const previousTime=await page.evaluate(()=>departureRemaining);
        await page.locator('#again').tap();await complete(previousTime);assert.equal(await page.locator('.reward-card').count(),0);
        assert.equal(await page.evaluate(()=>runWorkshop.goldGain),0);
        assert.equal(await page.evaluate(()=>runWorkshop.skin),model);
        await page.evaluate(()=>startCampaign('city',1));await complete();
        assert.equal(await page.locator('[data-reward-key^="model:"]').count(),0);
        await page.evaluate(()=>startCampaign('city',2));await complete();
        assert.equal(await page.locator('[data-reward-key^="model:"]').count(),language==='pl'?0:1);
        let chosen=model;
        if(await page.locator('#reward-open-all').count())await page.locator('#reward-open-all').tap();
        if(language==='en'){
            chosen='gb-mallard';const pick=page.locator('[data-reward-equip="model:'+chosen+'"]');
            assert.equal(await pick.innerText(),'Drive this model');assert.equal(await pick.getAttribute('aria-pressed'),'false');
            if(process.env.REWARD_SCREENSHOT){await pick.scrollIntoViewIfNeeded();await page.screenshot({path:process.env.REWARD_SCREENSHOT+'-before-equipping.png'});}
            const previous=await page.evaluate(()=>loadCampaignProgress());
            await pick.tap();assert.equal(await pick.getAttribute('aria-pressed'),'true');
            assert.equal(await pick.innerText(),'✓ Selected for play');
            assert.deepEqual(await page.evaluate(()=>loadCampaignProgress()),{...previous,skin:chosen});
        }
        await page.locator('#result-home').tap();await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>locomotiveProgress(locomotiveById(''+campaignSkins.find(s=>locomotiveById(s.id)&&s.unlocked(campaignProgress)).id),campaignProgress).unlocked),true);
        assert.equal(await page.locator('#collectionUnread').isHidden(),true);
        assert.equal(await page.evaluate(()=>loadCampaignProgress().skin),chosen);
        assert.equal(await page.evaluate(()=>loadDriver().uniform),outfit);
        await page.locator('#homeCountry').tap();await page.locator('[data-country=us]').tap();
        assert.equal(await page.evaluate(()=>loadCampaignProgress().skin),'classic');
        assert.equal(await page.evaluate(()=>loadDriver().uniform),outfit); // outfits are deliberately wearable anywhere
        await page.locator('#homeCountry').tap();await page.locator('[data-country='+country+']').tap();
        assert.equal(await page.evaluate(()=>loadCampaignProgress().skin),chosen);
        // Training doesn't unlock cards, even when it is a successful run.
        await page.evaluate(()=>startTraining(0));await complete();assert.equal(await page.locator('.reward-card').count(),0);
        await context.close();assert.deepEqual(external,[]);
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
