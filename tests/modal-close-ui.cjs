'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');

const assets=new Map([['index.html','text/html'],...['style.css','online.css','campaign-map.css','international-map.css'].map(f=>[f,'text/css']),...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(f=>[f,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');

test('all modal close controls stay reachable; nested panels return safely and keep earned rewards',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{
        const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(file)){res.writeHead(404);res.end();return}
        try{res.setHeader('content-type',assets.get(file)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',file)))}catch{res.writeHead(404);res.end()}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url='http://127.0.0.1:'+server.address().port;
    let browser;
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [locale,closeName] of [['pl-PL','Zamknij'],['en','Close']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
            const page=await context.newPage(),errors=[],network=[];await experiencedMechanics(page);
            page.on('pageerror',err=>errors.push(String(err)));
            await page.route('**/*',route=>{
                if(!route.request().url().startsWith(url)){network.push(route.request().url());return route.abort()}
                return route.continue();
            });
            await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
            const close=page.locator('#close'),modal=page.locator('#modal'),title=page.locator('#modalName');
            async function assertControl(dialog,button,heading,scroll=false){
                await button.waitFor({state:'visible'});
                assert.equal(await button.getAttribute('aria-label'),closeName);
                if(scroll)await dialog.evaluate(d=>d.scrollTop=d.scrollHeight);
                const geometry=await button.evaluate((b,h)=>{
                    const r=b.getBoundingClientRect(),d=b.closest('dialog').getBoundingClientRect(),tr=document.querySelector(h).getBoundingClientRect();
                    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                    return {width:r.width,height:r.height,top:r.top,inside:r.top>=d.top&&r.bottom<=d.bottom&&r.left>=d.left&&r.right<=d.right,clear:r.left>=tr.right-1,hittable:b===hit||b.contains(hit),topGap:r.top-d.top};
                },heading);
                assert.ok(geometry.width>=44&&geometry.height>=44&&geometry.inside&&geometry.clear&&geometry.hittable&&geometry.topGap<90,JSON.stringify(geometry));
            }
            // Profile and unsaved draft: X must not change the stored avatar.
            await page.locator('#homeDriver').tap();const oldName=await page.locator('#homeDriverName').textContent();
            await page.locator('#driverName').fill('Niezapisana');
            await assertControl(modal,close,'#modalName',true);await close.tap();
            assert.equal(await page.locator('#homeDriverName').textContent(),oldName);assert.equal(await modal.isVisible(),false);
            // Home collection, locked model detail, workshop, and home settings return to their source.
            await page.locator('#homeProfile').tap();const collectionTitle=await title.innerText();
            await assertControl(modal,close,'#modalName',true);
            if(process.env.MODAL_TEST_SCREEN&&locale==='pl-PL')await page.screenshot({path:process.env.MODAL_TEST_SCREEN+'/collection-scrolled.png'});
            await page.locator('[data-model=pt47]').tap();await assertControl(modal,close,'#modalName',true);await close.tap();assert.equal(await title.innerText(),collectionTitle);
            await page.locator('#collection-workshop').tap();await assertControl(modal,close,'#modalName',true);
            if(process.env.MODAL_TEST_SCREEN&&locale==='pl-PL')await page.screenshot({path:process.env.MODAL_TEST_SCREEN+'/workshop-scrolled.png'});
            await page.keyboard.press('Escape');assert.equal(await title.innerText(),collectionTitle);await close.tap();assert.equal(await modal.isVisible(),false);
            await page.locator('#homeSettings').tap();const settingsTitle=await title.innerText();
            await page.locator('#homeDifficulty').tap();await assertControl(modal,close,'#modalName');await close.tap();assert.equal(await title.innerText(),settingsTitle);
            await page.locator('#homeLanguage').tap();await close.tap();assert.equal(await title.innerText(),settingsTitle);
            await page.locator('#settingsCountry').tap();await close.tap();assert.equal(await title.innerText(),settingsTitle);await close.tap();
            // Campaign, region, classic levels and nested country navigation.
            await page.locator('#homeCampaigns').tap();const mapTitle=await title.innerText();
            await assertControl(modal,close,'#modalName',true);await page.locator('[data-campaign=city]').tap();
            await assertControl(modal,close,'#modalName',true);await close.tap();assert.equal(await title.innerText(),mapTitle);
            await page.locator('#classic').tap();await page.evaluate(()=>requestModalClose());assert.equal(await title.innerText(),mapTitle);
            await page.locator('#mapCountry').tap();await close.tap();assert.equal(await title.innerText(),mapTitle);
            await page.locator('#profile').tap();await close.tap();assert.equal(await title.innerText(),mapTitle);await close.tap();
            // Closing the age form is a pure cancellation; DOB is erased and no provider is contacted.
            await page.locator('#homeOnline').tap();
            const online=page.locator('#switchyard-online-dialog'),onlineClose=online.locator('.sw-online-close');
            await online.getByRole('button',{name:locale==='en'?'Rankings and Google profile':'Ranking i profil Google'}).tap();assert.equal(await online.locator('input').count(),0);
            await assertControl(online,onlineClose,'#sw-online-title',true);await onlineClose.tap();
            assert.equal(await online.isVisible(),false);assert.equal(network.length,0);
            await page.locator('#homeOnline').tap();assert.equal(await online.locator('input').count(),0);
            await online.getByRole('button',{name:locale==='en'?'Privacy and deleting data':'Prywatność i usunięcie danych'}).tap();await assertControl(online,onlineClose,'#sw-online-title',true);
            await page.setViewportSize({width:873,height:393});await assertControl(online,onlineClose,'#sw-online-title',true);await onlineClose.tap();assert.equal(await online.isVisible(),false);
            await page.setViewportSize({width:393,height:873});
            // Test the actual first route and its victory: all rewards and gold survive X and nested navigation.
            await page.locator('#homePlay').tap();await page.locator('#tutorialSkip').tap();await page.evaluate(()=>help());await close.tap();
            await page.locator('#mobileMenu').tap();assert.equal(await page.locator('#mobileMenu').getAttribute('aria-label'),closeName);
            assert.equal(await page.locator('#mobileMenu span').textContent(),'×');await page.locator('#mobileMenu').tap();assert.equal(await page.locator('#mobileOptions').isHidden(),true);
            for(let i=0;i<30&&await page.evaluate(()=>corrections().length);i++){const pos=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+pos+'"]').tap()}
            assert.equal(await page.evaluate(()=>corrections().length),0);
            await page.locator('#go').tap();await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
            await page.locator('#reward-workshop').waitFor();const resultTitle=await title.innerText();
            const saved=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
            await assertControl(modal,close,'#modalName',true);
            await page.locator('#reward-workshop').tap();await assertControl(modal,close,'#modalName',true);
            await close.tap();assert.equal(await title.innerText(),resultTitle);
            await page.locator('#reward-collection').tap();await assertControl(modal,close,'#modalName',true);
            await page.locator('[data-model=pt47]').tap();await page.locator('#detail-workshop').tap();await close.tap();assert.equal(await title.innerText(),'Pt47');
            await close.tap();assert.equal(await title.innerText(),collectionTitle);
            await page.evaluate(()=>requestModalClose());assert.equal(await title.innerText(),resultTitle);
            await page.locator('#reward-driver').tap();await close.tap();assert.equal(await title.innerText(),resultTitle);
            await close.tap();assert.equal(await page.locator('#home').isVisible(),true);assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),saved);
            // Explicitly non-dismissible modal is never discarded by Escape/native back.
            await page.evaluate(()=>show('Protected','<p>Explicit choice</p>',false));
            assert.equal(await close.isHidden(),true);assert.equal(await page.evaluate(()=>requestModalClose()),false);
            await page.keyboard.press('Escape');assert.equal(await modal.isVisible(),true);await page.evaluate(()=>dismiss());
            assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
            await context.close();
        }
    }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
});
