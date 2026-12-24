'use strict';
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {isDeepStrictEqual}=require('node:util');
// Reuse the game's canonical save validation. Only allow the known game fields,
// never free-form strings or arbitrary metadata supplied by callers.
const source=['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const script=new vm.Script(source+'\nselectCampaignCountry(country);JSON.stringify(createCampaignProgress(input))');
const countryOK=country=>['pl','gb','us'].includes(country);
function canonical(country,save){
    if(!countryOK(country)||!save||typeof save!=='object'||Array.isArray(save)||save.version!==1||!Number.isInteger(save.layoutSeed)||save.layoutSeed<=0||save.layoutSeed>0xffffffff)return null;
    try{
        const normalized=JSON.parse(script.runInNewContext({country,input:JSON.parse(JSON.stringify(save))},{timeout:200}));
        return isDeepStrictEqual(normalized,save)?normalized:null;
    }catch{return null;}
}
module.exports={canonical,countryOK};
