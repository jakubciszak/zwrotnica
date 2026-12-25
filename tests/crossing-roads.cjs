'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');

test('Crossing roads connect both edges, preserve train geometry and safely queue two-way traffic across 48 seeded worlds',async()=>{
    const source=(await Promise.all(['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFile(path.join(root,x),'utf8')))).join('\n');
    const results=vm.runInNewContext(source+`\n(()=>{let count=0,underpasses=0,vertical=0,horizontal=0;for(let seed=1;seed<=48;seed++){
        selectCampaignCountry('pl');for(const c of campaignList.filter(c=>['mazury','podlasie','wielkopolska'].includes(c.id)))for(let stage=2;stage<8;stage++){
            const b=campaignLoopBoard(campaignBoard(c.id,stage,{layoutSeed:seed*7919,legacyRouteCounts:{}}).board),before=JSON.stringify(b),op=campaignOperation(b,c.id,stage);
            if(!op)continue;const road=op.road;if(!road)throw Error('missing road');count++;
            if(before!==JSON.stringify(b))throw Error('rail changed');
            if(JSON.stringify(road)!==JSON.stringify(crossingRoad(b,op.tile,op.track)))throw Error('not deterministic');
            const {cells,crossingIndex,underpasses:separated}=road,axis=i=>road.vertical?Math.floor(i/b.w):i%b.w;
            if(road.vertical)vertical++;else horizontal++;
            if(axis(cells[0])!==0||axis(cells.at(-1))!==(road.vertical?b.h:b.w)-1||cells[crossingIndex]!==op.tile||new Set(cells).size!==cells.length)throw Error('disconnected edge');
            for(let i=1;i<cells.length;i++)if(Math.abs(cells[i]%b.w-cells[i-1]%b.w)+Math.abs(Math.floor(cells[i]/b.w)-Math.floor(cells[i-1]/b.w))!==1)throw Error('road jumps');
            const step=road.vertical?b.w:1;
            if(crossingIndex>0&&cells[crossingIndex-1]!==op.tile-step||crossingIndex<cells.length-1&&cells[crossingIndex+1]!==op.tile+step)throw Error('wrong crossing orientation');
            if(road.vertical!==(op.track===5))throw Error('parallel crossing');
            const protectedCells=[b.start*b.w,...b.services.map(s=>s.end*b.w+b.w-1),b.bonus,b.detour?.marker,b.gate?.key,b.gate?.bridge];
            if(cells.some(i=>protectedCells.includes(i)))throw Error('covered landmark');
            if(JSON.stringify(separated)!==JSON.stringify(cells.filter(i=>i!==op.tile&&b.grid[i]!=='.')))throw Error('uncontrolled grade crossing');underpasses+=separated.length;
            const traffic=createStreetTraffic(b,road);if(traffic.stop.some(d=>d<0)||traffic.crossing<=0||traffic.crossing>=traffic.length)throw Error('crossing distance');
            // Every approach can form a deterministic, collision-free queue.
            for(let i=0;i<800;i++)advanceStreetTraffic(traffic,.025,true);
            for(let lane=0;lane<2;lane++){
                const cars=traffic.cars.filter(c=>c.lane===lane).sort((a,b)=>b.at-a.at);
                if(Math.abs(cars[0].at-traffic.stop[lane])>.001||!cars[0].waiting||cars.some((car,i)=>i>0&&cars[i-1].at-car.at<17.999))throw Error('queue crosses gate');
                const pos=streetCarPosition(traffic,cars[0]);if(!pos||!Number.isFinite(pos.x)||!Number.isFinite(pos.y))throw Error('bad position');
            }
            const beforeCars=JSON.stringify(traffic.cars),copy=JSON.parse(JSON.stringify(traffic));advanceStreetTraffic(traffic,0,true);if(beforeCars!==JSON.stringify(traffic.cars))throw Error('paused time changed');
            for(let i=0;i<60;i++){advanceStreetTraffic(traffic,.025,false);advanceStreetTraffic(copy,.025,false);}
            if(JSON.stringify(traffic)!==JSON.stringify(copy)||traffic.cars.filter(x=>x.id===0).some(x=>x.at<=traffic.stop[x.lane]))throw Error('cars failed to resume');
        }}return {count,underpasses,vertical,horizontal}})()`);
    assert.ok(results.count>820,JSON.stringify(results));assert.ok(results.vertical>0&&results.horizontal>0&&results.underpasses>0);
});

test('Mobile Mazury road art and actual gate controls: cars wait, pause, safely resume and rotate with the board',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const locale of ['pl-PL','en-GB']){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.5});await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const initial=await page.evaluate(()=>{
            selectCampaignCountry('pl');campaignProgress=createCampaignProgress(null);campaignProgress.layoutSeed=12345;
            for(const c of campaignList){if(c.id==='mazury'){for(let i=0;i<2;i++)awardCampaign(campaignProgress,c.id,i,3,200);break}for(let i=0;i<8;i++)awardCampaign(campaignProgress,c.id,i,3,200)}
            startCampaign('mazury',2);
            return {tile:operation.tile,road:operation.road,traffic:streetTraffic.cars.length,art:streetArt.width>0};
        });
        assert.ok(initial.art&&initial.traffic===6&&initial.road.cells.length>3);
        assert.match(await page.locator('#operationName').innerText(),locale==='pl-PL'?/Rogatki/:/Crossing gates/);
        // Asphalt is visible beyond the operation tile, including on grass.
        assert.equal(await page.evaluate(()=>{const i=operation.road.cells.find(i=>l.grid[i]==='.');if(i===undefined)return false;const x=(i%l.w+.5)*S+streetMargin,y=(Math.floor(i/l.w)+.5)*S+streetMargin;const rgba=streetArt.getContext('2d').getImageData(x+3,y+3,1,1).data;return rgba[0]===82&&rgba[1]===90&&rgba[2]===101}),true);
        if(process.env.ROAD_SCREEN)await page.screenshot({path:process.env.ROAD_SCREEN+'-open-'+locale+'.png'});
        await page.evaluate(()=>{for(let n=0;n<300&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()});
        await page.locator('#go').tap();
        await page.locator('#fastForward').tap();
        const accelerated=await page.evaluate(()=>{
            const rate=playbackRate,clock=stageT,car=streetTraffic.cars.find(c=>c.at>0&&c.at<streetTraffic.length-30),before=car.at;
            advanceOfflineFrame(.05);return {rate,clock:stageT-clock,travel:car.at-before,expected:(32+car.id*3)*.05*rate};
        });
        assert.equal(accelerated.rate,2);assert.ok(Math.abs(accelerated.clock-.1)<.001);assert.ok(Math.abs(accelerated.travel-accelerated.expected)<.001);
        await page.locator('#operationAction').tap();
        const closed=await page.evaluate(()=>{
            let wait=[false,false],pauseHeld=false;
            for(let n=0;n<12000&&mode==='run';n++){
                for(let j=0;j<300&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();
                advanceOfflineFrame(.025);
                for(const car of streetTraffic.cars)if(car.waiting)wait[car.lane]=true;
                if(wait.every(Boolean)&&operation.phase==='clear')break;
            }
            const before=JSON.stringify(streetTraffic);paused=true;advance(.75);pauseHeld=before===JSON.stringify(streetTraffic);paused=false;syncPlayback();paint();
            return {phase:operation.phase,wait,pauseHeld,cars:streetTraffic.cars.map(c=>({id:c.id,lane:c.lane,at:c.at,waiting:c.waiting}))};
        });
        assert.equal(closed.phase,'clear',JSON.stringify(closed));assert.ok(closed.wait.every(Boolean)&&closed.pauseHeld);
        if(process.env.ROAD_SCREEN)await page.screenshot({path:process.env.ROAD_SCREEN+'-closed-'+locale+'.png'});
        await page.setViewportSize({width:873,height:393});await page.waitForFunction(()=>!portrait);assert.deepEqual(await page.evaluate(()=>operation.road),initial.road);
        if(process.env.ROAD_SCREEN)await page.screenshot({path:process.env.ROAD_SCREEN+'-landscape-'+locale+'.png'});
        await page.setViewportSize({width:393,height:873});await page.waitForFunction(()=>portrait);
        await page.locator('#operationAction').tap();
        const reopened=await page.evaluate(()=>{
            const before=streetTraffic.cars.map(c=>c.at);advance(.12);const resumed=streetTraffic.cars.some((c,i)=>!c.waiting&&c.at>before[i]);
            let n=0;while(mode==='run'&&n++<10000){for(let j=0;j<300&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();advance(.025);}
            return {resumed,phase:operation.phase,mode,issue,bonus:points().operation};
        });
        assert.ok(reopened.resumed);assert.equal(reopened.phase,'done');assert.equal(reopened.mode,'won',JSON.stringify(reopened));
        // Retry preserves road geometry, and other modes have no street state.
        await page.evaluate(()=>{retry()});assert.deepEqual(await page.evaluate(()=>operation.road),initial.road);
        await page.evaluate(()=>startTraining(10));assert.equal(await page.evaluate(()=>streetTraffic===null&&streetArt===null),true);
        await page.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r))}
});
