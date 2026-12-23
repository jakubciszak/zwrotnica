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
    return vm.runInNewContext(source+'\n({createCampaignProgress,awardCampaign,workshopEarned,workshopBalance,workshopPurchase,workshopOwned,workshopRanks,workshopEquip,workshopEquipment,loadCampaignProgress,saveCampaignProgress,selectCampaignCountry})',{localStorage});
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
test('purchases persist atomically, unlock prerequisites, three ranks and equipment slots, malformed entries rejected',()=>{
    const api=context();let p=api.createCampaignProgress(null);
    api.awardCampaign(p,'city',0,3,100);
    assert.equal(api.workshopPurchase(p,'classic','unknown'),null);
    assert.equal(api.workshopPurchase(p,'dragon','precision'),null);
    const bought=api.workshopPurchase(p,'pt47','precision');
    assert.ok(bought);assert.equal(api.workshopBalance(p),35);
    assert.equal(api.workshopBalance(bought),15);
    assert.deepEqual(Array.from(api.workshopEquipment(bought,'pt47')),['precision']);
    assert.equal(api.workshopPurchase(bought,'pt47','precision'),null);
    for(let j=1;j<8;j++)api.awardCampaign(bought,'city',j,3,100);
    p=bought;
    for(const id of ['precision','precision','departure','warning','brake']){
        p=api.workshopPurchase(p,'pt47',id);assert.ok(p);
    }
    assert.equal(api.workshopRanks(p,'pt47').precision,3);
    assert.equal(api.workshopPurchase(p,'pt47','precision'),null);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'pt47')),['precision','departure','warning']);
    assert.equal(api.workshopEquip(p,'pt47','brake'),null);
    p=api.workshopEquip(p,'pt47','warning');p=api.workshopEquip(p,'pt47','brake');
    assert.deepEqual(Array.from(api.workshopEquipment(p,'pt47')),['precision','departure','brake']);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'classic')),[]);
    assert.equal(api.saveCampaignProgress(p),true);
    const restored=api.loadCampaignProgress();
    assert.equal(api.workshopBalance(restored),api.workshopBalance(p));
    assert.deepEqual(Array.from(api.workshopEquipment(restored,'pt47')),['precision','departure','brake']);
    const malformed=api.createCampaignProgress({...p,upgrades:[{skin:'classic',id:'brake',rank:1,cost:0},...p.upgrades,...p.upgrades,{skin:'classic',id:'departure',rank:3,cost:45},{skin:'dragon',id:'precision',rank:1,cost:20}],equipment:{pt47:['precision','precision','departure','brake','warning']}});
    assert.deepEqual(Array.from(api.workshopEquipment(malformed,'pt47')),['precision','departure','brake']);
    assert.equal(api.workshopBalance(malformed),api.workshopBalance(p));
    api.selectCampaignCountry('gb');
    assert.equal(api.workshopBalance(api.loadCampaignProgress()),0);
    api.selectCampaignCountry('pl');
    assert.equal(api.workshopBalance(api.loadCampaignProgress()),api.workshopBalance(p));
    assert.deepEqual(Array.from(api.workshopEquipment(api.loadCampaignProgress(),'pt47')),['precision','departure','brake']);
});
test('freight bonus can only be purchased on freight-capable locomotives, with sequential ranks',()=>{
    const api=context();let p=api.createCampaignProgress(null);
    for(const id of ['city','mountain'])for(let j=0;j<8;j++)api.awardCampaign(p,id,j,3,200);
    assert.equal(api.workshopPurchase(p,'classic','freight'),null);
    assert.equal(api.workshopPurchase(p,'pt47','freight'),null);
    for(let i=1;i<=3;i++){
        p=api.workshopPurchase(p,'et22','freight');assert.ok(p);
        assert.equal(api.workshopRanks(p,'et22').freight,i);
    }
    assert.equal(api.workshopPurchase(p,'et22','freight'),null);
    assert.deepEqual(Array.from(api.workshopEquipment(p,'et22')),['freight']);
    const forged=api.createCampaignProgress({...p,upgrades:[...p.upgrades,{skin:'pt47',id:'freight',rank:1,cost:25}]});
    assert.equal(api.workshopRanks(forged,'pt47').freight,undefined);
    assert.equal(api.workshopBalance(forged),api.workshopBalance(p));
});
