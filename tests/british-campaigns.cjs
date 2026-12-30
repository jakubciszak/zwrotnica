'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const run=code=>vm.runInNewContext(source+'\n'+code);
test('British expansion preserves exact original 24 boards and operations across four salts and all geometry versions',()=>{
    const snapshot=run(`(()=>{selectCampaignCountry('gb');const all=[];for(const geometryVersion of [undefined,1,2,3])for(const layoutSeed of [1,729,4294967295,47219])for(const c of campaignList.slice(0,3))for(let stage=0;stage<8;stage++){const d={geometryVersion,layoutSeed,legacyRouteCounts:{city:2},legacyGeometryCounts:{city:3},legacyJunctionCounts:{port:2}};const b=campaignBoard(c.id,stage,d);all.push([c.id,stage,b,campaignOperation(campaignLoopBoard(b.board),c.id,stage)])}return JSON.stringify(all)})()`);
    assert.equal(crypto.createHash('sha256').update(snapshot).digest('hex'),'ebe814b6d350d18d95fad78858e01b37b3cde79c08f5426022b1b7290104d338'); // exact main cd9ea029
});
test('Legacy British frontier, medals, currency, routes and tourist records survive; new regions unlock sequentially without legacy metadata',()=>{
    const result=run(`(()=>{selectCampaignCountry('gb');const ids=campaignList.map(c=>c.id);const old={version:1,routes:Object.fromEntries(ids.slice(0,3).map(id=>[id,Array.from({length:8},()=>({stars:3,points:200}))])),last:{id:'port',stage:7},skin:'gb-class99',geometryVersion:1};
        const data=createCampaignProgress(old,3,3),medals=masteryMedals(data,createMasteryState(null,data)).filter(x=>x.id==='stars');
        const tourist=createTouristProgress({version:1,routes:old.routes,last:old.last});
        if(campaignTotals(data).completed!==24||data.skin!=='gb-class99'||campaignTotals(data).points!==4800||workshopBalance(data)!==24*35)throw Error('Legacy reward changed');
        if(!campaignAvailable(data,'gb-cornwall')||campaignAvailable(data,'gb-wales')||campaignUnlocked(data,'gb-cornwall')!==0)throw Error('Wrong gate');
        for(const id of ids.slice(3))for(const k of ['legacyRouteCounts','legacyGeometryCounts','legacyJunctionCounts'])if(Object.hasOwn(data[k],id))throw Error('New region wrongly frozen: '+id+' '+k);
        if(medals.length!==3||medals.reduce((n,m)=>n+m.points,0)!==850||tourist.routes.port.length!==8||tourist.routes['gb-cornwall'].length!==0||tourist.last.id!=='port')throw Error('Old mastery or sightseeing lost');
        for(const c of campaignList.slice(3))for(let i=0;i<8;i++){if(campaignUnlocked(data,c.id)!==i)throw Error('Not sequential');if(!awardCampaign(data,c.id,i,3,100))throw Error('Cannot complete route')}
        return [campaignTotals(data).completed,campaignTotals(data).campaigns,ids.length]})()`);
    assert.deepEqual(Array.from(result),[88,11,11]);
});
