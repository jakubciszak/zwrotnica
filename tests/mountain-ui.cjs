'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],...['style.css','online.css','campaign-map.css','international-map.css'].map(x=>[x,'text/css']),...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');

test('Mountain mission: a valid shortcut fails; alternative wins and earns the required bonus station',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{
        const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(file)){res.writeHead(404);res.end();return}
        try{res.setHeader('content-type',assets.get(file)+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',file)))}catch{res.writeHead(404);res.end()}
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{
        const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        await page.evaluate(()=>{
            for(let st=0;st<8;st++)awardCampaign(campaignProgress,'city',st,1,100);
            saveCampaignProgress(campaignProgress);
            startCampaign('mountain',0);
        });
        assert.match(await page.locator('#objective').innerText(),/Wymagany objazd/);
        const marker=await page.evaluate(()=>l.detour.marker);
        assert.match(await page.locator('[data-i="'+marker+'"]').getAttribute('aria-label'),/Wymagany przystanek pociągu A/);
        assert.equal(await page.evaluate(()=>plan().has(l.detour.marker)),true);
        await page.locator('#mission').tap();
        assert.match(await page.locator('#modal').innerText(),/skrót kończy próbę niepowodzeniem/);
        await page.locator('#back').tap();
        // Legal direct-route rotations, then actual train movement.
        const failed=await page.evaluate(()=>{
            const service=l.services[0];
            for(let j=0;j<service.path.length;j++){
                const i=service.path[j],goal=Number(service.turns[j]);
                for(let rotateCount=0;tiles[i]!==goal&&rotateCount<4;rotateCount++)rotate(i);
            }
            depart();for(let i=0;i<8000&&mode==='run';i++)advance(.025);advance(1.05);
            return {mode,issue,chosenShortcut:fleet[0].chosen===fleet[0].route,completed:campaignRoutes(campaignProgress,'mountain').length}
        });
        assert.deepEqual(failed,{mode:'lost',issue:'mountain-detour',chosenShortcut:true,completed:0});
        assert.match(await page.locator('#modalName').innerText(),/Pominięto obowiązkowy objazd/);
        // Retry same generated board; use the game's real correction plan.
        await page.locator('#again').tap();
        const results=await page.evaluate(()=>{
            function solve(){
                for(let i=0;mode!=='won'&&mode!=='lost'&&i<8000;i++){
                    for(const [cell,{need}] of corrections())for(let j=0;tiles[cell]!==need&&j<4;j++)rotate(cell);
                    if(mode==='count'||mode==='ready')depart();
                    if(operation&&['waiting','ready'].includes(operation.phase)&&(operation.kind!=='station'||operation.phase==='ready'||elapsed+1e-8>=operation.openFrom))document.querySelector('#operationAction').click();
                    advance(.025);
                }
                return {mode,issue,marker:mountainDetourDone(),stationVisited,stationPoints:points().station,completed:campaignRoutes(campaignProgress,'mountain').length};
            }
            const result0=solve();
            startCampaign('mountain',1);const result1=solve();
            startCampaign('mountain',2);const result2=solve();
            // The final mountain route adds a bridge. It still uses the
            // designated train's required detour without altering the key.
            for(let i=3;i<7;i++)awardCampaign(campaignProgress,'mountain',i,1,200);
            startCampaign('mountain',7);const result7=solve();
            startTraining(4);tiles[l.detour.left]=5;const practiceOptional=!mountainMission()&&!plan().has(l.detour.marker);
            return {result0,result1,result2,result7,practiceOptional};
        });
        for(const [stage,result] of Object.entries(results).filter(([id])=>id.startsWith('result'))){
            assert.equal(result.mode,'won',stage+': '+JSON.stringify(result));assert.equal(result.marker,true,stage);
        }
        assert.equal(results.result0.stationPoints,0);
        assert.equal(results.result2.stationVisited,true);assert.equal(results.result2.stationPoints,150);
        assert.equal(results.result7.completed,8);
        assert.equal(results.practiceOptional,true);
        assert.deepEqual(errors,[]);
        await context.close();
    }finally{await browser.close();await new Promise(r=>server.close(r))}
});
