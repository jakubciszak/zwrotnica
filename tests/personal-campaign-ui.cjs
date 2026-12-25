'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],...['style.css','online.css','campaign-map.css','international-map.css'].map(x=>[x,'text/css']),...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('mobile campaign maps are private to each save, fixed through retry, reload, country switching and migration',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[],external=[];
    async function open(saved){
        const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>{if(route.request().url().startsWith(url))return route.continue();external.push(route.request().url());return route.abort()});
        if(saved)await context.addInitScript(saved=>{if(!localStorage.getItem('zwrotnica:campaigns:v1'))localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify(saved))},saved);
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();return {context,page};
    }
    const routes=page=>page.evaluate(()=>campaignList[0].tiers.map((_,stage)=>campaignBoard('city',stage,campaignProgress).board));
    try{
        const first=await open(),second=await open();
        const original=await routes(first.page);
        assert.notEqual(await first.page.evaluate(()=>campaignProgress.layoutSeed),await second.page.evaluate(()=>campaignProgress.layoutSeed));
        assert.notDeepEqual(original,await routes(second.page));
        const page=first.page;
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();await page.locator('[data-stage="0"]').tap();
        assert.deepEqual(await page.evaluate(()=>l),original[0]);
        const tap=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+tap+'"]').tap();await page.locator('#retry').tap();
        assert.equal(await page.evaluate(()=>moves),0);assert.deepEqual(await page.evaluate(()=>l),original[0]);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();assert.deepEqual(await page.evaluate(()=>l),original[0]);
        await page.locator('#homeCountry').tap();await page.locator('[data-country=gb]').tap();
        await page.locator('#homeCountry').tap();await page.locator('[data-country=pl]').tap();assert.deepEqual(await routes(page),original);
        await first.context.close();await second.context.close();
        const legacy=await open({version:1,routes:{city:[{stars:3,points:100}]},last:{id:'city',stage:1},skin:'classic'});
        const old=legacy.page;
        assert.equal(await old.evaluate(()=>campaignProgress.legacyRouteCounts.city),2);
        assert.equal(await old.evaluate(()=>JSON.stringify(l)===JSON.stringify(campaignBoard('city',1).board)),true);
        const oldRoutes=await routes(old);
        assert.equal(await old.evaluate(()=>campaignBoard('city',2,campaignProgress).seed!==campaignBoard('city',2).seed),true);
        await old.reload();await old.locator('#home:not([hidden])').waitFor();assert.deepEqual(await routes(old),oldRoutes);
        assert.equal(await old.evaluate(()=>campaignTotals(campaignProgress).points),100);
        await legacy.context.close();
        assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});
