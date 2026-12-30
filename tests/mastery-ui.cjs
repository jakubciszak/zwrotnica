'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
const assets=new Map([['index.html','text/html'],...['style.css','online.css','campaign-map.css','international-map.css'].map(x=>[x,'text/css']),...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
for(const f of require('node:fs').readdirSync(root).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('mobile mastery cards launch real 4× routes, track early departure, reject slowed runs and duplicate rewards, preserve stored results', {timeout:90000}, async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(root,f)));});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    let browser;const errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',e=>errors.push(String(e)));
        await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
        await context.addInitScript(()=>{if(!localStorage.getItem('zwrotnica:campaigns:v1'))localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify({version:1,layoutSeed:23}));});
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        async function menu(){await page.locator('#homeMastery').tap();await page.locator('[data-mastery-type=fast]').waitFor();}
        async function launch(type,stage){
            await page.locator('[data-mastery-type='+type+']').tap();await page.locator('[data-mastery-route=city][data-stage="'+stage+'"]').tap();
            if(await page.locator('#route-play').isVisible())await page.locator('#route-play').tap();
            await page.locator('#grid button').first().waitFor();
        }
        async function solveAndDepart(){
            await page.evaluate(()=>{for(let n=0;n<200&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();if(corrections().length)throw Error('not aligned');});
            await page.locator('#go').tap();assert.equal(await page.evaluate(()=>mode),'run');
        }
        async function finish(){
            const out=await page.evaluate(()=>{for(let i=0;i<3000&&mode==='run';i++)advanceOfflineFrame(.025);return {mode,issue,stars:rating(),early:departureRemaining};});
            assert.equal(out.mode,'won',JSON.stringify(out));await page.evaluate(()=>advance(1.05));await page.locator('#result-home').waitFor();return out;
        }
        async function home(){await page.locator('#result-home').tap();await page.locator('#home:not([hidden])').waitFor();}
        const read=()=>page.evaluate(()=>({ledger:readMastery(campaignProgress),balance:workshopBalance(campaignProgress),points:masteryPoints(campaignProgress,readMastery(campaignProgress))}));
        await menu();assert.equal(await page.locator('.mastery-card').count(),13);assert.equal(await page.locator('#mastery-weekly').isHidden(),true);await page.locator('#mastery-tab-weekly').tap();assert.equal(await page.locator('#mastery-permanent').isHidden(),true);assert.equal(await page.locator('.mastery-weekly:visible').count(),2);await page.locator('#mastery-tab-permanent').tap();assert.ok((await page.locator('#modalName').innerText()).includes('Wyzwania'));
        if(process.env.MASTERY_SCREENSHOT)await page.screenshot({path:process.env.MASTERY_SCREENSHOT});
        await launch('fast',0);await solveAndDepart();assert.equal(await page.locator('#playbackRate').innerText(),'4×');
        const win=await finish();assert.ok(win.early>=15);const after=await read();assert.equal(after.ledger.routes['city:0'].fast,true);assert.ok(after.ledger.routes['city:0'].early>=15);assert.equal(after.ledger.routes['city:0'].combo,win.stars===3?true:undefined);
        assert.ok(await page.locator('#result-mastery').isVisible());
        // Retry same puzzle, intentionally slow for a physics step, then finish at 4×.
        await page.locator('#again').tap();await solveAndDepart();await page.locator('#fastForward').tap();assert.equal(await page.locator('#playbackRate').innerText(),'1×');await page.evaluate(()=>advanceOfflineFrame(.1));await page.locator('#fastForward').tap();await page.locator('#fastForward').tap();await finish();
        assert.equal(await page.evaluate(()=>masteryRun.fast),false);const repeated=await read();assert.equal(Object.keys(repeated.ledger.routes).length,1);assert.equal(repeated.points,after.points);
        await home();await menu();await launch('fast',1);await solveAndDepart();await finish();await home();
        await menu();await launch('fast',2);await solveAndDepart();await finish();const three=await read();assert.equal(Object.values(three.ledger.routes).filter(f=>f.fast).length,3);assert.ok(three.points>=100);assert.ok((await page.locator('.mastery-result').innerText()).includes('Pełna para'));
        await home();await page.reload();await page.locator('#home:not([hidden])').waitFor();assert.deepEqual(await read(),three);
        // Continue a normal campaign run; speed selection is not global.
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();await page.locator('[data-stage="3"]').tap();if(await page.locator('#route-play').isVisible())await page.locator('#route-play').tap();await solveAndDepart();assert.equal(await page.locator('#playbackRate').innerText(),'1×');await finish();const slow=await read();assert.equal(slow.ledger.routes['city:3'].fast,undefined);await home();
        // An explicitly unassisted challenge suppresses owned workshop powers
        // without deleting the purchased upgrade or consuming extra currency.
        const purchased=await page.evaluate(()=>{const bought=workshopPurchase(campaignProgress,campaignProgress.skin,'departure');if(!bought)throw Error('fixture needs earned currency');campaignProgress=bought;saveCampaignProgress(bought);return workshopBalance(bought);});
        await menu();await launch('manual',4);assert.equal(await page.evaluate(()=>Object.keys(runWorkshop.owned).length),0);assert.equal(await page.evaluate(()=>limit),await page.evaluate(()=>originalPlanningLimit));await solveAndDepart();await finish();assert.equal(await page.evaluate(()=>readMastery(campaignProgress).routes['city:4'].manual),true);assert.equal(await page.evaluate(()=>workshopRank('departure')),0);assert.ok(await page.evaluate(()=>workshopRanks(campaignProgress,campaignProgress.skin).departure)>0);assert.ok((await read()).balance>=purchased);await home();
        // Tourist is not a mastery source and the option is hidden.
        await page.locator('#homeTourist').tap();assert.equal(await page.locator('#homeMastery').isHidden(),true);
        const beforeTourist=await read();await page.evaluate(()=>startCampaign('city',0));await solveAndDepart();await finish();assert.deepEqual(await read(),beforeTourist);await home();
        await page.locator('#homeTourist').tap();await page.locator('#homeSettings').tap();await page.locator('#resetProgress').tap();await page.locator('#confirmProgressReset').tap();await page.locator('#progressResetDone').tap();assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('switchyard:mastery:v1:')).length),0);
        await context.close();
        const en=await browser.newContext({locale:'en-GB',viewport:{width:873,height:393},isMobile:true,hasTouch:true});const english=await en.newPage();await experiencedMechanics(english);english.on('pageerror',e=>errors.push(String(e)));await english.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await english.goto(url+'/?lang=en');await english.locator('#homeMastery').tap();assert.equal(await english.locator('#modalName').innerText(),'Driver challenges');assert.equal(await english.locator('.mastery-card').count(),13);await english.locator('[data-mastery-type=dispatch]').tap();assert.ok((await english.locator('#content').innerText()).includes('No eligible route is unlocked'));await en.close();
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
