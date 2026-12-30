'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
test('British campaign station cards use unique art, real route IDs, local facts, and normal mobile entry in Polish and English',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    let browser;try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [locale,lang] of [['pl-PL',0],['en-GB',1]]){
            const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
            const errors=[];page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
            if(locale==='pl-PL'){await page.locator('#homeCountry').tap();await page.locator('[data-country=gb]').tap();}
            assert.equal(await page.evaluate(()=>gameCountry),'gb');
            const result=await page.evaluate(()=>{
                const target=Object.keys(gbStationFacts),seen=new Set();let cardCount=0;
                for(const region of campaignList){for(let stage=0;stage<region.tiers.length;stage++){
                    const meta=campaignRouteInfo('gb',region.id,stage),stations=[meta.origin,...meta.destinations].map(x=>x.id);
                    for(const card of meta.stationCards||[]){
                        if(!stations.includes(card.id)||!drawStationPortrait(card.id)||!card.fact.every(Boolean)||!meta.sources.some(x=>x[1]===card.source[1]))throw Error('Broken station card '+card.id);
                        if(!seen.has(card.id)&&!meta.card)throw Error('First encounter missed '+card.id);
                        seen.add(card.id);cardCount++;
                    }
                }}
                // The independently developed UK regions supply all 15 IDs.
                if(campaignList.some(c=>c.id==='gb-yorkshire')&&target.some(id=>!seen.has(id)))throw Error('Unreachable illustrated station: '+target.filter(x=>!seen.has(x)).join(','));
                return {target:target.length,seen:seen.size,cardCount,first:campaignRouteInfo('gb','city',0)};
            });
            assert.equal(result.target,15);assert.ok(result.seen>=5&&result.cardCount>5);assert.ok(result.first.stationCards.some(c=>c.id==='gb-london-st-pancras'));
            await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();await page.locator('[data-stage="0"]').tap();await page.locator('#route-play').waitFor();
            assert.equal(await page.locator('#routePortrait').isVisible(),true);assert.ok((await page.locator('.route-station-fact').allTextContents()).includes(result.first.stationCards[0].fact[lang]));
            assert.equal(await page.evaluate(()=>$('#routePortrait').toDataURL()===drawStationPortrait(campaignRouteInfo('gb','city',0).stationCards[0].id).toDataURL()),true);
            if(process.env.UK_STATION_SHOTS)await page.screenshot({path:process.env.UK_STATION_SHOTS+'-'+locale+'.png'});
            await page.locator('#route-play').tap();if(await page.locator('#mechanicSkip').count())await page.locator('#mechanicSkip').tap();
            await page.locator('#namedRoute').tap();assert.equal(await page.locator('.route-station-fact').count(),result.first.stationCards.length);await page.locator('#route-back').tap();
            assert.deepEqual(errors,[]);await page.close();
        }
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
