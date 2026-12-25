'use strict';
const driverKey='zwrotnica:driver:v1',touristProfileKey='zwrotnica:tourist-profile:v1';
const driverAppearance=Object.freeze({
    title:Object.freeze(['neutral','female','male']),
    face:Object.freeze(['round','square','oval','heart']),
    skin:Object.freeze(['light','warm','tan','brown','deep']),
    hair:Object.freeze(['short','swept','curly','long','bald','bob','braids','ponytail']),
    hairColor:Object.freeze(['brown','chestnut','black','plum','blond','ginger','grey','white']),
    facialHair:Object.freeze(['none','stubble','moustache','beard']),
    accessory:Object.freeze(['none','glasses','freckles'])
});
// Preserve the original color of each hairstyle when loading a pre-color profile.
const legacyDriverHairColors=Object.freeze({short:'brown',swept:'chestnut',curly:'black',long:'plum',bald:'brown',bob:'chestnut',braids:'brown',ponytail:'black'});
const driverUniforms=Object.freeze([
    {id:'classic',name:'Klasyczny mundur',country:null,goal:0},
    ...countryList.flatMap(country=>[
        {id:country.id+'-steam',name:'Epoka pary',country:country.id,goal:1},
        {id:country.id+'-diesel',name:'Epoka spalinowa',country:country.id,goal:8},
        {id:country.id+'-modern',name:'Współczesna kolej',country:country.id,goal:24}
    ])
].map(Object.freeze));
// All civilian outfits are available at once; no campaign rewards, currencies or
// railway uniforms apply to this independent, device-local tourist profile.
const touristOutfits=Object.freeze([
    {id:'tourist-casual',name:'Koszulka i plecak'},
    {id:'tourist-hiker',name:'Kurtka wyprawowa'},
    {id:'tourist-hoodie',name:'Bluza z kapturem'},
    {id:'tourist-summer',name:'Letnia koszulka'},
    {id:'tourist-city',name:'Płaszcz miejski'}
].map(Object.freeze));
function driverCompleted(country){
    if(country===gameCountry)return campaignTotals(campaignProgress).completed;
    // Read other regions without changing the active region or writing their saves.
    try{
        const saved=JSON.parse(localStorage.getItem(campaignStorageKey(country)));
        if(saved?.version!==1)return 0;
        return campaignsForCountry(country).reduce((sum,campaign)=>{
            const routes=saved.routes?.[campaign.id];if(!Array.isArray(routes))return sum;
            let n=0;for(const route of routes.slice(0,campaign.tiers.length)){if(!route||!Number.isInteger(route.stars)||route.stars<1||route.stars>3)break;n++;}
            return sum+n;
        },0);
    }catch{return 0;}
}
function driverUniformProgress(uniform){
    const value=uniform.country?driverCompleted(uniform.country):0;
    return {value:Math.min(value,uniform.goal),unlocked:value>=uniform.goal};
}
function normalizedDriverName(value){
    return typeof value==='string'?Array.from(value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim().replace(/\s+/g,' ')).slice(0,24).join(''):'';
}
function normalizeProfileAppearance(saved){
    const profile={version:1,name:normalizedDriverName(saved?.name),title:'neutral',face:'round',skin:'warm',hair:'short',hairColor:'brown',facialHair:'none',accessory:'none'};
    for(const [key,allowed] of Object.entries(driverAppearance))if(allowed.includes(saved?.[key]))profile[key]=saved[key];
    if(!driverAppearance.hairColor.includes(saved?.hairColor))profile.hairColor=legacyDriverHairColors[profile.hair];
    if(!driverAppearance.facialHair.includes(saved?.facialHair)&&saved?.accessory==='beard')profile.facialHair='beard';
    return profile;
}
function normalizeDriver(saved){
    const profile={...normalizeProfileAppearance(saved),uniform:'classic'};
    const uniform=driverUniforms.find(u=>u.id===saved?.uniform);
    if(uniform&&driverUniformProgress(uniform).unlocked)profile.uniform=uniform.id;
    return profile;
}
function loadDriver(){
    try{return normalizeDriver(JSON.parse(localStorage.getItem(driverKey)))}catch{return normalizeDriver(null)}
}
function saveDriver(profile){
    const clean=normalizeDriver(profile);
    try{localStorage.setItem(driverKey,JSON.stringify(clean))}catch{}
    return clean;
}
function driverTitle(profile){return tr(profile.title==='female'?'Maszynistka':profile.title==='male'?'Maszynista':'Twój profil')}
function driverName(profile){return profile.name||driverTitle(profile)}

function normalizeTouristProfile(saved){
    const profile=normalizeProfileAppearance(saved);
    if(!saved)Object.assign(profile,{hair:'swept',hairColor:'chestnut'});
    return {...profile,uniform:touristOutfits.some(outfit=>outfit.id===saved?.uniform)?saved.uniform:touristOutfits[0].id};
}
function loadTouristProfile(){
    try{return normalizeTouristProfile(JSON.parse(localStorage.getItem(touristProfileKey)))}catch{return normalizeTouristProfile(null)}
}
function saveTouristProfile(profile){
    const clean=normalizeTouristProfile(profile);try{localStorage.setItem(touristProfileKey,JSON.stringify(clean))}catch{}return clean;
}
function touristTitle(profile){return tr(profile.title==='female'?'Turystka':profile.title==='male'?'Turysta':'Twój profil')}
function touristName(profile){return profile.name||touristTitle(profile)}
