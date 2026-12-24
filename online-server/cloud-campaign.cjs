'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {isDeepStrictEqual}=require('node:util');
// The same save rules serve the two supported wire formats. A legacy client
// can only read or write explicitly legacy backups; upgraded clients receive
// a validated, migrated copy of old backups without altering their revision.
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const script=new vm.Script(source+'\nselectCampaignCountry(country);JSON.stringify(createCampaignProgress(input,format))');
const countryOK=country=>['pl','gb','us'].includes(country);
const backupFormat=save=>save?.workshopVersion===2?2:save?.workshopVersion===undefined?1:0;
function normalize(country,save,format){
    if(!countryOK(country)||!save||typeof save!=='object'||Array.isArray(save)||save.version!==1||!Number.isInteger(save.layoutSeed)||save.layoutSeed<=0||save.layoutSeed>0xffffffff)return null;
    try{return JSON.parse(script.runInNewContext({country,input:JSON.parse(JSON.stringify(save)),format},{timeout:200}));}catch{return null;}
}
function canonical(country,save,format=backupFormat(save)){
    if(format!==backupFormat(save)||(format!==1&&format!==2))return null;
    const normalized=normalize(country,save,format);
    return normalized&&isDeepStrictEqual(normalized,save)?normalized:null;
}
function modernBackup(country,save){
    if(!canonical(country,save))return null;
    return backupFormat(save)===2?save:normalize(country,save,2);
}
module.exports={canonical,countryOK,backupFormat,modernBackup};
