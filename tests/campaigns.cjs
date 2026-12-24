'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const {
    campaignList,campaignBoard,campaignAvailable,campaignPrerequisites,campaignResume,campaignUnlocked,campaignTotals,awardCampaign,createCampaignProgress,campaignRoutes,campaignSkins
}=vm.runInNewContext(source+'\n({campaignList,campaignBoard,campaignAvailable,campaignPrerequisites,campaignResume,campaignUnlocked,campaignTotals,awardCampaign,createCampaignProgress,campaignRoutes,campaignSkins})');
test('88 ordered deterministic Polish campaign boards are unique and have valid routes',()=>{
    const boards=new Set(),seeds=new Set();
    for(const campaign of campaignList){
        assert.equal(campaign.tiers.length,8);
        for(let stage=0;stage<8;stage++){
            const {level,seed,board}=campaignBoard(campaign.id,stage);
            assert.equal(level,campaign.tiers[stage]);
            assert.ok(stage===0||level>campaign.tiers[stage-1]);
            assert.deepEqual(board,campaignBoard(campaign.id,stage).board);
            assert.equal(board.grid.length,board.w*board.h);
            assert.ok(!boards.has(board.grid));boards.add(board.grid);
            assert.ok(!seeds.has(seed));seeds.add(seed);
            for(const service of board.services){
                assert.equal(service.path[0],board.start*board.w);
                assert.equal(service.path.at(-1),service.end*board.w+board.w-1);
                assert.equal(service.path.length,service.turns.length);
            }
        }
    }
    assert.equal(boards.size,88);
});
test('campaign unlocks are sequential and preserve best stars and points',()=>{
    const data=createCampaignProgress(null);
    assert.equal(awardCampaign(data,'city',1,3,200),null);
    assert.equal(awardCampaign(data,'port',7,3,200),null);
    assert.equal(campaignUnlocked(data,'city'),0);
    awardCampaign(data,'city',0,2,100);
    awardCampaign(data,'city',0,1,120);
    awardCampaign(data,'city',0,3,80);
    assert.equal(campaignRoutes(data,'city')[0].stars,3);
    assert.equal(campaignRoutes(data,'city')[0].points,120);
    assert.equal(campaignUnlocked(data,'city'),1);
    assert.equal(campaignUnlocked(data,'mountain'),-1);
    assert.equal(campaignTotals(data).completed,1);
    assert.equal(campaignTotals(data).stars,3);
    for(let i=1;i<4;i++)awardCampaign(data,'city',i,3,100);
    assert.equal(campaignSkins[1].unlocked(data),true);
    assert.equal(campaignSkins[2].unlocked(data),false);
    for(let i=4;i<8;i++)awardCampaign(data,'city',i,1,100);
    assert.equal(campaignSkins[2].unlocked(data),true);
    assert.equal(campaignUnlocked(data,'city'),7);
    assert.equal(campaignUnlocked(data,'mountain'),0);
    assert.equal(campaignUnlocked(data,'port'),-1);
    assert.equal(campaignAvailable(data,'mountain'),true);
    for(let i=0;i<8;i++)awardCampaign(data,'mountain',i,1,100);
    assert.equal(campaignUnlocked(data,'port'),0);
    data.skin='midnight';
    const restored=createCampaignProgress(JSON.parse(JSON.stringify(data)));
    assert.equal(restored.skin,'midnight');
    assert.equal(campaignTotals(restored).completed,16);
});
test('malformed progression cannot unlock a locked stage or skin',()=>{
    const data=createCampaignProgress({version:1,routes:{city:[{stars:1,points:5},null,{stars:3,points:999}]},last:{id:'city',stage:99},skin:'midnight'});
    assert.equal(campaignRoutes(data,'city').length,1);
    assert.equal(data.last.stage,1);
    assert.equal(data.skin,'classic');
});

test('new players cannot bypass either regional gate, and a locked last selection resets',()=>{
    const data=createCampaignProgress({version:1,routes:{},last:{id:'port',stage:0}});
    assert.equal(data.last.id,'city');
    assert.equal(data.last.stage,0);
    assert.equal(campaignAvailable(data,'city'),true);
    assert.equal(campaignAvailable(data,'mountain'),false);
    assert.equal(campaignAvailable(data,'port'),false);
    assert.equal(awardCampaign(data,'mountain',0,3,200),null);
    assert.equal(awardCampaign(data,'port',0,3,200),null);
    for(let stage=0;stage<7;stage++)awardCampaign(data,'city',stage,1,100);
    assert.equal(campaignAvailable(data,'mountain'),false);
    awardCampaign(data,'city',7,1,100);
    assert.equal(campaignPrerequisites(data,'mountain'),true);
    assert.equal(campaignResume(data).id,'mountain');
    assert.equal(campaignAvailable(data,'port'),false);
    for(let stage=0;stage<8;stage++)awardCampaign(data,'mountain',stage,1,100);
    assert.equal(campaignPrerequisites(data,'port'),true);
    assert.equal(campaignResume(data).id,'port');
});
test('legacy later-campaign achievements are retained and replayable, without granting new routes',()=>{
    const data=createCampaignProgress({version:1,routes:{port:[{stars:3,points:100},{stars:1,points:90}]},last:{id:'port',stage:7}});
    assert.equal(campaignAvailable(data,'port'),true);
    assert.equal(campaignPrerequisites(data,'port'),false);
    assert.equal(campaignUnlocked(data,'port'),1);
    assert.equal(data.last.stage,1);
    assert.equal(campaignRoutes(data,'port')[0].stars,3);
    assert.equal(awardCampaign(data,'port',2,3,100),null);
    assert.ok(awardCampaign(data,'port',1,3,120));
    assert.equal(campaignRoutes(data,'port')[1].points,120);
    for(let stage=0;stage<8;stage++)awardCampaign(data,'city',stage,1,100);
    for(let stage=0;stage<8;stage++)awardCampaign(data,'mountain',stage,1,100);
    assert.equal(campaignUnlocked(data,'port'),2);
    assert.ok(awardCampaign(data,'port',2,2,130));
});

