'use strict';
// Country is independent of UI language. Only an explicit region identifies
// GB/US. Old players keep the original Polish campaign storage unchanged.
const countryKey='zwrotnica:country:v1';
const countryList=Object.freeze([
    {id:'pl',name:'Polska',flag:'🇵🇱',cities:['Warszawa','Chabówka','Gdynia'],seeds:[0x24971a20,0x4ab732c1,0x793123de]},
    {id:'gb',name:'Wielka Brytania',flag:'🇬🇧',cities:['Londyn','Fort William','Liverpool'],seeds:[0x107ad393,0x5ca03bd1,0x89e2f80c]},
    {id:'us',name:'Stany Zjednoczone',flag:'🇺🇸',cities:['Chicago','Denver','Seattle'],seeds:[0xa635b742,0x30b9dd45,0xf6c02f71]}
].map(c=>Object.freeze({...c,cities:Object.freeze(c.cities),seeds:Object.freeze(c.seeds)})));
const countryById=id=>countryList.find(c=>c.id===id);
// Display units only: progression, prices and balances stay whole fictional
// game-currency units in their existing independent country saves.
const countryCurrency=Object.freeze({pl:'PLN',gb:'GBP',us:'USD'});
function formatGameCurrency(amount,country=gameCountry,language=gameLanguage){
    return new Intl.NumberFormat(language==='pl'?'pl-PL':'en-GB',{
        style:'currency',currency:countryCurrency[country],currencyDisplay:'narrowSymbol',
        minimumFractionDigits:0,maximumFractionDigits:0
    }).format(amount);
}

function defaultCountry(locale){
    let region;
    try{region=new Intl.Locale(locale).region}catch{}
    return region==='GB'?'gb':region==='US'?'us':'pl';
}
function initialCountry(){
    try{
        const saved=localStorage.getItem(countryKey);
        if(countryById(saved))return saved;
        const old=JSON.parse(localStorage.getItem('zwrotnica:campaigns:v1'));
        if(old?.version===1&&(old.last||Object.values(old.routes||{}).some(v=>Array.isArray(v)&&v.length)))return 'pl';
    }catch{}
    return defaultCountry(typeof navigator==='undefined'?'pl':navigator.language);
}
let gameCountry=initialCountry();
function setGameCountry(id){
    if(!countryById(id))return false;
    gameCountry=id;
    try{localStorage.setItem(countryKey,id)}catch{}
    return true;
}
function campaignStorageKey(id=gameCountry){return 'zwrotnica:campaigns:v1'+(id==='pl'?'':':'+id)}
setGameCountry(gameCountry);
