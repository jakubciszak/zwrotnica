'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');const http=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('Offline regional postcards: mobile victory, revisit and reload in Polish and English',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[],external=[];
    try{for(const [locale,city,mountain] of [['pl-PL','Mazowsze','Podhale i Tatry'],['en-GB','London & the Thames','Scottish Highlands']]){
        const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url());return route.abort()}return route.continue()});
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>Object.values(regionPostcards).reduce((sum,country)=>sum+Object.keys(country).length,0)),25);
        assert.ok(await page.evaluate(()=>Object.values(regionPostcards).every(country=>Object.values(country).every(region=>region.places.length>=3&&region.places.every(place=>place.length===5&&place.every(Boolean))))));
        await page.route('**/postcard-bison.webp',route=>route.abort());
        assert.deepEqual(await page.evaluate(async()=>{const c=document.createElement('canvas');return [await postcardArt(c,'bison'),c.dataset.postcardArt,c.width,c.height]}),[false,'fallback',160,92]);
        await page.unroute('**/postcard-bison.webp');
        // Fresh document avoids either decoded-image cache reuse or caching the aborted load.
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        const art=await page.evaluate(async()=>Promise.all([...postcardScenes].map(async scene=>{
            const c=document.createElement('canvas'),success=await postcardArt(c,scene);
            return {scene,success,size:[c.width,c.height],data:c.toDataURL()};
        })));
        assert.equal(art.length,await page.evaluate(()=>postcardScenes.size));assert.ok(art.length>=78);assert.equal(new Set(art.map(a=>a.data)).size,art.length);
        assert.ok(art.every(a=>a.success&&a.size[0]>=320&&a.size[0]/a.size[1]===16/9),JSON.stringify(art.map(({scene,success,size})=>({scene,success,size}))));
        // See this region as a Tourist before earning it in the regular campaign.
        await page.locator('#homeTourist').tap();
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=mountain]').tap();
        await page.locator('[data-stage="0"]').tap();
        assert.equal(await page.locator('#modalName').innerText(),mountain);
        assert.equal(await page.evaluate(()=>postcardSeen('mountain')),true);
        await page.locator('#postcard-back').tap();
        await page.evaluate(()=>showHome());await page.locator('#homeTourist').tap();
        assert.equal(await page.evaluate(()=>postcardSeen('mountain')),false);
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();
        const initialProgress=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
        assert.equal(await page.locator('#region-postcard strong').innerText(),city);
        await page.locator('#region-postcard').tap();assert.equal(await page.locator('#modalName').innerText(),city);
        assert.equal(await page.locator('.postcard-figures canvas').count(),3);
        await page.waitForFunction(()=>document.querySelectorAll('.postcard-figures canvas[data-postcard-art="illustrated"]').length===3);
        await page.locator('#postcard-back').tap();
        assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),initialProgress);
        // Prepopulate seven completed routes; final route is won through real simulation.
        await page.evaluate(()=>{for(let i=0;i<7;i++)awardCampaign(campaignProgress,'city',i,3,200);saveCampaignProgress(campaignProgress);campaignPicker('city')});
        await page.locator('[data-stage="7"]').tap();
        async function complete(){
            // Align route before departure, re-align dynamically at switch occupancy.
            await page.evaluate(()=>{for(let n=0;n<200&&corrections().length;n++){document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}});
            assert.equal(await page.evaluate(()=>corrections().length),0);
            await page.locator('#go').tap();
            await page.evaluate(()=>{for(let i=0;i<12000&&mode==='run';i++){for(let n=0;n<200&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();advance(.025)}advance(1.05);});
            await page.locator('#result-home').waitFor();assert.equal(await page.evaluate(()=>mode),'won');
        }
        await complete();
        assert.equal(await page.locator('#discover-new-region strong').innerText(),mountain);
        const before=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
        if(await page.locator('#reward-open-all').count())await page.locator('#reward-open-all').tap();
        if(locale==='en-GB')await page.evaluate(()=>{newRegions=[];result()});
        await page.locator('#next-campaign').tap();
        assert.equal(await page.locator('#modalName').innerText(),mountain);
        assert.equal(await page.locator('.postcard-figures canvas').count(),3);
        await page.waitForFunction(()=>document.querySelectorAll('.postcard-figures canvas[data-postcard-art="illustrated"]').length===3);
        assert.equal(await page.evaluate(()=>postcardSeen('mountain')),true);
        assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),before);
        if(process.env.POSTCARD_SCREENSHOT)await page.screenshot({path:process.env.POSTCARD_SCREENSHOT+'-'+locale+'.png'});
        await page.locator('#postcard-back').tap();
        assert.equal(await page.locator('#discover-new-region').count(),0);
        await page.locator('#next-campaign').tap();
        assert.equal(await page.locator('.postcard-intro').isVisible(),false);
        if(await page.locator('#route-play').count())await page.locator('#route-play').tap();
        assert.equal(await page.evaluate(()=>campaignId),'mountain');
        assert.equal(await page.evaluate(()=>campaignStage),0);
        await page.locator('#gameHome').tap();
        await page.reload();await page.locator('#home:not([hidden])').waitFor();assert.equal(await page.evaluate(()=>postcardSeen('mountain')),true);
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=mountain]').tap();
        await page.locator('#region-postcard').tap();assert.equal(await page.locator('#modalName').innerText(),mountain);
        await page.locator('#postcard-back').tap();await page.locator('#go-map').tap();await page.locator('[data-campaign=city]').tap();await page.locator('[data-stage="7"]').tap();
        await complete();assert.equal(await page.locator('#discover-new-region').count(),0);
        if(locale==='pl-PL'){
            await page.evaluate(()=>{for(const region of campaignList.slice(0,4))for(let i=0;i<8;i++)awardCampaign(campaignProgress,region.id,i,3,200);saveCampaignProgress(campaignProgress);showHome()});
            await page.locator('#homeCampaigns').tap();
            await page.locator('[data-region=podlasie]').tap();await page.locator('#region-postcard').tap();
            await page.waitForFunction(()=>document.querySelectorAll('.postcard-figures canvas[data-postcard-art="illustrated"]').length===3);
            assert.equal(await page.locator('#modalName').innerText(),'Podlasie');
            if(process.env.POSTCARD_SCREENSHOT)await page.screenshot({path:process.env.POSTCARD_SCREENSHOT+'-podlasie.png'});
        }else{
            await page.evaluate(()=>showHome());await page.locator('#homeCountry').tap();await page.locator('[data-country=pl]').tap();
        }
        await page.evaluate(()=>{for(const region of campaignList.slice(0,5))for(let i=0;i<8;i++)awardCampaign(campaignProgress,region.id,i,3,200);saveCampaignProgress(campaignProgress);showHome()});
        await page.locator('#homeCampaigns').tap();
        await page.locator('[data-campaign=port]').tap();
        await page.locator('#region-postcard').tap();
        await page.waitForFunction(()=>document.querySelectorAll('.postcard-figures canvas[data-postcard-art="illustrated"]').length===6);
        assert.equal(await page.locator('.postcard-figures canvas').count(),6);
        assert.match(await page.locator('.postcard-figures figure').first().innerText(),/Westerplatte/);
        assert.match(await page.locator('.postcard-figures').innerText(),locale==='pl-PL'?/Żuraw w Gdańsku/:/Gdańsk Crane/);
        assert.match(await page.locator('.postcard-figures').innerText(),locale==='pl-PL'?/Zamek w Malborku/:/Malbork Castle/);
        if(process.env.POSTCARD_SCREENSHOT)await page.screenshot({path:process.env.POSTCARD_SCREENSHOT+'-pomorze-'+locale+'.png'});
        await page.locator('#postcard-back').tap();await page.locator('#go-map').tap();
        await page.locator('[data-region=wielkopolska]').tap();await page.locator('#region-postcard').tap();
        await page.waitForFunction(()=>document.querySelectorAll('.postcard-figures canvas[data-postcard-art="illustrated"]').length===3);
        assert.equal(await page.locator('#modalName').innerText(),locale==='pl-PL'?'Wielkopolska':'Greater Poland');
        assert.match(await page.locator('.postcard-figures').innerText(),locale==='pl-PL'?/Parowozownia Wolsztyn/:/Wolsztyn Steam Locomotive Depot/);
        if(process.env.POSTCARD_SCREENSHOT){await page.locator('.postcard-figures figure').last().scrollIntoViewIfNeeded();await page.screenshot({path:process.env.POSTCARD_SCREENSHOT+'-wielkopolska-'+locale+'.png'});}

        // Tourist can visit any region. Its first route must also introduce
        // an unseen region without first unlocking or clicking its postcard tile.
        await page.evaluate(()=>showHome());
        await page.locator('#homeCountry').tap();await page.locator('[data-country=us]').tap();
        await page.locator('#homeTourist').tap();
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=mountain]').tap();
        const touristBefore=await page.evaluate(()=>JSON.stringify(touristProgress));
        await page.locator('[data-stage="0"]').tap();
        assert.equal(await page.locator('.postcard-intro').count(),1);
        assert.match(await page.locator('.postcard-stamp').innerText(),locale==='pl-PL'?/PRZYSTANEK W PODRÓŻY/:/A STOP ALONG THE JOURNEY/);
        assert.equal(await page.evaluate(()=>JSON.stringify(touristProgress)),touristBefore);
        await page.locator('#postcard-play').tap();
        if(await page.locator('#route-play').count())await page.locator('#route-play').tap();
        assert.equal(await page.evaluate(()=>campaignId),'mountain');
        assert.equal(await page.evaluate(()=>campaignStage),0);
        assert.equal(await page.locator('.postcard-intro').isVisible(),false);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        await page.locator('#homePlay').tap();
        if(await page.locator('#route-play').count())await page.locator('#route-play').tap();
        assert.equal(await page.locator('.postcard-intro').isVisible(),false);
        await context.close();
    }assert.deepEqual(external,[]);assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});


