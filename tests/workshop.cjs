'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
function context(){
    const saved=new Map();
    const localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
    return vm.runInNewContext(source+'\n({createCampaignProgress,awardCampaign,workshopEarned,workshopBalance,workshopPurchase,workshopOwned,workshopRanks,workshopEquipment,loadCampaignProgress,saveCampaignProgress,selectCampaignCountry,campaignResume,campaignScoreReward,mergeCloudCampaign})',{localStorage});
}
test('gold migrates from real achievements, first clear and incremental best stars only',()=>{
    const api=context(),p=api.createCampaignProgress(null);
    assert.equal(api.workshopBalance(p),0);
    api.awardCampaign(p,'city',0,1,100);assert.equal(api.workshopBalance(p),25);
    for(let i=0;i<50;i++)api.awardCampaign(p,'city',0,1,200+i);
    assert.equal(api.workshopBalance(p),25);
    api.awardCampaign(p,'city',0,3,200);assert.equal(api.workshopBalance(p),35);
    api.awardCampaign(p,'city',0,2,999);assert.equal(api.workshopBalance(p),35);
    const migrated=api.createCampaignProgress({version:1,routes:{city:[{stars:3,points:100}]}});
    assert.equal(api.workshopBalance(migrated),35);
    assert.equal(api.workshopEarned(migrated),35);
});
test('purchases persist atomically, unlock prerequisites, three ranks and automatic equipment, malformed entries rejected',()=>{
    const api=context();let p=api.createCampaignProgress(null);
    api.awardCampaign(p,'city',0,3,100);
    assert.equal(api.workshopPurchase(p,'classic','unknown'),null);
    assert.equal(api.workshopPurchase(p,'dragon','precision'),null);
    assert.equal(api.workshopPurchase(p,'pt47','precision'),null);
    api.awardCampaign(p,'city',1,3,200);
    const bought=api.workshopPurchase(p,'pt47','precision');
    assert.ok(bought);assert.equal(api.workshopBalance(p),70);
    assert.equal(api.workshopBalance(bought),25);
    assert.deepEqual(Array.from(api.workshopEquipment(bought,'pt47')),['precision']);
    assert.equal(api.workshopPurchase(bought,'pt47','precision'),null);
    for(let j=2;j<8;j++)api.awardCampaign(bought,'city',j,3,100);
    for(let j=0;j<8;j++)api.awardCampaign(bought,'mountain',j,3,100);
    p=bought;
    for(const id of ['precision','precision','departure','warning','brake']){
        p=api.workshopPurchase(p,'pt47',id);assert.ok(p);
    }
    assert.equal(api.workshopRanks(p,'pt47').precision,3);
    assert.equal(api.workshopPurchase(p,'pt47','precision'),null);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'pt47')),['precision','brake','warning','departure']);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'ty2')),['precision','brake','warning','departure']);
    assert.equal(api.saveCampaignProgress(p),true);
    const restored=api.loadCampaignProgress();
    assert.equal(api.workshopBalance(restored),api.workshopBalance(p));
    assert.deepEqual(Array.from(api.workshopEquipment(restored,'pt47')),['precision','brake','warning','departure']);
    const malformed=api.createCampaignProgress({...p,upgrades:[{skin:'classic',id:'brake',rank:1,cost:0},...p.upgrades,...p.upgrades,{skin:'classic',id:'departure',rank:3,cost:45},{skin:'eu160',id:'precision',rank:1,cost:20}],equipment:{pt47:['precision','precision','departure','brake','warning']}});
    assert.deepEqual(Array.from(api.workshopEquipment(malformed,'pt47')),['precision','brake','warning','departure']);
    assert.equal(api.workshopBalance(malformed),api.workshopBalance(p));
    api.selectCampaignCountry('gb');
    assert.equal(api.workshopBalance(api.loadCampaignProgress()),0);
    api.selectCampaignCountry('pl');
    assert.equal(api.workshopBalance(api.loadCampaignProgress()),api.workshopBalance(p));
    assert.deepEqual(Array.from(api.workshopEquipment(api.loadCampaignProgress(),'pt47')),['precision','brake','warning','departure']);
});
test('freight bonus is bought for the country and is available on every locomotive, with sequential ranks',()=>{
    const api=context();let p=api.createCampaignProgress(null);
    for(let i=0;i<41;i++){const {id,stage}=api.campaignResume(p);api.awardCampaign(p,id,stage,3,200);}
    p=api.workshopPurchase(p,'pt47','freight');assert.ok(p);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'pt47')),['freight']);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'et22')),['freight']);
    for(let i=2;i<=3;i++){
        p=api.workshopPurchase(p,'et22','freight');assert.ok(p);
        assert.equal(api.workshopRanks(p,'et22').freight,i);
    }
    assert.equal(api.workshopPurchase(p,'et22','freight'),null);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'et22')),['freight']);
    const forged=api.createCampaignProgress({...p,upgrades:[...p.upgrades,{skin:'pt47',id:'freight',rank:1,cost:25}]});
    assert.equal(api.workshopRanks(forged,'pt47').freight,3);
    assert.equal(api.workshopBalance(forged),api.workshopBalance(p));
});

