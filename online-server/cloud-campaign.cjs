'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {isDeepStrictEqual}=require('node:util');
// The same save rules serve all supported wire formats. A legacy client
// can only read or write backups of its own or earlier format; upgraded clients receive
// a validated, migrated copy of old backups without altering their revision.
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
// Format 4 keeps workshop format 3 and adds campaign geometry v2.
// Format 5 preserves the junction migration frontier (geometry v3).
// Older wire formats are normalized without geometry fields to preserve their exact shape.
const script=new vm.Script(source+'\nselectCampaignCountry(country);JSON.stringify(createCampaignProgress(input,Math.min(format,3),format===5?3:format===4?2:1))');
const countryOK=country=>['pl','gb','us'].includes(country);
const backupFormat=save=>save?.workshopVersion===3?(save.geometryVersion===3?5:save.geometryVersion===2?4:3):save?.workshopVersion===2?2:save?.workshopVersion===undefined?1:0;
function normalize(country,save,format){
    if(!countryOK(country)||!save||typeof save!=='object'||Array.isArray(save)||save.version!==1||!Number.isInteger(save.layoutSeed)||save.layoutSeed<=0||save.layoutSeed>0xffffffff)return null;
    try{return JSON.parse(script.runInNewContext({country,input:JSON.parse(JSON.stringify(save)),format},{timeout:200}));}catch{return null;}
}
function canonical(country,save,format=backupFormat(save)){
    if(format!==backupFormat(save)||(![1,2,3,4,5].includes(format)))return null;
    const normalized=normalize(country,save,format);
    return normalized&&isDeepStrictEqual(normalized,save)?normalized:null;
}
function modernBackup(country,save,format=4){
    if(!canonical(country,save))return null;
    return backupFormat(save)>format?null:backupFormat(save)===format?save:normalize(country,save,format);
}
// The original British catalogue had exactly three regions and eleven models.
// A pre-expansion client must never replace a newly expanded save, even if it
// knows the current revision. Do not mark an ordinary old British save new.
const originalBritishRegions=new Set(['city','mountain','port','classic']);
const originalBritishModels=new Set(['classic','brass','midnight','shared','gb-scotsman','gb-mallard','gb-coronation','gb-9f','gb-class37','gb-class43','gb-class66','gb-class88','gb-8f','gb-class92','gb-class99']);
function usesBritishExpansion(country,save){
    if(country!=='gb'||!save)return false;
    return ['routes','legacyRouteCounts','legacyGeometryCounts','legacyJunctionCounts'].some(field=>Object.keys(save[field]||{}).some(id=>!originalBritishRegions.has(id)))||
        (!!save.last&&!originalBritishRegions.has(save.last.id))||!originalBritishModels.has(save.skin)||
        (save.retainedLocomotives||[]).some(id=>!originalBritishModels.has(id))||(save.upgrades||[]).some(u=>!originalBritishModels.has(u.skin))||
        Object.keys(save.equipment||{}).some(id=>!originalBritishModels.has(id));
}
module.exports={canonical,countryOK,backupFormat,modernBackup,usesBritishExpansion};