test('Upgrade from 0.9.4: historic Tourist view does not suppress earned Dolny Slask intro',{timeout:45000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    try{
        const page=await browser.newPage({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
        await experiencedMechanics(page);
        const legacy=JSON.stringify(['pl:dolny-slask']);
        await page.addInitScript(value=>{if(!localStorage.getItem('zwrotnica:postcards-seen:v1'))localStorage.setItem('zwrotnica:postcards-seen:v1',value)},legacy);
        await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('.postcard-intro').isVisible(),false);
        // Simulate the final successful run, using endGame's actual awards and unlock path.
        await page.evaluate(()=>{const index=campaignList.findIndex(r=>r.id==='wielkopolska');for(const region of campaignList.slice(0,index))for(let i=0;i<region.tiers.length;i++)awardCampaign(campaignProgress,region.id,i,3,200);for(let i=0;i<7;i++)awardCampaign(campaignProgress,'wielkopolska',i,3,200);saveCampaignProgress(campaignProgress);startCampaign('wielkopolska',7);endGame(true);result()});
        assert.equal(await page.locator('#discover-new-region strong').innerText(),'Dolny Śląsk');
        const progress=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
        await page.locator('#next-campaign').tap();
        assert.equal(await page.locator('#modalName').innerText(),'Dolny Śląsk');
        assert.match(await page.locator('.postcard-stamp').innerText(),/ODŁÓŻ BILET/);
        assert.equal(await page.evaluate(()=>postcardSeen('dolny-slask')),true);
        assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),progress);
        assert.equal(await page.evaluate(()=>localStorage.getItem('zwrotnica:postcards-seen:v1')),legacy);
        await page.locator('#postcard-back').tap();
        assert.equal(await page.locator('#discover-new-region').count(),0);
        await page.locator('#next-campaign').tap();assert.equal(await page.locator('.postcard-intro').isVisible(),false);
        if(await page.locator('#route-play').count())await page.locator('#route-play').tap();
        await page.evaluate(()=>showHome());await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>postcardSeen('dolny-slask')),true);
        await page.locator('#homeTourist').tap();assert.equal(await page.evaluate(()=>postcardSeen('dolny-slask')),false);
        await page.locator('#homeCampaigns').tap();await page.locator('[data-region=dolny-slask]').tap();
        await page.locator('[data-stage="0"]').tap();assert.equal(await page.locator('#modalName').innerText(),'Dolny Śląsk');
        assert.match(await page.locator('.postcard-stamp').innerText(),/PRZYSTANEK W PODRÓŻY/);
        assert.equal(await page.evaluate(()=>postcardSeen('dolny-slask')),true);
        assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('zwrotnica:postcards-seen:v2')).sort()),['pl:campaign:dolny-slask','pl:tourist:dolny-slask']);
        // Only the expected last-played route may change after starting it.
        const expected={...JSON.parse(progress),last:{id:'dolny-slask',stage:0}};
        assert.deepEqual(await page.evaluate(()=>loadCampaignProgress()),expected);
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});