test('legacy workshop purchases preserve paid balance; new higher prices only apply to new tiers',()=>{
    const api=context();
    const raw={version:1,routes:{city:Array.from({length:8},()=>({stars:3,points:100}))},skin:'pt47',
        upgrades:[{skin:'pt47',id:'precision',rank:1,cost:20},{skin:'pt47',id:'precision',rank:2,cost:35}],
        equipment:{pt47:['precision']}};
    let p=api.createCampaignProgress(raw);
    assert.equal(api.workshopBalance(p),225);
    assert.equal(api.workshopRanks(p,'pt47').precision,2);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'pt47')),['precision']);
    p=api.workshopPurchase(p,'pt47','precision');
    assert.equal(api.workshopBalance(p),75);
    assert.equal(api.workshopRanks(p,'pt47').precision,3);
    assert.equal(p.upgrades[2].priceVersion,2);
    assert.deepEqual(Array.from(p.upgrades,entry=>entry.cost),[20,35,150]);
    const roundtrip=api.createCampaignProgress(JSON.parse(JSON.stringify(p)));
    assert.equal(api.workshopBalance(roundtrip),75);
    assert.deepEqual(Array.from(api.workshopEquipment(roundtrip,'pt47')),['precision']);
    const forged=api.createCampaignProgress({...p,upgrades:[...p.upgrades,
        {skin:'pt47',id:'brake',rank:1,cost:30,priceVersion:2},
        {skin:'pt47',id:'warning',rank:1,cost:40,priceVersion:3}]});
    assert.equal(api.workshopBalance(forged),75);
    assert.equal(api.workshopRanks(forged,'pt47').brake,undefined);
    assert.equal(api.workshopRanks(forged,'pt47').warning,undefined);
});

test('legacy duplicate engine purchases preserve spend and become one reusable maximum rank',()=>{
    const api=context();
    const raw={version:1,routes:{city:Array.from({length:8},()=>({stars:3,points:100})),mountain:Array.from({length:8},()=>({stars:3,points:100}))},skin:'classic',
      upgrades:[{skin:'classic',id:'precision',rank:1,cost:20},{skin:'pt47',id:'precision',rank:1,cost:20},{skin:'pt47',id:'precision',rank:2,cost:35}],
      equipment:{classic:['precision']}};
    const old=api.createCampaignProgress(raw,1),p=api.createCampaignProgress(old);
    assert.equal(p.skin,'pt47');assert.equal(p.workshopVersion,3);
    assert.equal(api.workshopBalance(p),api.workshopBalance(old));
    assert.deepEqual(Array.from(p.upgrades,e=>e.cost),[20,20,35]);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'pt47')),['precision']);
    assert.equal(api.workshopRanks(p,'ty2').precision,2);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'ty2')),['precision']);
    let next=api.workshopPurchase(p,'ty2','precision');assert.ok(next);
    assert.equal(next.upgrades[3].skin,'shared');
    assert.equal(api.workshopRanks(next,'pt47').precision,3);
    assert.equal(api.workshopPurchase(next,'pt47','precision'),null);
    const copy=api.createCampaignProgress({...next,upgrades:[...next.upgrades,next.upgrades[3]]});
    assert.equal(api.workshopBalance(copy),api.workshopBalance(next));
});