test('regional expansion appends all eight new campaigns without changing initial campaign identities and gates',()=>{
    assert.deepEqual(Array.from(campaignList.slice(0,3), c=>c.id),['city','mountain','port']);
    assert.equal(campaignList[0].seed,0x24971a20);assert.equal(campaignList[1].seed,0x4ab732c1);assert.equal(campaignList[2].seed,0x793123de);
    assert.deepEqual(Array.from(campaignList.slice(0,3),c=>Array.from(c.tiers)),[[0,1,2,3,4,5,6,7],[4,5,6,8,9,10,12,13],[7,10,11,12,14,15,16,19]]);
    const old={version:1,routes:Object.fromEntries(['city','mountain','port'].map(id=>[id,Array.from({length:8},()=>({stars:2,points:123}))])),last:{id:'port',stage:7},skin:'midnight'};
    const data=createCampaignProgress(old);
    assert.equal(data.skin,'midnight');assert.equal(campaignTotals(data).completed,24);
    assert.equal(campaignTotals(data).points,24*123);assert.equal(campaignTotals(data).total,88);
    assert.equal(campaignUnlocked(data,'mazury'),0);assert.equal(campaignUnlocked(data,'podlasie'),-1);
    assert.equal(campaignResume(data).id,'mazury');
    for(let i=0;i<8;i++)awardCampaign(data,'mazury',i,2,123);
    assert.equal(campaignUnlocked(data,'podlasie'),0);
});

test('campaign save salt persists, while migration retains legacy completed and potentially attempted routes',()=>{
    const old={version:1,routes:{city:[{stars:3,points:100}]},last:{id:'classic',stage:0},skin:'pt47'};
    const data=createCampaignProgress(old);
    assert.equal(data.legacyRouteCounts.city,2);
    for(let i=0;i<2;i++)assert.deepEqual(campaignBoard('city',i,data),campaignBoard('city',i));
    assert.notEqual(campaignBoard('city',2,data).seed,campaignBoard('city',2).seed);
    const clone=createCampaignProgress(JSON.parse(JSON.stringify(data)));
    assert.equal(clone.layoutSeed,data.layoutSeed);
    assert.deepEqual(clone.legacyRouteCounts,data.legacyRouteCounts);
    assert.deepEqual(campaignBoard('city',2,clone),campaignBoard('city',2,data));
    assert.equal(campaignTotals(clone).points,100);
    const fresh=createCampaignProgress(null);
    for(const seed of [-1,0,Infinity,1.2,'123',0x100000000]){
        const malformed=createCampaignProgress({...old,layoutSeed:seed,legacyRouteCounts:{city:1000,port:1000}});
        assert.ok(malformed.layoutSeed>0&&malformed.layoutSeed<=0xffffffff);
        assert.equal(malformed.legacyRouteCounts.city,2);assert.equal(malformed.legacyRouteCounts.port,undefined);
    }
    assert.deepEqual(Object.keys(fresh.legacyRouteCounts),[]);
    assert.notEqual(campaignBoard('city',0,fresh).seed,campaignBoard('city',0).seed);
    const malformed=createCampaignProgress({...fresh,legacyRouteCounts:{city:99,port:-1,mountain:'8'}});
    assert.deepEqual(Object.keys(malformed.legacyRouteCounts),[]);
    assert.equal(campaignUnlocked(malformed,'port'),-1);
});

test('cloud campaign merge retains compatible best records and purchases without combining unrelated seeds',()=>{
    const result=vm.runInNewContext(source+`\n(()=>{
        const a=createCampaignProgress(null);a.layoutSeed=100;
        for(let i=0;i<5;i++)awardCampaign(a,'city',i,3,200);
        const local=workshopPurchase(a,'classic','precision');
        const b=createCampaignProgress(JSON.parse(JSON.stringify(a)));
        for(let i=5;i<8;i++)awardCampaign(b,'city',i,2,100);
        awardCampaign(b,'city',0,1,300);
        const remote=workshopPurchase(b,'classic','departure');
        const merged=mergeCloudCampaign('pl',local,remote);
        if(!merged)throw Error('missing merge');
        const unrelated={...remote,layoutSeed:200};
        const low=createCampaignProgress(null);low.layoutSeed=100;
        awardCampaign(low,'city',0,3,100);awardCampaign(low,'city',1,3,100);
        const p=workshopPurchase(low,'classic','precision'),q=workshopPurchase(low,'classic','departure');
        return [campaignTotals(merged).completed,campaignRoutes(merged,'city')[0].points,workshopBalance(merged),workshopOwned(merged,'classic').sort().join(','),mergeCloudCampaign('pl',local,unrelated)===null,mergeCloudCampaign('pl',p,q)===null];
    })()`);
    assert.deepEqual(Array.from(result),[8,300,180,'departure,precision',true,true]);
});
