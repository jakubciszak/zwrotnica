'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {canonical,modernBackup,usesBritishExpansion}=require('../online-server/cloud-campaign.cjs');
const {fixtures}=require('./fixtures/gb-0.9.12-saves.json');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
function execute(input,code){return JSON.parse(vm.runInNewContext(source+'\nselectCampaignCountry("gb");JSON.stringify('+code+')',{input}));}
test('Every released UK cloud format and all earned models, selected engine, balance and legacy geometry survive the expansion',()=>{
    for(const {wire,save,balance,collection} of fixtures){
        assert.deepEqual(canonical('gb',save,wire),save,`format ${wire}`);
        assert.equal(usesBritishExpansion('gb',save),false);
        const normalized=modernBackup('gb',save,5);assert.ok(normalized,`upgrade ${wire}`);
        assert.deepEqual(normalized.routes,save.routes);
        assert.equal(normalized.layoutSeed,save.layoutSeed);
        assert.equal(normalized.skin,save.skin);
        assert.deepEqual(normalized.legacyRouteCounts,save.legacyRouteCounts);
        const restored=execute(normalized,`(()=>{const p=createCampaignProgress(input,3,3);return {p,collection:locomotiveCollection.filter(m=>locomotiveProgress(m,p).unlocked).map(m=>m.id),balance:workshopBalance(p),total:campaignTotals(p).total,resume:campaignResume(p)}})()`);
        assert.deepEqual(restored.p,normalized);
        assert.deepEqual(restored.collection,collection);
        assert.equal(restored.balance,balance);
        assert.equal(restored.total,88);
        assert.ok(!['city','mountain','port'].includes(restored.resume.id));
        assert.equal(restored.resume.stage,0);
        assert.equal(usesBritishExpansion('gb',normalized),false,'do not mark unplayed regions as legacy progress');
    }
});
test('Expanded UK data is canonical and distinguished from old saves while retaining all existing records',()=>{
    const old=fixtures.at(-1).save;
    const result=execute(old,`(()=>{const p=createCampaignProgress(input,3,3),start=campaignResume(p);if(!awardCampaign(p,start.id,0,3,999))throw Error('locked');return {p,start}})()`);
    assert.deepEqual(canonical('gb',result.p,5),result.p);
    assert.equal(usesBritishExpansion('gb',result.p),true);
    for(const id of ['city','mountain','port'])assert.deepEqual(result.p.routes[id],old.routes[id]);
    assert.ok(result.p.routes[result.start.id].length===1);
    assert.equal(usesBritishExpansion('pl',result.p),false);
    assert.equal(usesBritishExpansion('us',result.p),false);
});
