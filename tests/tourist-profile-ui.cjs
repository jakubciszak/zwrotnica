'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
test('Distinct tourist menu and avatar, independent local clothing/name, safe mode switches, PL/EN and normal progress isolation',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[],external=[];
    try{for(const locale of ['pl-PL','en-GB']){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
        page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>{if(r.request().url().startsWith(url))return r.continue();external.push(r.request().url());return r.abort()});
        await page.addInitScript(()=>{localStorage.setItem('zwrotnica:country:v1','pl');if(!localStorage.getItem('zwrotnica:campaigns:v1'))localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify({version:1,routes:{city:[{stars:3,points:200}]},last:{id:'city',stage:0},layoutSeed:1323}));});
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const pl=locale==='pl-PL';const shot=process.env.TOURIST_SHOTS;
        assert.match(await page.locator('#homeTouristTitle').innerText(),pl?/Tryb turysty/:/Tourist mode/);
        assert.equal(await page.locator('#homeTourist').getAttribute('aria-pressed'),'false');
        const arts=await page.locator('[data-menu-art]').evaluateAll(nodes=>nodes.map(c=>c.toDataURL()));assert.equal(new Set(arts).size,6);assert.equal(await page.locator('#homeMastery').isVisible(),true);
        assert.ok(await page.locator('#homeTourist').evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.top>=0&&r.bottom<=innerHeight+1}),'tourist tile must be above mobile fold');
        if(shot)await page.screenshot({path:shot+'-driver-menu-'+locale+'.png'});
        await page.locator('#homeDriver').tap();await page.locator('#driverName').fill('Driver');
        await page.locator('[data-driver-key=title][data-driver-value=male]').tap();await page.locator('[data-driver-key=skin][data-driver-value=deep]').tap();await page.locator('[data-driver-key=hair][data-driver-value=short]').tap();
        await page.locator('[data-uniform=pl-steam]').tap();await page.locator('#saveDriver').tap();
        await page.locator('#homeSettings').tap();await page.locator('#homeDifficulty').tap();await page.locator('[data-pace=hard]').tap();await page.locator('#close').tap();
        const regular=await page.evaluate(()=>({profile:JSON.stringify(loadDriver()),progress:JSON.stringify(campaignProgress),raw:localStorage.getItem(campaignStorageKey()),driverArt:$('#homeDriverArt').toDataURL(),difficulty}));assert.equal(regular.difficulty,'hard');
        await page.locator('#homeTourist').tap();assert.equal(await page.evaluate(()=>touristMode()),true);assert.equal(await page.locator('#homeTourist').getAttribute('aria-pressed'),'true');
        assert.match(await page.locator('#homeTouristTitle').innerText(),pl?/Wróć do trybu maszynisty/:/Back to driver mode/);assert.notEqual(await page.locator('#homeDriverArt').evaluate(c=>c.toDataURL()),regular.driverArt);
        assert.equal(await page.locator('#homeWorkshop').isHidden(),true);assert.equal(await page.locator('#homeMastery').isHidden(),true);assert.equal(await page.locator('#homeProfile').isHidden(),true);assert.equal(await page.locator('#homeGoogle').isHidden(),true);assert.equal(await page.locator('#homeCampaigns strong').innerText(),pl?'Mapa podróży':'Travel map');
        assert.equal(await page.evaluate(()=>JSON.stringify(campaignProgress)),regular.progress);assert.equal(await page.evaluate(()=>localStorage.getItem(campaignStorageKey())),regular.raw);
        await page.locator('#homeDriver').tap();assert.equal(await page.locator('#modalName').innerText(),pl?'Profil turysty':'Tourist profile');
        assert.equal(await page.locator('[data-uniform]').count(),5);assert.equal(await page.locator('[data-uniform]:enabled').count(),5);assert.equal(await page.locator('[data-uniform=pl-steam]').count(),0);
        const initial=await page.locator('#driverPreview').evaluate(c=>c.toDataURL());await page.locator('#driverName').fill('Wędrowczyni');
        await page.locator('[data-driver-key=title][data-driver-value=female]').tap();await page.locator('[data-driver-key=hair][data-driver-value=braids]').tap();await page.locator('[data-driver-key=hairColor][data-driver-value=ginger]').tap();await page.locator('[data-driver-key=facialHair][data-driver-value=beard]').tap();await page.locator('[data-driver-key=accessory][data-driver-value=glasses]').tap();await page.locator('[data-uniform=tourist-hoodie]').tap();
        const custom=await page.locator('#driverPreview').evaluate(c=>c.toDataURL());assert.notEqual(custom,initial);
        if(shot){await page.locator('.driver-wardrobe').scrollIntoViewIfNeeded();await page.screenshot({path:shot+'-wardrobe-'+locale+'.png'});}
        await page.locator('#saveDriver').tap();assert.equal(await page.locator('#homeDriverName').innerText(),'Wędrowczyni');assert.equal(await page.locator('#homeDriverArt').evaluate(c=>c.toDataURL()),custom);
        assert.equal(await page.evaluate(()=>JSON.stringify(loadDriver())),regular.profile);
        const saved=await page.evaluate(()=>JSON.stringify(loadTouristProfile()));
        if(shot)await page.screenshot({path:shot+'-tourist-menu-'+locale+'.png'});
        await page.reload();await page.locator('#home:not([hidden])').waitFor();assert.equal(await page.evaluate(()=>touristMode()),true);assert.equal(await page.evaluate(()=>JSON.stringify(loadTouristProfile())),saved);assert.equal(await page.locator('#homeDriverArt').evaluate(c=>c.toDataURL()),custom);
        await page.locator('#homeTourist').tap();assert.equal(await page.evaluate(()=>difficulty),'hard');assert.equal(await page.locator('#homeDriverArt').evaluate(c=>c.toDataURL()),regular.driverArt);assert.equal(await page.evaluate(()=>JSON.stringify(loadDriver())),regular.profile);assert.equal(await page.evaluate(()=>JSON.stringify(campaignProgress)),regular.progress);
        await page.locator('#homePlay').tap();if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();if(await page.locator('#tutorialSkip').isVisible())await page.locator('#tutorialSkip').tap();
        const tile=await page.evaluate(()=>corrections()[0][0]);await page.locator('[data-i="'+tile+'"]').tap();await page.locator('#gameHome').tap();
        const attempt=await page.evaluate(()=>({mode,moves,tiles:tiles.join(),last:JSON.stringify(playLast())}));assert.ok(attempt.moves>0);
        await page.locator('#homeTourist').tap();await page.locator('#cancel-mode').waitFor();await page.locator('#cancel-mode').tap();assert.equal(await page.evaluate(()=>touristMode()),false);assert.equal(await page.evaluate(()=>tiles.join()),attempt.tiles);
        await page.locator('#homeTourist').tap();await page.locator('#switch-mode').tap();assert.equal(await page.evaluate(()=>touristMode()),true);assert.equal(await page.evaluate(()=>JSON.stringify(loadTouristProfile())),saved);
        await page.locator('#homeCampaigns').tap();assert.equal(await page.locator('[data-region]:disabled').count(),0);await page.locator('#close').tap();
        // Both profiles remain local; malformed cross-mode outfit is never accepted.
        assert.equal(await page.evaluate(()=>normalizeTouristProfile({uniform:'pl-steam'}).uniform),'tourist-casual');assert.notEqual(await page.evaluate(()=>normalizeDriver({uniform:'tourist-city'}).uniform),'tourist-city');
        assert.equal(await page.evaluate(()=>JSON.stringify(campaignProgress.routes)),JSON.stringify(JSON.parse(regular.progress).routes));
        assert.equal(await page.evaluate(()=>JSON.stringify(loadDriver())),regular.profile);
        await page.close();
    }assert.deepEqual(errors,[]);assert.deepEqual(external,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
