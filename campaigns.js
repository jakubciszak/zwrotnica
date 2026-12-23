'use strict';
// Board identities and seeds are stable across app updates. Keep v1 IDs and
// generator semantics so scores and progress still refer to the same routes.
function seededRandom(seed) {
    let state=seed>>>0;
    return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
const originalCampaigns=Object.freeze([
    {id:'city',name:'Miasto',description:'Rozwoź pasażerów. Opanuj tory, objazdy i pierwsze dwa pociągi.',icon:'▦',tiers:[0,1,2,3,4,5,6,7],seed:0x24971a20},
    {id:'mountain',name:'Góry',description:'W górach objazd jest obowiązkowy. Odwiedź oznaczone stacje i otwórz pierwszy most.',icon:'▲',tiers:[4,5,6,8,9,10,12,13],seed:0x4ab732c1},
    {id:'port',name:'Port',description:'Zostań dyspozytorem portu. Wypuszczaj składy B i C ręcznie po zwolnieniu toru i ustawiaj rozjazdy.',icon:'◆',tiers:[7,10,11,12,14,15,16,19],seed:0x793123de}
].map(c=>Object.freeze({...c,tiers:Object.freeze(c.tiers)})));
const polishRegionDetails=Object.freeze({
  "city": {
    "region": "Mazowsze",
    "route": "Warszawa → Otwock → Celestynów",
    "fact": "Stolica Polski leży nad Wisłą. Jej odbudowane Stare Miasto jest wpisane na listę UNESCO."
  },
  "mountain": {
    "region": "Podhale i Tatry",
    "route": "Chabówka → Nowy Targ → Poronin → Zakopane",
    "fact": "Rysy (2499 m) są najwyższym punktem Polski. Kolej kończy swój bieg w Zakopanem; szczyty podziwiamy z doliny."
  },
  "port": {
    "region": "Pomorze i Hel",
    "route": "Gdynia → Reda → Władysławowo → Jastarnia → Hel",
    "fact": "Kolej na Półwyspie Helskim biegnie wąskim pasem lądu pomiędzy Bałtykiem a Zatoką Pucką."
  },
  "mazury": {
    "region": "Warmia i Mazury",
    "route": "Olsztyn → Korsze → Giżycko → Ełk",
    "fact": "Kolej prowadzi przez krainę jezior, lasów i śluz. Giżycko leży pomiędzy jeziorami Niegocin i Kisajno."
  },
  "podlasie": {
    "region": "Podlasie",
    "route": "Białystok → Bielsk Podlaski → Czeremcha → Hajnówka",
    "fact": "Hajnówka to brama do Puszczy Białowieskiej, ostoi żubra."
  },
  "wielkopolska": {
    "region": "Wielkopolska",
    "route": "Poznań → Pobiedziska → Gniezno",
    "fact": "Gniezno było jednym z najważniejszych ośrodków pierwszych Piastów. Wielkopolska zachwyca polami i tradycją kolejową."
  },
  "dolny-slask": {
    "region": "Dolny Śląsk",
    "route": "Wrocław → Jaworzyna Śląska → Wałbrzych → Jelenia Góra",
    "fact": "Z Wrocławia można pojechać koleją w Sudety. Jaworzyna Śląska ma muzeum kolejnictwa."
  },
  "gorny-slask": {
    "region": "Górny Śląsk",
    "route": "Katowice → Chorzów Batory → Ruda Śląska → Gliwice",
    "fact": "Górny Śląsk wyrósł wokół górnictwa, hutnictwa i gęstej sieci kolejowej. Ceglane osiedla przypominają przemysłową historię regionu."
  },
  "bieszczady": {
    "region": "Bieszczady",
    "route": "Sanok → Zagórz → Ustrzyki Dolne",
    "fact": "Bieszczadzkie połoniny to rozległe górskie łąki. Sanok i Zagórz są kolejowymi bramami regionu."
  },
  "zachodnie-pomorze": {
    "region": "Pomorze Zachodnie",
    "route": "Szczecin → Goleniów → Wolin → Świnoujście",
    "fact": "Wyspa Wolin łączy klifowe wybrzeże Bałtyku z lasami Wolińskiego Parku Narodowego. Pociągi docierają do Świnoujścia na Wolinie."
  },
  "malopolska": {
    "region": "Małopolska",
    "route": "Kraków → Kraków Płaszów → Wieliczka Rynek-Kopalnia",
    "fact": "Wieliczka jest słynna z zabytkowej kopalni soli wpisanej na listę UNESCO. Do miasta prowadzi prawdziwa linia kolejowa."
  }
});
const polishCampaigns=Object.freeze([...originalCampaigns, ...[
  {
    "id": "mazury",
    "name": "Warmia i Mazury",
    "description": "Wśród jezior prowadź pociągi przez rozjazdy i mosty.",
    "icon": "≈",
    "tiers": [
      2,
      3,
      4,
      5,
      7,
      9,
      10,
      12
    ],
    "seed": 1102951282,
    "theme": "lake"
  },
  {
    "id": "podlasie",
    "name": "Podlasie",
    "description": "Przeprowadź składy przez leśne odcinki i kontroluj rozjazdy.",
    "icon": "♣",
    "tiers": [
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      14
    ],
    "seed": 1553078805,
    "theme": "forest"
  },
  {
    "id": "wielkopolska",
    "name": "Wielkopolska",
    "description": "Zarządzaj rozjazdami na otwartej trasie i zwiększaj liczbę pociągów.",
    "icon": "▥",
    "tiers": [
      2,
      4,
      5,
      7,
      9,
      11,
      13,
      16
    ],
    "seed": 3558604440,
    "theme": "fields"
  },
  {
    "id": "dolny-slask",
    "name": "Dolny Śląsk",
    "description": "Wśród sudeckich wzgórz opanuj obowiązkowe objazdy i mosty.",
    "icon": "▲",
    "tiers": [
      4,
      5,
      7,
      9,
      10,
      12,
      14,
      17
    ],
    "seed": 1787375076,
    "theme": "mountain"
  },
  {
    "id": "gorny-slask",
    "name": "Górny Śląsk",
    "description": "Prowadź kilka składów przez przemysłowe węzły kolejowe.",
    "icon": "▦",
    "tiers": [
      6,
      7,
      9,
      10,
      12,
      14,
      16,
      19
    ],
    "seed": 661503609,
    "theme": "industry"
  },
  {
    "id": "bieszczady",
    "name": "Bieszczady",
    "description": "Wygraj z długimi objazdami i mostami w karpackich dolinach.",
    "icon": "▲",
    "tiers": [
      4,
      5,
      6,
      8,
      10,
      12,
      15,
      18
    ],
    "seed": 2015613337,
    "theme": "hills"
  },
  {
    "id": "zachodnie-pomorze",
    "name": "Pomorze Zachodnie",
    "description": "Wypuszczaj składy ręcznie po zwolnieniu toru przy wybrzeżu.",
    "icon": "◆",
    "tiers": [
      7,
      8,
      10,
      11,
      13,
      15,
      17,
      19
    ],
    "seed": 2661835793,
    "theme": "port"
  },
  {
    "id": "malopolska",
    "name": "Małopolska",
    "description": "Rozwiązuj złożone układy torów i rozjazdów w rejonie Krakowa.",
    "icon": "▦",
    "tiers": [
      4,
      6,
      8,
      10,
      12,
      15,
      17,
      19
    ],
    "seed": 3034786567,
    "theme": "city"
  }
].map(c=>Object.freeze({...c,tiers:Object.freeze(c.tiers)}))]);
function campaignsForCountry(id){
    const c=countryById(id);
    return id==='pl'?polishCampaigns:Object.freeze(originalCampaigns.map((campaign,i)=>Object.freeze({...campaign,seed:c.seeds[i]})));
}
let campaignList=campaignsForCountry(gameCountry);
const campaignById=id=>campaignList.find(c=>c.id===id);
const campaignBoard=(id,stage)=>{
    const campaign=campaignById(id);
    if(!campaign||!Number.isInteger(stage)||stage<0||stage>=campaign.tiers.length)throw Error('Unknown campaign route');
    const level=campaign.tiers[stage], seed=(campaign.seed+Math.imul(stage+1,0x9e3779b9))>>>0;
    return {level,seed,board:generateLevel(level,seededRandom(seed))};
};
function makeCampaignSkins(){return Object.freeze([
    {id:'classic',name:'Klasyczny',description:'Lokomotywa startowa',unlocked:()=>true},
    {id:'brass',name:'Mosiężny ekspres',description:'Zdobądź 12 gwiazdek w kampaniach',unlocked:p=>campaignTotals(p).stars>=12},
    {id:'midnight',name:'Nocny ekspres',description:'Ukończ wszystkie trasy dowolnej kampanii',unlocked:p=>campaignTotals(p).campaigns>=1},
    ...locomotiveCollection.map(model=>Object.freeze({id:model.id,name:model.name,unlocked:p=>locomotiveProgress(model,p).unlocked}))
])}
let campaignSkins=makeCampaignSkins();
function selectCampaignCountry(id){
    if(!setGameCountry(id))return false;
    selectLocomotiveCountry(id);
    campaignList=campaignsForCountry(id);
    campaignSkins=makeCampaignSkins();
    return true;
}
function createCampaignProgress(saved){
    const data={version:1,routes:{},last:null,skin:'classic'};
    if(!saved||saved.version!==1)return data;
    for(const c of campaignList){
        const src=saved.routes?.[c.id];
        if(!Array.isArray(src))continue;
        const routes=[];
        for(const v of src.slice(0,c.tiers.length)){
            if(!v||!Number.isInteger(v.stars)||v.stars<1||v.stars>3)break;
            routes.push({stars:v.stars,points:Number.isSafeInteger(v.points)&&v.points>=0?v.points:0});
        }
        data.routes[c.id]=routes;
    }
    const last=saved.last;
    if(last?.id==='classic')data.last={id:'classic',stage:Number.isInteger(last.stage)?Math.max(0,Math.min(19,last.stage)):0};
    else if(campaignById(last?.id)&&campaignAvailable(data,last.id))data.last={id:last.id,stage:Number.isInteger(last.stage)?Math.max(0,Math.min(campaignUnlocked(data,last.id),last.stage)):0};
    else if(campaignById(last?.id))data.last=campaignResume(data);
    if(campaignSkins.some(k=>k.id===saved.skin&&k.unlocked(data)))data.skin=saved.skin;
    return data;
}
function campaignRoutes(data,id){return data.routes[id]||[]}
// The main itinerary runs City -> Mountains -> Harbor. Earlier saves may
// contain completed routes in later campaigns: keep those routes replayable,
// not an entitlement to start a new one before the preceding campaigns end.
function campaignPrerequisites(data,id){
    const i=campaignList.findIndex(c=>c.id===id);
    return i>=0&&campaignList.slice(0,i).every(c=>campaignRoutes(data,c.id).length===c.tiers.length);
}
function campaignAvailable(data,id){
    return !!campaignById(id)&&(campaignPrerequisites(data,id)||campaignRoutes(data,id).length>0);
}
function campaignUnlocked(data,id){
    const c=campaignById(id);
    if(!c||!campaignAvailable(data,id))return -1;
    const finished=campaignRoutes(data,id).length;
    return Math.min(c.tiers.length-1,campaignPrerequisites(data,id)?finished:finished-1);
}
function campaignResume(data){
    const c=campaignList.find(c=>campaignPrerequisites(data,c.id)&&campaignRoutes(data,c.id).length<c.tiers.length)||campaignList.at(-1);
    return {id:c.id,stage:Math.max(0,campaignUnlocked(data,c.id))};
}
function campaignTotals(data){
    let stars=0,points=0,completed=0,campaigns=0,perfect=0;
    for(const c of campaignList){
        const routes=campaignRoutes(data,c.id);
        completed+=routes.length;
        campaigns+=Number(routes.length===c.tiers.length);
        for(const r of routes){stars+=r.stars;points+=r.points;perfect+=Number(r.stars===3)}
    }
    return {stars,points,completed,campaigns,perfect,total:campaignList.reduce((n,c)=>n+c.tiers.length,0)};
}
function awardCampaign(data,id,stage,stars,points){
    const c=campaignById(id);
    if(!c||!campaignAvailable(data,id)||!Number.isInteger(stage)||stage<0||stage>campaignUnlocked(data,id)||!Number.isInteger(stars)||stars<1||stars>3||!Number.isSafeInteger(points)||points<0)return null;
    const routes=(data.routes[id]??=[]),before=routes[stage];
    const gains=!before||stars>before.stars||points>before.points;
    const newRecord=points>(before?.points||0);
    const previousSkin=new Set(campaignSkins.filter(k=>k.unlocked(data)).map(k=>k.id));
    routes[stage]={stars:Math.max(stars,before?.stars||0),points:Math.max(points,before?.points||0)};
    data.last={id,stage:Math.min(Math.max(stage+1,routes.length),campaignUnlocked(data,id))};
    const unlocks=campaignSkins.filter(k=>k.unlocked(data)&&!previousSkin.has(k.id)).map(k=>k.id);
    return {newRecord,gains,unlocks,completedCampaign:routes.length===c.tiers.length&&!before};
}
function loadCampaignProgress(){
    try{return createCampaignProgress(JSON.parse(localStorage.getItem(campaignStorageKey())))}catch{return createCampaignProgress(null)}
}
function saveCampaignProgress(data){try{localStorage.setItem(campaignStorageKey(),JSON.stringify(data))}catch{}}
