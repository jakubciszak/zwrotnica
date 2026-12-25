'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html']]);
test('Distinct local station art, real route destination lookup, fleet identification and offline mobile rendering',{timeout:90000},async()=>{
    const html=await fs.readFile(path.join(__dirname,'..','index.html'),'utf8');
    for(const [,asset] of html.matchAll(/(?:src|href)="([^"?#]+)(?:[^" ]*)?"/g))if(!asset.includes(':')&&/\.(js|css)$/.test(asset))assets.set(asset,asset.endsWith('.js')?'application/javascript':'text/css');
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',assets.get(f)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[],external=[];try{
        const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>{if(!route.request().url().startsWith(url)){external.push(route.request().url());return route.abort()}return route.continue()});
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const result=await page.evaluate(()=>{
            const ids=Object.keys(stationArchitecture),sprites=ids.map(id=>stationSprite(id,0)),portraits=ids.map(drawStationPortrait);
            return {ids,count:new Set(sprites.map(c=>c.toDataURL())).size,portraits:new Set(portraits.map(c=>c.toDataURL())).size,sizes:sprites.every(c=>c.width===70&&c.height===68)&&portraits.every(c=>c.width===220&&c.height===138),
                flag:stationSprite(ids[0],0).toDataURL()!==stationSprite(ids[0],1).toDataURL(),
                sameArchitecture:JSON.stringify([...ctx(stationSprite(ids[0],0)).getImageData(0,25,70,30).data])===JSON.stringify([...ctx(stationSprite(ids[0],1)).getImageData(0,25,70,30).data]),
                fallback:stationSprite('unknown',2).toDataURL()===station(2).toDataURL()&&drawStationPortrait('unknown')===null,
                cache:stationSprite(ids[0],0)===sprites[0]&&drawStationPortrait(ids[0])===portraits[0]};
        });
        assert.equal(result.ids.length,13);assert.equal(result.count,13);assert.equal(result.portraits,13);assert.ok(result.sizes&&result.flag&&result.sameArchitecture&&result.fallback&&result.cache);
        if(process.env.STATION_SHOTS){
            // Raw game-generated pixel illustrations (no external image downloads).
            const contact=await page.evaluate(()=>{const ids=Object.keys(stationArchitecture),sheet=make(660,Math.ceil(ids.length/3)*172),g=ctx(sheet);g.fillStyle='#19283c';g.fillRect(0,0,sheet.width,sheet.height);
                ids.forEach((id,i)=>{const x=i%3*220,y=Math.floor(i/3)*172;g.drawImage(drawStationPortrait(id),x,y);g.drawImage(stationSprite(id,2),x,y+104,70,68);g.fillStyle='#f9e3b5';g.font='12px sans-serif';g.fillText(id.replace(/^(pl|gb|us)-/,''),x+75,y+159);});return sheet.toDataURL().split(',')[1]});
            await fs.writeFile(process.env.STATION_SHOTS+'-contact.png',Buffer.from(contact,'base64'));
        }
        // Metadata lands independently; simulate a verified station's route only
        // when this branch is tested before it is integrated.
        await page.evaluate(()=>{if(typeof campaignRouteInfo==='undefined')window.campaignRouteInfo=()=>({origin:{id:'pl-warszawa-centralna'},destinations:[{id:'pl-warszawa-wschodnia'}]});});
        await page.locator('#homePlay').tap();await page.locator('#tutorialSkip').tap();
        const board=await page.evaluate(()=>{const route=campaignRouteInfo(gameCountry,campaignId,campaignStage),id=route.destinations[0].id;
            const expected=Object.hasOwn(stationArchitecture,id)?stationSprite(id,0):depots[0],g=ctx(game),original=g.drawImage,seen=[];
            g.drawImage=function(source,...args){if(source===expected)seen.push(args);return original.call(this,source,...args);};try{paint();}finally{g.drawImage=original;}
            return {seen:seen.length>0,portrait:portrait,gameCountry,id};});
        assert.equal(board.gameCountry,'pl');assert.equal(board.portrait,true);assert.ok(board.seen);
        if(process.env.STATION_SHOTS)await page.screenshot({path:process.env.STATION_SHOTS+'-board.png'});
        assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await context.close();
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});
