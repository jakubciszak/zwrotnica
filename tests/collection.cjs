'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const {locomotiveCollection,locomotiveProgress,collectionCount,campaignSkins,awardCampaign,createCampaignProgress,campaignList}=vm.runInNewContext(source+'\n({locomotiveCollection,locomotiveProgress,collectionCount,campaignSkins,awardCampaign,createCampaignProgress,campaignList})');
test('twelve documented models unlock through normal campaign play and remain selectable in save data',()=>{
    const data=createCampaignProgress(null);
    assert.equal(locomotiveCollection.length,12);assert.equal(new Set(locomotiveCollection.map(m=>m.id)).size,12);assert.equal(collectionCount(data),0);
    for(const m of locomotiveCollection){assert.ok(m.name&&m.year&&m.pl&&m.en&&m.origin.pl&&m.origin.en&&m.source.url.startsWith('https://'));assert.equal(locomotiveProgress(m,data).unlocked,false);}
    const first=awardCampaign(data,'city',0,2,100);assert.ok(first.unlocks.includes('pt47'));assert.equal(collectionCount(data),1);
    data.skin='pt47';assert.equal(createCampaignProgress(JSON.parse(JSON.stringify(data))).skin,'pt47');
    const invalid={...data,skin:'eu160'};assert.equal(createCampaignProgress(invalid).skin,'classic');
    // Models are earned once even if the player repeats a route.
    assert.ok(!awardCampaign(data,'city',0,3,200).unlocks.includes('pt47'));
    for(const c of campaignList){for(let stage=0;stage<8;stage++){if(c.id==='city'&&stage===0)continue;assert.ok(awardCampaign(data,c.id,stage,3,120));}}
    assert.equal(collectionCount(data),12);for(const m of locomotiveCollection)assert.ok(campaignSkins.find(s=>s.id===m.id).unlocked(data));
    data.skin='eu160';assert.equal(createCampaignProgress(data).skin,'eu160');
    data.skin='midnight';assert.equal(createCampaignProgress(data).skin,'midnight');
});
