'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const api=vm.runInNewContext(source+'\n({createCampaignProgress,awardCampaign,masteryRecord,createMasteryState,masteryMedals,masteryPoints,masteryWeek,masteryWeeklySpecs,masteryValue,masterySpecs,masteryKey,readMastery,saveMastery,workshopBalance,selectCampaignCountry,masteryBoardEligible,campaignBoard,campaignLoopBoard})',{localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}});
var storage=new Map();
const mon=Date.UTC(2026,11,28),next=mon+7*86400000;
const spec=id=>api.masterySpecs.find(s=>s.id===id);
function saved(n=8){const p=api.createCampaignProgress(null);for(let i=0;i<n;i++)api.awardCampaign(p,'city',i,3,200);return p;}
test('mastery tiers count distinct actual routes, retain best early seconds, never combine separate attempts for combos, no extra workshop funds',()=>{
    const p=saved(),balance=api.workshopBalance(p);let state=api.createMasteryState(null,p,mon);
    const initial=api.masteryPoints(p,state);assert.equal(initial,100,'historical completed star region counts');
    for(let i=0;i<20;i++)state=api.masteryRecord(p,state,'city',0,{fast:true,early:8},mon);
    assert.equal(api.masteryValue(p,state,spec('fast')),1);assert.equal(api.masteryValue(p,state,spec('early'),1),0);
    state=api.masteryRecord(p,state,'city',0,{early:15,perfect:true},mon);
    assert.equal(api.masteryValue(p,state,spec('early'),2),1);assert.equal(api.masteryValue(p,state,spec('combo')),0);
    for(const i of [1,2])state=api.masteryRecord(p,state,'city',i,{fast:true,early:6},mon);
    assert.equal(api.masteryValue(p,state,spec('fast')),3);assert.equal(api.masteryValue(p,state,spec('early')),3);
    const medals=api.masteryMedals(p,state).map(m=>m.id+':'+m.tier);assert.ok(medals.includes('fast:0'));assert.ok(medals.includes('early:0'));assert.ok(!medals.includes('fast:1'));
    const noDuplicate=api.masteryPoints(p,state);state=api.masteryRecord(p,state,'city',2,{fast:true,early:6},mon);assert.equal(api.masteryPoints(p,state),noDuplicate);
    state=api.masteryRecord(p,state,'mountain',2,{fast:true,early:199},mon);assert.equal(api.masteryValue(p,state,spec('fast')),3);assert.equal(api.workshopBalance(p),balance);
});
test('weekly contract claims are once per week, continue accruing points over weeks, ignore backwards clocks',()=>{
    const p=saved(),week=api.masteryWeek(mon),contracts=api.masteryWeeklySpecs(week);let state=api.createMasteryState(null,p,mon);
    const all={fast:true,manual:true,perfect:true,early:15};
    for(const i of [0,1])state=api.masteryRecord(p,state,'city',i,all,mon);
    assert.equal(state.weeklyClaims.length,2);assert.ok(contracts.every(s=>state.weeklyClaims.includes(week+':'+s.id)));
    const points=api.masteryPoints(p,state);for(let i=0;i<10;i++)state=api.masteryRecord(p,state,'city',0,all,mon);assert.equal(api.masteryPoints(p,state),points);
    state=api.createMasteryState(state,p,next);assert.equal(Object.keys(state.weekly).length,0);assert.equal(state.weeklyClaims.length,2);
    for(const i of [0,1])state=api.masteryRecord(p,state,'city',i,all,next);
    assert.equal(state.weeklyClaims.length,4);assert.equal(api.masteryPoints(p,state),points+150);
    state=api.masteryRecord(p,state,'city',2,all,mon);assert.equal(state.week,week+1);assert.equal(state.weeklyClaims.length,4);assert.equal(Object.keys(state.weekly).length,2);
});
test('express requires every route in one region at Hard; save keys are private per country and world, invalid facts ignored',()=>{
    const p=saved(),future=mon;let state=api.createMasteryState(null,p,future);
    for(let i=0;i<7;i++)state=api.masteryRecord(p,state,'city',i,{hard:true},future);
    assert.equal(api.masteryValue(p,state,spec('hard')),0);
    state=api.masteryRecord(p,state,'city',7,{hard:true},future);
    assert.equal(api.masteryValue(p,state,spec('hard')),1);
    assert.equal(api.saveMastery(p,state),true);assert.equal(api.masteryValue(p,api.readMastery(p,future),spec('hard')),1);
    assert.notEqual(api.masteryKey(p,'pl'),api.masteryKey(p,'gb'));assert.notEqual(api.masteryKey(p,'pl'),api.masteryKey({...p,layoutSeed:41},'pl'));
    const bad=api.createMasteryState({routes:{'city:0':{fast:1,early:9000,unknown:true},'city:90':{fast:true}},weeklyClaims:['100000:early','-2:fast','3:invalid']},p,mon);
    assert.equal(Object.keys(bad.routes).length,0);assert.equal(bad.weeklyClaims.length,0);
});
test('full speed excludes enforced slowdown; operation and multi-train challenges require real board mechanics',()=>{
    const p=saved();const first=api.campaignLoopBoard(api.campaignBoard('city',0,p).board);assert.equal(api.masteryBoardEligible(first,'city',0,'fast'),true);assert.equal(api.masteryBoardEligible(first,'city',0,'cargo'),false);assert.equal(api.masteryBoardEligible(first,'city',0,'dispatch'),false);
    assert.equal(api.masteryBoardEligible({...first,signals:[{}]},'city',0,'fast'),false);
    const operation=api.campaignLoopBoard(api.campaignBoard('port',4,p).board);assert.equal(api.masteryBoardEligible(operation,'port',4,'cargo'),true);assert.equal(api.masteryBoardEligible(operation,'port',4,'fast'),false);
});
