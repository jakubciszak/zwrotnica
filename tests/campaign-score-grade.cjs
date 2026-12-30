'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const api=vm.runInNewContext(source+'\n({campaignScoreReference,campaignScoreGrade,routeScore,timetable,generateLevel,campaignLoopBoard,campaignOperation,seededRandom,all:()=>countryList.flatMap(country=>{selectCampaignCountry(country.id);return Array.from({length:16},(_,i)=>{const save=createCampaignProgress({version:1,layoutSeed:i+1});return campaignList.flatMap(c=>c.tiers.map((tier,stage)=>({board:campaignLoopBoard(campaignBoard(c.id,stage,save).board),tier,region:c.id,stage}))) }).flat()})})');
test('campaign grades follow the exact integer thresholds and do not require the old move or hint cap',()=>{
    for(const [score,grade] of [[0,1],[749,1],[750,2],[899,2],[900,3],[1000,3],[1100,3]])assert.equal(api.campaignScoreGrade(score,1000),grade);
    assert.equal(api.campaignScoreGrade(899,999),2);
    assert.equal(api.campaignScoreGrade(900,999),3);
});
test('ideal authored reference uses min rotations and unique rail visits, operation, gate and original difficulty budgets for 3200 boards',()=>{
    const all=api.all();assert.equal(all.length,3200);
    for(const {board,tier,region,stage} of all){
        const mountain=['mountain','dolny-slask','bieszczady','gb-peak','gb-lake-district'].includes(region),operation=api.campaignOperation(board,region,stage);
        const hard=api.campaignScoreReference(board,api.timetable(tier,'hard').limit,{mountain,operation});
        const easy=api.campaignScoreReference(board,api.timetable(tier,'easy').limit,{mountain,operation});
        assert.ok(hard&&easy,region+' '+stage);
        assert.equal(easy.total-hard.total,4*(api.timetable(tier,'easy').limit-api.timetable(tier,'hard').limit));
        assert.equal(hard.fields,easy.fields);assert.equal(hard.moves,easy.moves);
        assert.equal(hard.bridge,!!board.gate);
        if(operation)assert.equal(hard.operation,operation.kind==='cargo'?150:operation.kind==='station'?100:120);
        if(mountain&&board.bonus!==null)assert.equal(hard.station,true);
        const raw=api.routeScore({fields:hard.fields,station:hard.station,bridge:hard.bridge,moves:hard.moves,target:hard.target,remaining:api.timetable(tier,'hard').limit,won:true});
        assert.equal(raw.total+hard.operation,hard.total);
    }
});
test('known optional loop benchmark counts distinct visits, clear switch/track costs and highest authored route',()=>{
    const board=api.campaignLoopBoard(api.generateLevel(9,api.seededRandom(23)));
    const ref=api.campaignScoreReference(board,30,{});
    const direct=api.campaignScoreReference({...board,services:board.services.map(s=>({...s,alternative:undefined,loopAlternative:undefined}))},30,{});
    assert.ok(ref.total>=direct.total);
    assert.equal(ref.station,true);
    assert.ok(ref.fields>=direct.fields);
    const loop=board.services[board.detour.train].loopAlternative;
    assert.ok(loop.path.length>new Set(loop.path).size);
    assert.equal(ref.fields,board.services.reduce((n,s)=>n+new Set((s.loopAlternative||s).path).size,0));
    const required=api.campaignScoreReference(board,30,{mountain:true,operation:{train:board.detour.train,tile:board.detour.marker,kind:'cargo'}});
    assert.equal(required.total,ref.total+150);
});
