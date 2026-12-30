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
    const invalid={...data,skin:'eu160'};assert.equal(createCampaignProgress(invalid).skin,'pt47');
    // Models are earned once even if the player repeats a route.
    assert.ok(!awardCampaign(data,'city',0,3,200).unlocks.includes('pt47'));
    for(const c of campaignList){for(let stage=0;stage<8;stage++){if(c.id==='city'&&stage===0)continue;assert.ok(awardCampaign(data,c.id,stage,3,120));}}
    assert.equal(collectionCount(data),12);for(const m of locomotiveCollection)assert.ok(campaignSkins.find(s=>s.id===m.id).unlocked(data));
    data.skin='eu160';assert.equal(createCampaignProgress(data).skin,'eu160');
    data.skin='midnight';assert.equal(createCampaignProgress(data).skin,'pt47');
});
test('one distinct locomotive per route milestone, no replay farming, no star collision, all countries',()=>{
    const api=vm.runInNewContext(source+'\n({createCampaignProgress,awardCampaign,campaignResume,campaignTotals,selectCampaignCountry,locomotiveProgress,collectionCount,models:()=>locomotiveCollection})');
    for(const id of ['pl','gb','us']){
        api.selectCampaignCountry(id);
        const data=api.createCampaignProgress(null), total=api.campaignTotals(data).total, models=api.models();
        const expected=id==='pl'?[1,9,17,25,33,41,48,56,64,72,80,88]:id==='gb'?[1,3,6,8,10,12,16,17,19,22,24,32,48,64,88]:[1,3,6,8,10,12,16,17,19,22,24];
        const unlocked=[];
        for(let i=1;i<=total;i++){
            const {id,stage}=api.campaignResume(data);
            const first=api.awardCampaign(data,id,stage,1,100);
            const actual=first.unlocks.filter(k=>models.some(m=>m.id===k));
            assert.equal(actual.length,Number(expected.includes(i)),'unexpected reward count at '+i);
            if(actual.length)unlocked.push(actual[0]);
            assert.equal(api.awardCampaign(data,id,stage,3,300).unlocks.filter(k=>models.some(m=>m.id===k)).length,0);
            const restored=api.createCampaignProgress(JSON.parse(JSON.stringify(data)));
            assert.equal(api.collectionCount(restored),unlocked.length,'normalization must never apply legacy goals');
        }
        assert.equal(new Set(unlocked).size,models.length);
        assert.equal(api.collectionCount(data),models.length);
    }
});
test('existing star-earned model, selected locomotive, paid gold and equipped upgrades survive once-only migration',()=>{
    const api=vm.runInNewContext(source+'\n({createCampaignProgress,awardCampaign,locomotiveProgress,collectionCount,locomotiveById,workshopBalance,workshopRanks,workshopEquipment,campaignResume})');
    const old={version:1,routes:{city:[{stars:3,points:100},{stars:3,points:100},{stars:3,points:100}]},skin:'ol49',upgrades:[{skin:'ol49',id:'precision',rank:1,cost:20}],equipment:{ol49:['precision']}};
    const data=api.createCampaignProgress(old);
    assert.deepEqual(Array.from(data.retainedLocomotives),['pt47','ty2','ol49']);
    assert.equal(data.skin,'ol49');assert.equal(api.workshopBalance(data),85);
    assert.equal(api.workshopRanks(data,'ol49').precision,1);
    assert.deepEqual(Array.from(api.workshopEquipment(data,'ol49')),['precision']);
    for(let i=3;i<18;i++){
        const {id,stage}=api.campaignResume(data);
        const reward=api.awardCampaign(data,id,stage,3,200);
        assert.equal(reward.unlocks.filter(k=>api.locomotiveById(k)).length,0);
    }
    const restored=api.createCampaignProgress(JSON.parse(JSON.stringify(data)));
    assert.deepEqual(Array.from(restored.retainedLocomotives),['pt47','ty2','ol49']);
    assert.equal(restored.skin,'ol49');assert.equal(api.workshopBalance(restored),18*35-20);
});
test('expanding Britain never relocks the original 24-route collection or alters selected model and saved economy',()=>{
    const api=vm.runInNewContext(source+'\n({selectCampaignCountry,createCampaignProgress,awardCampaign,campaignResume,campaignTotals,collectionCount,locomotiveById,locomotiveProgress,workshopBalance})');
    api.selectCampaignCountry('gb');
    const data=api.createCampaignProgress(null);
    const milestones=[1,3,6,8,10,12,16,17,19,22,24];
    for(let i=1;i<=24;i++){
        const {id,stage}=api.campaignResume(data);
        assert.equal(api.awardCampaign(data,id,stage,3,200).unlocks.length,Number(milestones.includes(i)));
    }
    const before=api.workshopBalance(data);
    data.skin='gb-class88';
    const restored=api.createCampaignProgress(JSON.parse(JSON.stringify(data)));
    assert.equal(api.collectionCount(restored),11);
    assert.equal(restored.skin,'gb-class88');
    assert.equal(api.workshopBalance(restored),before);
    for(const [id,target] of [['gb-castle',32],['gb-terrier',48],['gb-class08',64],['gb-class91',88]]){
        const p=api.locomotiveProgress(api.locomotiveById(id),restored);
        assert.equal(p.target,target);assert.equal(p.unlocked,false);
    }
});
