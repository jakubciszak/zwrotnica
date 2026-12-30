'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const http=require('node:http');const fs=require('node:fs/promises');const path=require('node:path');const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('country currencies on actual mobile routes, country switch, map, collection, workshop and purchases in both languages',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const language of ['pl','en']){
        const context=await browser.newContext({locale:language==='pl'?'pl-PL':'en-GB',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        const balances={};const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
        await page.goto(url+'/?lang='+language);await page.locator('#home:not([hidden])').waitFor();
        const select=async id=>{await page.locator('#homeCountry').tap();await page.locator('[data-country='+id+']').tap()};
        const cash=(amount,id)=>page.evaluate(([amount,id])=>formatGameCurrency(amount,id),[amount,id]);
        const includes=async(locator,amount,id)=>assert.ok((await locator.innerText()).includes(await cash(amount,id)),await locator.innerText());
        for(const [id,symbol,code] of [['pl','◈ PL','◈ PL'],['gb','◈ GB','◈ GB'],['us','◈ US','◈ US']]){
            await select(id);
            assert.ok((await cash(12345,id)).includes(symbol));assert.doesNotMatch(await cash(12345,id),/zł|GBP|USD|PLN|£|\$/);
            // No conversion or inherited funds from previously played countries.
            assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),0);
            await includes(page.locator('#homeGold'),0,id);
            await page.locator('#homeCampaigns').tap();
            await includes(page.locator('.currency-balance'),0,id);
            await page.locator('[data-campaign=city]').tap();await page.locator('[data-stage="0"]').tap();
            if(await page.locator('#postcard-play').isVisible())await page.locator('#postcard-play').tap();
            if(await page.locator('#route-play').isVisible())await page.locator('#route-play').tap();
            assert.equal(await page.locator('#modal').evaluate(d=>d.open),false);
            for(let i=0;i<30&&await page.evaluate(()=>corrections().length);i++){const pos=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+pos+'"]').tap()}
            assert.equal(await page.evaluate(()=>corrections().length),0);
            await page.locator('#go').tap();await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
            const reward=page.locator('.workshop-reward');await reward.waitFor();
            const earned=await page.evaluate(()=>workshopBalance(campaignProgress));assert.ok(earned>=20&&earned<=40);
            await includes(reward,earned,id);
            await page.locator('#reward-collection').tap();await includes(page.locator('.collection-banner'),earned,id);
            await page.locator('#collection-workshop').tap();
            await includes(page.locator('.workshop-balance'),earned,id);
            assert.ok((await page.locator('#content').innerText()).includes(code));
            const price=await page.evaluate(()=>workshopUpgrades.find(u=>u.id==='precision').costs[0]);
            await includes(page.locator('[data-buy-upgrade=precision]'),price,id);
            assert.ok((await page.locator('.workshop-price-gap').first().innerText()).includes(symbol));
            await page.locator('#close').tap();await page.evaluate(()=>{awardCampaign(campaignProgress,'city',1,3,200);saveCampaignProgress(campaignProgress);showHome()});
            const balance=await page.evaluate(()=>workshopBalance(campaignProgress));
            await page.locator('#homeWorkshop').tap();await page.locator('[data-buy-upgrade=precision]').tap();
            const tx=page.locator('.workshop-transaction');await includes(tx,price,id);await includes(tx,balance,id);await includes(tx,balance-price,id);
            assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),balance-price);balances[id]=balance-price;
            await page.locator('#close').tap();await page.evaluate(()=>showHome());
        }
        // Save remains separate, exact and intact on reload and country switching.
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        for(const id of ['pl','gb','us']){
            await select(id);const balance=await page.evaluate(()=>workshopBalance(campaignProgress));
            assert.equal(balance,balances[id]);
            await includes(page.locator('#homeGold'),balance,id);
        }
        await context.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
