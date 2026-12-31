'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],...['style.css','online.css','campaign-map.css','international-map.css'].map(x=>[x,'text/css']),...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('country default, maps, country selector, independent unlocked rewards and language',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{
        for(const [locale,expected,first,model] of [['en-GB','gb','London','gb-scotsman'],['en-US','us','Chicago','us-jupiter']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
            const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
            await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
            await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
            assert.equal(await page.evaluate(()=>gameCountry),expected);
            assert.equal(await page.locator('#homeCollection').textContent(),(expected==='gb'?'0/15':'0/11'));
            await page.locator('#homeCampaigns').tap();
            assert.equal(await page.locator('.campaign-map [data-campaign]').count(),expected==='gb'?11:3);
            assert.ok((await page.locator('[data-campaign=city]').innerText()).includes(first));
            assert.equal(await page.locator('[data-campaign=city]').isEnabled(),true);
            assert.equal(await page.locator('[data-campaign=mountain]').isEnabled(),false);
            assert.equal(await page.locator('[data-campaign=port]').isEnabled(),false);
            await page.locator('[data-campaign=city]').tap();
            await page.locator('[data-stage="0"]').tap();
            if(await page.locator('#route-play').count())await page.locator('#route-play').tap();
            for(let attempts=0;attempts<30&&await page.evaluate(()=>corrections().length);attempts++){
                const i=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+i+'"]').tap();
            }
            assert.equal(await page.evaluate(()=>corrections().length),0);
            await page.locator('#go').tap();await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
            await page.locator('#reward-collection').waitFor();await page.locator('#reward-collection').tap();
            assert.equal(await page.locator('.collection-card.unlocked').count(),1);
            const arts=await page.evaluate(()=>locomotiveCollection.map(m=>internationalTrainSprite(m.id).toDataURL()));
            assert.equal(new Set(arts).size,expected==='gb'?15:11);
            await page.locator('[data-model="'+model+'"]').tap();await page.locator('#equip-model').tap();
            assert.equal(await page.evaluate(()=>campaignProgress.skin),model);
            await page.reload();await page.locator('#home:not([hidden])').waitFor();
            await page.locator('#homeCountry').tap();await page.locator('[data-country=pl]').tap();
            assert.equal(await page.locator('#homeCollection').textContent(),'0/12');
            await page.locator('#homeCountry').tap();await page.locator('[data-country='+expected+']').tap();
            assert.equal(await page.locator('#homeCollection').textContent(),(expected==='gb'?'1/15':'1/11'));
            assert.equal(await page.evaluate(()=>campaignProgress.skin),model);
            await page.goto(url+'/?lang=pl');assert.equal(await page.evaluate(()=>gameCountry),expected);
            assert.equal(await page.locator('#homeCollection').textContent(),(expected==='gb'?'1/15':'1/11'));
            await page.locator('#homeCampaigns').tap();
            assert.equal(await page.locator('[data-campaign=city]').isEnabled(),true);
            assert.equal(await page.locator('[data-campaign=mountain]').isEnabled(),false);
            // Progress alone earns the new freight models, then switch/equip in the real gallery.
            const freight=expected==='gb'?'gb-class99':'us-et44';
            await page.evaluate(()=>{
                for(const c of campaignList)for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,c.id,stage,3,200);
                saveCampaignProgress(campaignProgress);
            });
            await page.locator('#close').tap();
            await page.locator('#homeProfile').tap();
            assert.equal(await page.locator('.collection-card.unlocked').count(),expected==='gb'?15:11);
            await page.locator('[data-model="'+freight+'"]').tap();
            const specs=await page.locator('.technical-specs').innerText();
            assert.ok(specs.includes('120 km/h'));
            assert.ok(specs.includes(expected==='gb'?'500 kN':'890 kN'));
            await page.locator('#equip-model').tap();
            await page.reload();await page.locator('#home:not([hidden])').waitFor();
            assert.equal(await page.evaluate(()=>campaignProgress.skin),freight);
            await context.close();
        }
        assert.deepEqual(errors,[]);
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});
