'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');

test('All 200 campaign routes have distinct named real connections, exact train destinations and cited corridors',async()=>{
    const source=(await Promise.all(['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFile(path.join(root,x),'utf8')))).join('\n');
    const results=vm.runInNewContext(source+`\n(()=>{
        const totals={},allIds=new Set(),stations=new Set();let cards=0;
        for(const country of countryList){
            selectCampaignCountry(country.id);const ids=new Set(),names=new Set();let count=0;
            for(const campaign of campaignList){
                const corridor=realRailwayCorridors[country.id][campaign.id];if(!corridor||corridor.routes.length!==8||corridor.line.length!==2||corridor.fact.length!==2)throw Error('Missing corridor: '+campaign.id);
                for(let stage=0;stage<8;stage++){
                    const meta=campaignRouteInfo(country.id,campaign.id,stage),route=campaignBoard(campaign.id,stage),key=country.id+':'+campaign.id+':'+stage;
                    if(!meta||allIds.has(key)||names.has(meta.name))throw Error('Duplicate or absent route '+key);allIds.add(key);names.add(meta.name);count++;
                    const expected=levels[campaign.tiers[stage]].trains;
                    if(meta.destinations.length!==expected||route.board.services.length!==expected)throw Error('Train count '+key);
                    if(new Set([meta.origin.id,...meta.destinations.map(x=>x.id)]).size!==expected+1)throw Error('Station duplication '+key);
                    for(const station of [meta.origin,...meta.destinations]){
                        if(!station.id.startsWith(country.id+'-')||!station.name||!corridor.stations.some(raw=>railwayStation(country.id,raw).name===station.name))throw Error('Unknown station '+key);stations.add(station.id);
                    }
                    if(!meta.name.startsWith(meta.origin.name+' → ')||!meta.sources.length||meta.sources.some(([name,url])=>!name||!url.startsWith('https://')))throw Error('Name or provenance missing '+key);
                    if(meta.card)cards++;
                    if(meta!==campaignRouteInfo(country.id,campaign.id,stage))throw Error('No stable cached identity');
                }
            }
            totals[country.id]=count;
        }
        const steam=campaignRouteInfo('pl','wielkopolska',0),leszno=campaignRouteInfo('pl','wielkopolska',5),gniezno=campaignRouteInfo('pl','wielkopolska',4);
        if(steam.name!=='Poznań Główny → Wolsztyn'||!steam.card||!steam.fact[0].includes('16,2')||!steam.fact[1].includes('16.2')||!steam.line[0].includes('357')||!steam.sources.some(([name,url])=>url.includes('parowozowniawolsztyn.pl')))throw Error('Missing Wolsztyn depot heritage');
        if(leszno.name!=='Wolsztyn → Leszno'||!leszno.card||leszno.illustration?.id!=='pl-leszno-historic'||!leszno.fact[0].includes('1856')||!leszno.fact[1].includes('1969–1971')||leszno.destinations[1].name!=='Włoszakowice'||!leszno.line[0].includes('359')||!leszno.sources.some(([name,url])=>name.includes('Leszno–Zbąszynek')))throw Error('Missing Wolsztyn–Leszno corridor');
        if(!gniezno.line[0].includes('353')||gniezno.sources.some(([name,url])=>url.includes('parowozowniawolsztyn.pl'))||!campaignRailwaySummary('pl','wielkopolska').includes('Wolsztyn'))throw Error('Route provenance or region summary mixed');
        if(campaignRouteInfo('invalid','city',0)!==null||campaignRouteInfo('pl','city','0')!==null||campaignRouteInfo('pl','city',8)!==null||campaignRouteInfo('pl','__proto__',0)!==null)throw Error('Invalid identifiers not rejected');
        return {totals,stations:stations.size,cards};
    })()`);
    assert.deepEqual(JSON.parse(JSON.stringify(results.totals)),{pl:88,gb:88,us:24});assert.ok(results.cards>=26);assert.ok(results.stations>90,JSON.stringify(results));
});

test('Mobile real route map, origin/destinations, one-time fact card, station art and replay identities in PL/EN',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[],external=[];
    try{for(const [locale,country,stage] of [['pl-PL','pl',6],['en-GB','gb',6],['en-US','us',7]]){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.5});page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>{if(r.request().url().startsWith(url))return r.continue();external.push(r.request().url());return r.abort()});await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>gameCountry),country);
        await page.locator('#homeCampaigns').tap();assert.ok((await page.locator('.region-list').innerText()).includes(await page.evaluate(()=>campaignRailwaySummary(gameCountry,'city'))));
        await page.locator('[data-campaign=city]').tap();assert.equal(await page.locator('.route-card-name').count(),8);assert.equal(await page.locator('[data-stage]:enabled').count(),1);
        const first=await page.evaluate(()=>campaignRouteInfo(gameCountry,'city',0));assert.equal(await page.locator('[data-stage="0"] .route-card-name').innerText(),first.name);
        if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-picker-'+locale+'.png'});
        await page.locator('[data-stage="0"]').tap();if(await page.locator('#route-play').count())await page.locator('#route-play').tap();await page.locator('#namedRoute').waitFor();assert.equal((await page.locator('#namedRoute span').innerText()),first.name);
        const grid=await page.evaluate(()=>l.grid);
        await page.locator('#namedRoute').tap();assert.equal(await page.locator('#modalName').innerText(),first.name);assert.equal(await page.locator('.route-origin strong').innerText(),first.origin.name);assert.equal(await page.locator('.route-destination strong').innerText(),first.destinations[0].name);
        assert.match(await page.locator('.route-disclaimer').innerText(),locale==='pl-PL'?/fikcyjne.*nie jest rozkład/i:/fictional.*not a timetable/i);
        assert.equal(await page.locator('.route-sources a').count(),0,'unknown age must not expose external links');
        await page.locator('.route-sources summary').tap();assert.ok((await page.locator('.route-sources').innerText()).includes(new URL(first.sources[0][1]).hostname));
        if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-fact-'+locale+'.png'});
        await page.locator('#route-back').tap();assert.equal(await page.evaluate(()=>l.grid),grid);
        if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-board-'+locale+'.png'});
        await page.evaluate(stage=>{for(let i=0;i<stage;i++)awardCampaign(campaignProgress,'city',i,3,200);saveCampaignProgress(campaignProgress);showHome()},stage);
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();const prior=await page.evaluate(()=>JSON.stringify(campaignProgress));
        await page.locator('[data-stage="'+stage+'"]').tap();await page.locator('#route-play').waitFor();
        assert.equal(await page.evaluate(()=>JSON.stringify(campaignProgress)),prior,'fact card must not mutate progress before play');
        const named=await page.evaluate(stage=>campaignRouteInfo(gameCountry,'city',stage),stage);assert.equal(await page.locator('#modalName').innerText(),named.name);
        if(await page.evaluate(()=>typeof drawStationPortrait==='function'))assert.equal(await page.locator('#routePortrait').isVisible(),true);
        if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-iconic-'+locale+'.png'});
        await page.locator('#route-play').tap();if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();assert.equal(await page.evaluate(()=>campaignStage),stage);const board=await page.evaluate(()=>l.grid);
        assert.ok((await page.locator('#namedRoute').getAttribute('aria-label')).includes(named.destinations.at(-1).name));
        await page.locator('#namedRoute').tap();assert.deepEqual(await page.locator('.route-destination strong').allTextContents(),named.destinations.map(x=>x.name));await page.locator('#route-back').tap();
        await page.locator('#levels').tap();await page.locator('[data-campaign=city]').tap();await page.locator('[data-stage="'+stage+'"]').tap();assert.equal(await page.locator('#route-play').count(),0);assert.equal(await page.evaluate(()=>l.grid),board);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();assert.equal(await page.evaluate(()=>l.grid),board);await page.locator('#homePlay').tap();assert.equal(await page.locator('#route-play').count(),0);
        await page.evaluate(()=>startTraining(10));assert.equal(await page.locator('#namedRoute').isHidden(),true);
        if(country==='pl'){
            // Prepare earlier campaign completions to reach Greater Poland, then
            // use the actual map → route picker → fact card → board entry flow.
            await page.evaluate(()=>{for(const region of campaignList.slice(0,campaignList.findIndex(c=>c.id==='wielkopolska')))for(let i=0;i<region.tiers.length;i++)awardCampaign(campaignProgress,region.id,i,3,200);saveCampaignProgress(campaignProgress);showHome()});
            await page.locator('#homeCampaigns').tap();assert.match(await page.locator('[data-region=wielkopolska]').innerText(),/Wolsztyn.*Leszno/);
            await page.locator('[data-region=wielkopolska]').tap();
            assert.equal(await page.locator('[data-stage="0"] .route-card-name').innerText(),'Poznań Główny → Wolsztyn');
            assert.equal(await page.locator('[data-stage="5"] .route-card-name').innerText(),'Wolsztyn → Leszno');
            assert.match(await page.locator('.region-fact').innerText(),/353, 357 i 359/);
            await page.locator('[data-stage="0"]').tap();await page.locator('#postcard-play').tap();await page.locator('#route-play').waitFor();
            assert.match(await page.locator('.route-fact-text').innerText(),/1907.*16,2/);
            assert.match(await page.locator('.route-portrait figcaption').innerText(),/Wolsztyn/);
            assert.equal(await page.evaluate(()=>$('#routePortrait').toDataURL()===drawStationPortrait('pl-wolsztyn').toDataURL()),true);
            if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-wolsztyn-pl.png'});
            await page.locator('#route-play').tap();if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();
            assert.equal(await page.evaluate(()=>campaignStage),0);
            assert.ok(await page.evaluate(()=>{const g=ctx(game),original=g.drawImage,expected=stationSprite('pl-wolsztyn',0);let called=false;g.drawImage=function(source,...args){if(source===expected)called=true;return original.call(this,source,...args);};try{paint();}finally{g.drawImage=original;}return called;}));
            if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-wolsztyn-board.png'});
            await page.goto(url+'/?lang=en');await page.locator('#home:not([hidden])').waitFor();await page.locator('#homePlay').tap();
            if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();
            await page.locator('#namedRoute').tap();assert.match(await page.locator('.route-fact-text').innerText(),/1907.*16.2-metre/);
            if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-wolsztyn-en.png'});
            await page.locator('#route-back').tap();
            // Legacy progress is preserved. Unlock stage 6 without changing
            // route IDs; inspect its separate historical Leszno card.
            await page.evaluate(()=>{for(let i=0;i<5;i++)awardCampaign(campaignProgress,'wielkopolska',i,3,200);saveCampaignProgress(campaignProgress);showHome()});
            await page.locator('#homeCampaigns').tap();await page.locator('[data-region=wielkopolska]').tap();
            await page.locator('[data-stage="5"]').tap();await page.locator('#route-play').waitFor();
            assert.equal(await page.locator('#modalName').innerText(),'Wolsztyn → Leszno');
            assert.match(await page.locator('.route-fact-text').innerText(),/1856.*Gothic Revival castle.*1969–1971.*30 October 1971/);
            assert.match(await page.locator('.route-portrait figcaption').innerText(),/former station.*historical illustration/);
            assert.equal(await page.evaluate(()=>$('#routePortrait').toDataURL()===drawStationPortrait('pl-leszno-historic').toDataURL()),true);
            if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-leszno-en.png'});
            await page.locator('#route-play').tap();if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();
            assert.equal(await page.evaluate(()=>campaignStage),5);
            assert.ok(await page.evaluate(()=>{const g=ctx(game),original=g.drawImage,modern=stationSprite('pl-leszno',0),historic=stationSprite('pl-leszno-historic',0);let found=false,wrong=false;g.drawImage=function(source,...args){if(source===modern)found=true;if(source===historic)wrong=true;return original.call(this,source,...args);};try{paint();}finally{g.drawImage=original;}return found&&!wrong;}));
            if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-leszno-board.png'});
            await page.goto(url+'/?lang=pl');await page.locator('#home:not([hidden])').waitFor();await page.locator('#homePlay').tap();
            if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();
            await page.locator('#namedRoute').tap();assert.match(await page.locator('.route-fact-text').innerText(),/1856.*neogotyku.*1969–1971.*30 października 1971/);
            assert.match(await page.locator('.route-portrait figcaption').innerText(),/dawny dworzec.*ilustracja historyczna/);
            if(process.env.ROUTE_SCREEN)await page.screenshot({path:process.env.ROUTE_SCREEN+'-leszno-pl.png'});
        }
        await page.close();
    }assert.deepEqual(errors,[]);assert.deepEqual(external,[]);}finally{await browser.close();await new Promise(r=>server.close(r))}
});