test('score-based route currency is capped, better replay earns only a difference, stars remain separate and old purchases survive',()=>{
    const api=context(),p=api.createCampaignProgress(null);
    const low=api.awardCampaign(p,'city',0,1,200,200);
    assert.equal(low.routeGain,15);assert.equal(low.starGain,5);assert.equal(api.workshopBalance(p),20);
    const high=api.awardCampaign(p,'city',0,3,2000,2000);
    assert.equal(high.routeGain,10);assert.equal(high.starGain,10);assert.equal(api.workshopBalance(p),40);
    for(let i=0;i<50;i++){
        const same=api.awardCampaign(p,'city',0,3,5000+i,2000);
        assert.equal(same.routeGain,0);assert.equal(same.starGain,0);
    }
    assert.equal(api.workshopBalance(p),40);
    api.awardCampaign(p,'city',1,3,500,500);
    const balance=api.workshopBalance(p);
    const purchased=api.workshopPurchase(p,'pt47','precision');
    assert.ok(purchased);assert.equal(api.workshopBalance(purchased),balance-45);
    const restored=api.createCampaignProgress(JSON.parse(JSON.stringify(purchased)));
    assert.equal(api.workshopBalance(restored),balance-45);
    const legacy=api.createCampaignProgress({...purchased,workshopVersion:2,routes:{city:[{stars:3,points:10000},{stars:3,points:20000}]}});
    assert.equal(api.workshopBalance(legacy),25);
    assert.equal(api.workshopRanks(legacy,'pt47').precision,1);
    const replay=api.awardCampaign(legacy,'city',0,1,100,100);
    assert.equal(replay.routeGain,0);assert.equal(api.workshopBalance(legacy),25);
    const upgraded=api.awardCampaign(legacy,'city',0,3,2000,2000);
    assert.equal(upgraded.routeGain,5);assert.equal(api.workshopBalance(legacy),30);
    assert.equal(api.workshopBalance(api.createCampaignProgress(JSON.parse(JSON.stringify(legacy)))),30);
    const best=api.mergeCloudCampaign('pl',p,restored);
    assert.equal(api.workshopBalance(best),balance-45);
    api.selectCampaignCountry('gb');assert.equal(api.workshopEarned(api.createCampaignProgress(null)),0);
});

test('same board reward recognizes efficient base score, not workshop-enhanced points, and scales with tier',()=>{
    const api=context();
    assert.ok(api.campaignScoreReward(0,700)>api.campaignScoreReward(0,400));
    assert.ok(api.campaignScoreReward(19,700)<api.campaignScoreReward(0,700));
    for(let tier=0;tier<20;tier++){
        assert.equal(api.campaignScoreReward(tier,0),15);
        assert.equal(api.campaignScoreReward(tier,10000000),25);
    }
    const a=api.createCampaignProgress(null),b=api.createCampaignProgress(null);
    api.awardCampaign(a,'city',0,2,750,500);api.awardCampaign(b,'city',0,2,500,500);
    assert.equal(api.workshopEarned(a),api.workshopEarned(b));
});

test('all nine purchases activate without changing workshop v3 metadata, balance or merged ranks',()=>{
    const api=context();let p=api.createCampaignProgress(null);
    for(let i=0;i<41;i++){const {id,stage}=api.campaignResume(p);api.awardCampaign(p,id,stage,3,200);}
    const all=['precision','switchman','brake','warning','departure','undo','shield','freight','perfect'];
    for(const id of all){p=api.workshopPurchase(p,'pt47',id);assert.ok(p);}
    // The historical three-slot field is inert but remains wire-compatible.
    assert.equal(p.equipment.pt47.length,3);
    const prior=api.createCampaignProgress({...p,equipment:{pt47:[],ty2:['brake']}});
    assert.equal(api.workshopBalance(prior),api.workshopBalance(p));
    assert.deepEqual(Array.from(api.workshopEquipment(prior,'pt47')),all);
    assert.deepEqual(Array.from(api.workshopEquipment(prior,'ty2')),all);
    assert.deepEqual(Array.from(api.workshopEquipment(prior,'eu160')),[]);
    const later=api.workshopPurchase(prior,'ty2','precision');
    const merged=api.mergeCloudCampaign('pl',p,later);
    assert.equal(api.workshopBalance(merged),api.workshopBalance(later));
    assert.equal(api.workshopRanks(merged,'pt47').precision,2);
    assert.deepEqual(Array.from(api.workshopEquipment(merged,'ty2')),all);
    assert.equal(merged.workshopVersion,3);
    assert.equal(merged.upgrades.length,10);
    const {canonical,backupFormat}=require('../online-server/cloud-campaign.cjs');assert.equal(backupFormat(merged),4);assert.equal(canonical('pl',JSON.parse(JSON.stringify(merged))).workshopVersion,3);
    const legacy={...JSON.parse(JSON.stringify(merged))};delete legacy.geometryVersion;delete legacy.legacyGeometryCounts;assert.equal(backupFormat(legacy),3);assert.equal(canonical('pl',legacy,3).workshopVersion,3);
});
