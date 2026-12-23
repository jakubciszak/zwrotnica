'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],...['style.css','online.css','campaign-map.css','international-map.css'].map(x=>[x,'text/css']),...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
test('driver creator, independent progression-unlocked outfits, local name and avatar survive reload',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{
        const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const homeButtons=await page.locator('.home-identity button').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().width));assert.ok(homeButtons.every(w=>w>120),JSON.stringify(homeButtons));
        await page.locator('#homeDriver').tap();assert.equal(await page.locator('[data-uniform]').count(),10);assert.equal(await page.locator('[data-uniform]:enabled').count(),1);
        const initial=await page.locator('#driverPreview').evaluate(c=>c.toDataURL());
        await page.locator('#driverName').fill('  Kuba <b>  ');
        await page.locator('[data-driver-key=skin][data-driver-value=deep]').tap();
        await page.locator('[data-driver-key=hair][data-driver-value=curly]').tap();
        await page.locator('[data-driver-key=face][data-driver-value=oval]').tap();
        assert.notEqual(await page.locator('#driverPreview').evaluate(c=>c.toDataURL()),initial);
        await page.locator('#saveDriver').tap();
        assert.equal(await page.locator('#homeDriverName').textContent(),'Kuba <b>');
        assert.equal(await page.locator('#homeDriverName b').count(),0);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homeDriverName').textContent(),'Kuba <b>');
        await page.locator('#homeDriver').tap();assert.equal(await page.locator('[data-driver-value=deep]').getAttribute('aria-pressed'),'true');
        await page.locator('#driverBack').tap();
        // Actually beat the first Polish route and verify new steam outfit reward.
        await page.locator('#homePlay').tap();await page.locator('#tutorialSkip').tap();
        for(let i=0;i<30&&await page.evaluate(()=>corrections().length);i++){const pos=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+pos+'"]').tap()}
        assert.equal(await page.evaluate(()=>corrections().length),0);
        await page.locator('#go').tap();await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
        await page.locator('#reward-driver').waitFor();await page.locator('#reward-driver').tap();
        assert.equal(await page.locator('[data-uniform=pl-steam]').isEnabled(),true);
        assert.equal(await page.locator('[data-uniform=pl-diesel]').isEnabled(),false);
        assert.equal(await page.locator('[data-uniform=gb-steam]').isEnabled(),false);
        await page.locator('[data-uniform=pl-steam]').tap();await page.locator('#saveDriver').tap();
        await page.locator('#homeCountry').tap();await page.locator('[data-country=us]').tap();await page.locator('#homeDriver').tap();
        assert.equal(await page.locator('[data-uniform=pl-steam]').getAttribute('aria-pressed'),'true');
        assert.equal(await page.locator('[data-uniform=pl-steam]').isEnabled(),true);
        assert.equal(await page.locator('[data-uniform=us-steam]').isEnabled(),false);
        await page.locator('#driverBack').tap();
        await page.goto(url+'/?lang=en');assert.equal(await page.locator('#homeDriverName').textContent(),'Kuba <b>');
        await page.locator('#homeDriver').tap();assert.equal(await page.locator('#modalName').textContent(),'Your driver');
        assert.equal(await page.locator('[data-uniform=pl-steam]').getAttribute('aria-pressed'),'true');
        assert.deepEqual(errors,[]);
        await context.close();
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});
