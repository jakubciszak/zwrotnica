'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),vm=require('node:vm'),http=require('node:http'),{createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const root=path.join(__dirname,'..');
async function source(){return (await Promise.all(['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFile(path.join(root,x),'utf8')))).join('\n')}
const json=value=>JSON.parse(JSON.stringify(value));
function validateRoute(board,route){
    const {w,h,sw,grid,start}=board,{path,turns,end}=route,offsets=[-w,1,w,-1];
    assert.equal(path.length,turns.length);assert.equal(path[0],start*w);assert.equal(path.at(-1),end*w+w-1);
    for(let k=0;k<path.length;k++){
        const i=path[k],piece=Number(turns[k]),from=k?offsets.indexOf(path[k-1]-i):3,out=k+1<path.length?offsets.indexOf(path[k+1]-i):1;
        assert.ok(i>=0&&i<w*h&&from>=0&&out>=0&&from!==out);
        assert.ok(!(out===1&&i%w===w-1&&k!==path.length-1));assert.ok(!(out===3&&i%w===0));
        const a=piece%4,b=(a+(piece>=4?2:1))%4;
        assert.ok((from===a&&out===b)||(from===b&&out===a));
        if(sw?.[i])assert.ok(sw[i].includes(piece));else assert.equal(Number(grid[i])<4,piece<4);
        assert.notEqual(grid[i],'.');
    }
}
function clockwiseCost(board,alternate){
    const rails=[...board.grid].map(Number);let moves=0;
    for(const s of board.services){const r=alternate&&s.alternative?s.alternative:s;for(let k=0;k<r.path.length;k++){
        const i=r.path[k],need=Number(r.turns[k]),from=rails[i],sw=board.sw?.[i];
        if(sw)moves+=Number(from!==need);else moves+=need<4?(need-from+4)%4:Number(from!==need);rails[i]=need;
    }}return moves;
}
test('408 exact legacy board snapshots and migrated frontiers retain v1 geometry, keys, loops, stars and cloud identity',async()=>{
    const code=await source();
    const snapshot=vm.runInNewContext(code+`\nJSON.stringify([1,729,4294967295].flatMap(layoutSeed=>countryList.flatMap(country=>{selectCampaignCountry(country.id);return (country.id==='gb'?campaignList.slice(0,3):campaignList).flatMap(c=>c.tiers.map((_,stage)=>campaignLoopBoard(campaignBoard(c.id,stage,{layoutSeed,legacyRouteCounts:{city:2}}).board))) })))`);
    // Golden digest generated from the unmodified stable 0.8.3 base 8da376f9.
    assert.equal(createHash('sha256').update(snapshot).digest('hex'),'9fb1d4e700298c62d882e71d04406be2355123d1d10948968b1620f2882ab158');
    const result=json(vm.runInNewContext(code+`\n(()=>{let preserved=0,newBoards=0;for(const country of countryList){selectCampaignCountry(country.id);const save=createCampaignProgress(null,3,1);save.layoutSeed=729;for(let i=0;i<8;i++)awardCampaign(save,'city',i,3,100+i);for(let i=0;i<3;i++)awardCampaign(save,'mountain',i,2,200+i);save.last={id:'classic',stage:4};const old=JSON.stringify(save.routes),migrated=createCampaignProgress(save),round=createCampaignProgress(JSON.parse(JSON.stringify(migrated)));
        if(JSON.stringify(migrated)!==JSON.stringify(round)||old!==JSON.stringify(round.routes)||round.legacyGeometryCounts.city!==8||round.legacyGeometryCounts.mountain!==4||round.legacyGeometryCounts.port!==undefined)throw Error('migration');
        for(const c of campaignList)for(let stage=0;stage<8;stage++){const a=campaignLoopBoard(campaignBoard(c.id,stage,save).board),b=campaignLoopBoard(campaignBoard(c.id,stage,migrated).board),r=campaignLoopBoard(campaignBoard(c.id,stage,round).board);if(JSON.stringify(r)!==JSON.stringify(b))throw Error('unstable reload');if(stage<(round.legacyGeometryCounts[c.id]||0)){if(JSON.stringify(a)!==JSON.stringify(b))throw Error('changed existing board');preserved++;}else if(JSON.stringify(a)!==JSON.stringify(b))newBoards++;}
        const conflict={...migrated,legacyGeometryCounts:{...migrated.legacyGeometryCounts,mountain:5}};if(mergeCloudCampaign(country.id,migrated,conflict)!==null)throw Error('wrong geometry merge');
    }return {preserved,newBoards}})()`));
    assert.equal(result.preserved,36);assert.ok(result.newBoards>60,result.newBoards);
});
test('24 fresh worlds: 4800 authored routes keep original difficulty and solvability, varied detours and regional tasks',async()=>{
    const cases=vm.runInNewContext(await source()+`\n(()=>{const found=[];for(let i=1;i<=24;i++)for(const country of countryList){selectCampaignCountry(country.id);const save=createCampaignProgress(null);save.layoutSeed=i*7919;for(const c of campaignList)for(let stage=0;stage<8;stage++){
        const board=campaignBoard(c.id,stage,save).board,old=legacyCampaignBoard(c.id,stage,save).board,expanded=campaignLoopBoard(board),task=campaignOperation(expanded,c.id,stage),oldTask=campaignOperation(campaignLoopBoard(old),c.id,stage),mountain=regionalMountainMission(c.id);const reference=campaignScoreReference(expanded,timetable(c.tiers[stage],'normal').limit,{mountain,operation:task});found.push({board,expanded,old,task,oldTask,reference,mountain,expectedTask:campaignOperationKind(c.id,stage)});
        if(JSON.stringify(board)!==JSON.stringify(campaignBoard(c.id,stage,createCampaignProgress(save)).board))throw Error('unstable board');
    }}return found})()`);
    assert.equal(cases.length,4800);
    const distribution={},taskTypes=new Set();let gates=0,mountains=0,steps=0;
    for(const {board,expanded,old,task,oldTask,reference,mountain,expectedTask} of cases){
        assert.equal(board.m,old.m);assert.equal(board.w,old.w);assert.equal(board.h,old.h);assert.equal(board.services.length,old.services.length);assert.equal(!!board.gate,!!old.gate);assert.equal(!!board.gate?.loop,!!old.gate?.loop);assert.equal(!!board.detour,!!old.detour);assert.equal(board.bonus!==null,old.bonus!==null);
        assert.equal(clockwiseCost(board,false),board.m);if(board.detour)assert.equal(clockwiseCost(board,true),board.m+2);
        for(const service of expanded.services)for(const route of [service,service.alternative,service.loopAlternative].filter(Boolean))validateRoute(expanded,route);
        assert.ok(reference);assert.ok(reference.total>0);if(oldTask)assert.equal(task?.kind,oldTask.kind);assert.equal(task?.kind||null,expectedTask);
        if(board.gate){gates++;assert.ok(board.services[board.gate.from].path.includes(board.gate.key));}
        if(task){taskTypes.add(task.kind);const route=expanded.services[task.train];for(const choice of [route,route.alternative,route.loopAlternative].filter(Boolean))if(!task.branchRequired||choice!==route)assert.ok(choice.path.includes(task.tile));if(task.kind==='crossing'){assert.ok(task.road.cells.length>2);assert.equal(task.road.cells[task.road.crossingIndex],task.tile)}}
        if(!board.detour)continue;const d=board.detour,s=expanded.services[d.train];
        const mode=(expanded.optionalLoop?'loop':'branch')+'-'+(d.shape||'rectangular');distribution[mode]=(distribution[mode]||0)+1;
        assert.equal(s.path.includes(d.marker),false);assert.equal(s.alternative.path.includes(d.marker),true);assert.ok(s.alternative.path.length>s.path.length);
        if(expanded.optionalLoop){assert.equal(expanded.sw[d.left].length,3);assert.equal(expanded.sw[d.right].length,3);assert.ok(s.loopAlternative.path.includes(d.marker));}else{assert.equal(expanded.sw[d.left].length,2);assert.equal(expanded.sw[d.right].length,2);assert.equal(s.loopAlternative,undefined);}
        if(d.shape==='stepped'){
            const first=s.alternative.path.indexOf(d.left),last=s.alternative.path.indexOf(d.right),inner=s.alternative.path.slice(first+1,last),rows=new Set(inner.map(i=>Math.floor(i/board.w)));
            // Horizontal private stretches must be at two distinct depths,
            // not merely the vertical edges of the original rectangle.
            const horizontal=new Set(inner.slice(0,-1).flatMap((i,k)=>inner[k+1]===i+1?[Math.floor(i/board.w)]:[]));assert.ok(rows.size>=2&&horizontal.size>=2);steps++;
        }
        if(mountain){mountains++;assert.ok(reference.target>=board.m+2);}
    }
    const loop=(distribution['loop-rectangular']||0)+(distribution['loop-stepped']||0),total=Object.values(distribution).reduce((a,b)=>a+b,0);
    assert.ok(loop/total>.25&&loop/total<.45,JSON.stringify(distribution));assert.ok(Object.values(distribution).every(n=>n>300),JSON.stringify(distribution));assert.ok(steps>1000&&mountains===1344&&gates>500);assert.deepEqual([...taskTypes].sort(),['cargo','crossing','station']);
    console.log('Geometry distribution',distribution);
});
test('Actual mobile mountain entry: varied branch-only and stepped loops have truthful controls, required stops and stable retry/reload, PL/EN',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});const errors=[],external=[];
    try{for(const locale of ['pl-PL','en-GB'])for(const wantLoop of [false,true]){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>{if(r.request().url().startsWith(url))return r.continue();external.push(r.request().url());return r.abort()});await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        await page.evaluate(wantLoop=>{for(let i=0;i<8;i++)awardCampaign(campaignProgress,'city',i,3,100);for(let seed=1;seed<1000;seed++){campaignProgress.layoutSeed=seed;const b=campaignLoopBoard(campaignBoard('mountain',0,campaignProgress).board);if(!!b.optionalLoop===wantLoop&&b.detour.shape==='stepped')break;}saveCampaignProgress(campaignProgress)},wantLoop);
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=mountain]').tap();await page.locator('[data-stage="0"]').tap();
        await page.locator('#postcard-play').tap();
        if(await page.locator('#route-play').isVisible())await page.locator('#route-play').tap();
        assert.equal(await page.evaluate(()=>!!l.optionalLoop),wantLoop);assert.equal(await page.evaluate(()=>l.detour.shape),'stepped');
        const board=await page.evaluate(()=>l);assert.equal(board.sw[board.detour.left].length,wantLoop?3:2);
        assert.match(await page.locator('#objective').innerText(),locale==='pl-PL'?/Wymagany objazd/:/Required detour/);
        if(process.env.VARIED_SCREEN)await page.screenshot({path:process.env.VARIED_SCREEN+'-'+locale+'-'+(wantLoop?'loop':'branch')+'.png'});
        await page.locator('#mission').tap();const mission=await page.locator('#modal').innerText();assert.equal((locale==='pl-PL'?/Trzy drogi/:/Three routes/).test(mission),wantLoop);await page.locator('#back').tap();
        const result=await page.evaluate(()=>{function align(i,need){for(let j=0;j<4&&tiles[i]!==need;j++)rotate(i);}
            const direct=l.services[0];for(let j=0;j<direct.path.length;j++)align(direct.path[j],Number(direct.turns[j]));depart();for(let i=0;i<8000&&mode==='run';i++)advance(.025);const failed=mode==='lost'&&issue==='mountain-detour';retry();
            for(let i=0;i<8000&&!['won','lost'].includes(mode);i++){for(const [cell,{need}] of corrections())align(cell,need);if(mode==='ready'||mode==='count')depart();advance(.025);}
            return {failed,mode,marker:mountainDetourDone(),stars:rating(),reference:scoreReference.total};});
        assert.deepEqual(result,{failed:true,mode:'won',marker:true,stars:3,reference:result.reference});assert.ok(result.reference>0);
        await page.evaluate(()=>retry());assert.deepEqual(await page.evaluate(()=>l),board);await page.reload();await page.locator('#home:not([hidden])').waitFor();await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=mountain]').tap();await page.locator('[data-stage="0"]').tap();assert.deepEqual(await page.evaluate(()=>l),board);
        await page.close();
    }assert.deepEqual(errors,[]);assert.deepEqual(external,[]);}finally{await browser.close();await new Promise(r=>server.close(r))}
});
