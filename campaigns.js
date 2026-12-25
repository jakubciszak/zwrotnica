'use strict';
// Board identities and seeds are stable across app updates. Keep v1 IDs and
// generator semantics so scores and progress still refer to the same routes.
function seededRandom(seed) {
    let state=seed>>>0;
    return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
const originalCampaigns=Object.freeze([
    {id:'city',name:'Miasto',description:'Rozwoź pasażerów. Opanuj tory, objazdy i pierwsze dwa pociągi.',icon:'▦',tiers:[0,1,2,3,4,5,6,7],seed:0x24971a20},
    {id:'mountain',name:'Góry',description:'W górach objazd jest obowiązkowy. Zatrzymuj się po pasażerów i otwieraj mosty.',icon:'▲',tiers:[4,5,6,8,9,10,12,13],seed:0x4ab732c1},
    {id:'port',name:'Port',description:'Zostań dyspozytorem portu. Wypuszczaj składy ręcznie i załaduj kontenery w terminalu.',icon:'◆',tiers:[7,10,11,12,14,15,16,19],seed:0x793123de}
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
    "description": "Wśród jezior prowadź pociągi przez rozjazdy i obsługuj przejazdy drogowe.",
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
    "description": "Przeprowadź składy przez leśne odcinki i zamykaj rogatki w odpowiednim czasie.",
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
    "description": "Zarządzaj rozjazdami i rogatkami na otwartych trasach Wielkopolski.",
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
    "description": "Wśród sudeckich wzgórz opanuj objazdy, postoje pasażerskie i mosty.",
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
    "description": "Prowadź składy przez przemysłowe węzły i ładuj kontenery.",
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
    "description": "Pokonuj długie objazdy i obsługuj pasażerów w karpackich dolinach.",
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
    "description": "Wypuszczaj składy ręcznie i obsługuj terminal kontenerowy przy wybrzeżu.",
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
    "description": "Rozwiązuj złożone układy torów i zatrzymuj się na przystankach pasażerskich.",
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
// A save's random salt is local unless the player opts into cloud backup.
// XOR preserves the distinct legacy route seeds. Geometry v1 is frozen for
// old attempted stages and v2 applies only to new campaign detours.
function validLayoutSeed(value){return Number.isInteger(value)&&value>0&&value<=0xffffffff}
function randomLayoutSeed(){
    const entropy=new Uint32Array(1);
    if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(entropy);
    else entropy[0]=Math.floor(Math.random()*0x100000000);
    return entropy[0]||1;
}
const legacyCampaignBoard=(id,stage,data)=>{
    const campaign=campaignById(id);
    if(!campaign||!Number.isInteger(stage)||stage<0||stage>=campaign.tiers.length)throw Error('Unknown campaign route');
    const level=campaign.tiers[stage],legacySeed=(campaign.seed+Math.imul(stage+1,0x9e3779b9))>>>0;
    const seed=validLayoutSeed(data?.layoutSeed)&&stage>=(data.legacyRouteCounts?.[id]||0)?(legacySeed^data.layoutSeed)>>>0:legacySeed;
    const legacyBoard=generateLevel(level,seededRandom(legacySeed));
    if(seed===legacySeed)return {level,seed,board:legacyBoard};
    // The generator may exhaust movable rails before reaching the configured
    // click target. Retain the original route's actual target even then, so
    // star thresholds and the amount of required work are comparable.
    const random=seededRandom(seed);
    for(let i=0;i<64;i++){
        const board=generateLevel(level,random);
        if(board.m===legacyBoard.m)return {level,seed,board};
    }
    return {level,seed,board:legacyBoard};
};
// Only unattempted campaign routes receive geometry v2. Stable choices
// are derived solely from the existing per-country salt and route identity.
const campaignBoard=(id,stage,data)=>{
    const old=legacyCampaignBoard(id,stage,data);
    if(data?.geometryVersion!==2||stage<(data.legacyGeometryCounts?.[id]||0)||old.level<4)return old;
    const random=seededRandom(old.seed^0xa13f9b07),choice=seededRandom(old.seed^0x81d0bfa1);
    const variant={shape:choice()<.6?'stepped':'rectangular',loop:choice()<.34};
    const {board:reference,level,seed}=old;
    const expectedOperation=campaignOperationKind(id,stage);
    // Preserve the established click target and availability of mandatory
    // regional tasks; bound retries. Rare mismatches fall back to old geometry
    // but still offer the selected forward-only detour where safe.
    for(let i=0;i<64;i++){
        const board=generateLevel(level,random,variant);
        if(board.m!==reference.m||!board.detour)continue;
        const expanded=campaignLoopBoard(board),task=campaignOperation(expanded,id,stage);
        if(expectedOperation&&!task)continue;
        if(!campaignScoreReference(expanded,timetable(level,'normal').limit,{mountain:['mountain','dolny-slask','bieszczady'].includes(id),operation:task}))continue;
        return {level,seed,board};
    }
    const board={...reference,detour:{...reference.detour,variant:variant.loop?'loop':'branch',shape:'rectangular'}};
    const task=campaignOperation(campaignLoopBoard(board),id,stage);
    return expectedOperation&&!task?old:{level,seed,board};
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
function createCampaignProgress(saved,workshopVersion=3,geometryVersion=2){
    const data={version:1,locomotiveUnlockVersion:2,retainedLocomotives:[],routes:{},last:null,skin:'classic',upgrades:[],equipment:{},layoutSeed:validLayoutSeed(saved?.layoutSeed)&&saved.version===1?saved.layoutSeed:randomLayoutSeed(),legacyRouteCounts:{}};
    if(workshopVersion>=2)data.workshopVersion=workshopVersion;
    if(workshopVersion===3&&geometryVersion===2){data.geometryVersion=2;data.legacyGeometryCounts={};}
    if(!saved||saved.version!==1)return data;
    for(const c of campaignList){
        const src=saved.routes?.[c.id];
        if(!Array.isArray(src))continue;
        const routes=[];
        for(const v of src.slice(0,c.tiers.length)){
            if(!v||!Number.isInteger(v.stars)||v.stars<1||v.stars>3)break;
            const points=Number.isSafeInteger(v.points)&&v.points>=0?v.points:0;
            const route={stars:v.stars,points};
            // Missing reward is historical: 20 units already earned. Never
            // reinterpret legacy points under the new, higher scoring scale.
            if(workshopVersion===3&&saved.workshopVersion===3&&Number.isInteger(v.reward)&&v.reward>=15&&v.reward<=25&&v.reward!==20)route.reward=v.reward;
            routes.push(route);
        }
        data.routes[c.id]=routes;
    }
    // Old goals were implicit in routes/stars; capture entitlements exactly
    // once, before validating selected locomotives and paid workshop items.
    const prior=saved.locomotiveUnlockVersion===2
        ? (Array.isArray(saved.retainedLocomotives)?saved.retainedLocomotives:[])
        : locomotiveCollection.map(m=>m.id);
    data.retainedLocomotives=locomotiveCollection.filter(m=>prior.includes(m.id)&&legacyLocomotiveUnlocked(m,data)).map(m=>m.id);
    const last=saved.last;
    if(last?.id==='classic')data.last={id:'classic',stage:Number.isInteger(last.stage)?Math.max(0,Math.min(19,last.stage)):0};
    else if(campaignById(last?.id)&&campaignAvailable(data,last.id))data.last={id:last.id,stage:Number.isInteger(last.stage)?Math.max(0,Math.min(campaignUnlocked(data,last.id),last.stage)):0};
    else if(campaignById(last?.id))data.last=campaignResume(data);
    for(const c of campaignList){
        if(validLayoutSeed(saved.layoutSeed)){
            const old=saved.legacyRouteCounts?.[c.id];
            // Legacy counts are bounded; malformed counts cannot change a
            // route's unlock state or unlock anything else in the save.
            if(Number.isInteger(old)&&old>0&&old<=c.tiers.length)data.legacyRouteCounts[c.id]=old;
        }else{
            // v1 saves did not track attempted levels separately. Preserve the
            // completed routes AND each already-unlocked frontier, since the
            // player may have attempted it then switched to classic or another
            // completed campaign. Further locked routes can use the new salt.
            const count=campaignUnlocked(data,c.id)+1;
            if(count>0)data.legacyRouteCounts[c.id]=count;
        }
    }
    if(data.geometryVersion===2)for(const c of campaignList){
        // Prior versions did not track attempted routes. Freeze every
        // completed level plus its available frontier, even if never played.
        const count=saved.geometryVersion===2?saved.legacyGeometryCounts?.[c.id]:campaignUnlocked(data,c.id)+1;
        if(Number.isInteger(count)&&count>0&&count<=c.tiers.length)data.legacyGeometryCounts[c.id]=count;
    }
    if(campaignSkins.some(k=>k.id===saved.skin&&k.unlocked(data)))data.skin=saved.skin;
    data.upgrades=normalizeWorkshopPurchases(saved.upgrades,data);
    data.equipment=normalizeWorkshopEquipment(saved.equipment,data);
    retireGenericSelection(data);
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
// Normalize the base points against the tier's board and a normal-speed
// planning budget. Equipment points never multiply currency. A completed
// route grants 15–25 units plus five per best star: improving a record only
// pays the difference, even after changing difficulty or equipment.
function campaignScoreReward(tier,score){
    if(!levels[tier]||!Number.isFinite(score)||score<0)return 15;
    const {w,h,trains}=levels[tier];
    const benchmark=600+10*(w+h)*trains+4*timetable(tier,'normal').limit+(tier>=6?150:0)+(tier>=13?100:0);
    return 15+Math.max(0,Math.min(10,Math.floor((score/benchmark-.5)*10/.5)));
}
const campaignRouteReward=r=>r?Number.isInteger(r.reward)?r.reward:20:0;
function awardCampaign(data,id,stage,stars,points,economyScore){
    const c=campaignById(id);
    if(!c||!campaignAvailable(data,id)||!Number.isInteger(stage)||stage<0||stage>campaignUnlocked(data,id)||!Number.isInteger(stars)||stars<1||stars>3||!Number.isSafeInteger(points)||points<0)return null;
    const routes=(data.routes[id]??=[]),before=routes[stage];
    let gains=!before||stars>before.stars||points>before.points;
    const newRecord=points>(before?.points||0);
    const previousSkin=new Set(locomotiveCollection.filter(k=>locomotiveProgress(k,data).unlocked).map(k=>k.id));
    routes[stage]={stars:Math.max(stars,before?.stars||0),points:Math.max(points,before?.points||0)};
    if(data.workshopVersion===3){
        const earned=Math.max(campaignRouteReward(before),economyScore===undefined?20:campaignScoreReward(c.tiers[stage],economyScore));
        if(earned!==20)routes[stage].reward=earned;
        gains=gains||earned>campaignRouteReward(before);
    }
    data.last={id,stage:Math.min(Math.max(stage+1,routes.length),campaignUnlocked(data,id))};
    const unlocks=locomotiveCollection.filter(k=>locomotiveProgress(k,data).unlocked&&!previousSkin.has(k.id)).map(k=>k.id);
    retireGenericSelection(data);
    return {newRecord,gains,unlocks,routeGain:campaignRouteReward(routes[stage])-campaignRouteReward(before),starGain:5*(routes[stage].stars-(before?.stars||0)),completedCampaign:routes.length===c.tiers.length&&!before};
}
function loadCampaignProgress(){
    try{return createCampaignProgress(JSON.parse(localStorage.getItem(campaignStorageKey())))}catch{return createCampaignProgress(null)}
}
function saveCampaignProgress(data){
    try{localStorage.setItem(campaignStorageKey(),JSON.stringify(data));if(typeof window!=='undefined')window.SwitchyardOnline?.campaignChanged?.();return true}catch{return false}
}

// Currency is earned from best route achievements, not replayable score events.
// Purchases and bounded route rewards live in the same versioned country save.
const workshopUpgrades=Object.freeze([
    {id:'precision',name:'Precyzyjny rozjazd',description:'Premia za pierwszy poprawny przejazd każdego składu przez rozjazd: +10 / 20 / 30%.',legacyCosts:Object.freeze([20,35,55]),costs:Object.freeze([45,90,150])},
    {id:'switchman',name:'Automatyczny nastawniczy',description:'Ustaw najbliższy dostępny błędny rozjazd dla wybranego składu. 1 / 2 / 3 użycia na trasę.',legacyCosts:Object.freeze([35,55,80]),costs:Object.freeze([65,125,200])},
    {id:'brake',name:'Hamulec awaryjny',description:'Zatrzymaj wybrany skład na 3 sekundy jazdy. Pozostałe jadą dalej. 1 / 2 / 3 użycia na trasę.',legacyCosts:Object.freeze([30,45,65]),costs:Object.freeze([55,105,175])},
    {id:'warning',name:'Sygnał ostrzegawczy',description:'Podświetl błędy w najbliższych 2 / 4 / 6 polach trasy na 4 sekundy gry. Jedno użycie na trasę.',legacyCosts:Object.freeze([20,35,50]),costs:Object.freeze([40,80,140])},
    {id:'departure',name:'Lepszy rozruch',description:'Dodatkowe 3 / 6 / 10 sekund na ustawienie torów przed odjazdem.',legacyCosts:Object.freeze([15,30,45]),costs:Object.freeze([40,75,125])},
    {id:'undo',name:'Cofnięcie obrotu',description:'Cofnij ostatni ręczny obrót toru, jeśli żaden skład jeszcze na niego nie wjechał. 1 / 2 / 3 użycia; cofnięcie liczy się jako ruch.',legacyCosts:Object.freeze([20,35,55]),costs:Object.freeze([45,90,150])},
    {id:'shield',name:'Tarcza bezpieczeństwa',description:'Zatrzymaj automatycznie skład przed naprawialnym niepołączonym torem. Ruszy po poprawce. 1 / 2 / 3 użycia. Nie chroni przed kolizją ani zamkniętym mostem.',legacyCosts:Object.freeze([35,55,80]),costs:Object.freeze([65,125,200])},
    {id:'freight',name:'Premia towarowa',description:'W Porcie lub na Pomorzu Zachodnim dostarcz ładunki dowolną lokomotywą. +10 / 20 / 30% punktów za pola każdego dostarczonego składu.',legacyCosts:Object.freeze([25,40,65]),costs:Object.freeze([55,105,175])},
    {id:'perfect',name:'Mistrz przejazdu',description:'Za ukończoną trasę z trzema gwiazdkami bez użycia zdolności aktywnych lub tarczy: +10 / 20 / 30% podstawowych punktów trasy.',legacyCosts:Object.freeze([25,45,65]),costs:Object.freeze([50,100,170])}
].map(Object.freeze));
// Use explicit historically freight-capable models, including the separately
// developed catalogue expansion. A skin's traction alone does not imply cargo.
const workshopFreightModels=new Set(['ty2','et22','dragon','ty51','et21','st44','gb-9f','gb-class66','gb-8f','gb-class92','gb-class99','us-bigboy','us-sd40','us-es44','us-up428','us-it1565','us-et44']);
const workshopSupports=(skin,id)=>id!=='freight'||workshopFreightModels.has(skin);
function workshopEarned(data){
    return campaignList.reduce((sum,c)=>sum+campaignRoutes(data,c.id).reduce((n,r)=>n+campaignRouteReward(r)+5*r.stars,0),0);
}
// Keep each validated historical purchase at its original paid price. Shared
// ownership grants the strongest rank already bought in a country to every
// locomotive, without refunding or charging any historic purchase again.
const sharedWorkshopSkin='shared';
function normalizeWorkshopPurchases(raw,data){
    const valid=[],ranks=new Map(),best=new Map();let remaining=workshopEarned(data);
    if(!Array.isArray(raw))return valid;
    // Legacy records retain per-model rank continuity and unlock checks.
    for(const entry of raw){
        const skin=campaignSkins.find(s=>s.id===entry?.skin);
        const upgrade=workshopUpgrades.find(u=>u.id===entry?.id);
        const key=skin?.id+':'+upgrade?.id,rank=(ranks.get(key)||0)+1;
        const priceVersion=entry?.priceVersion===undefined?1:entry.priceVersion;
        const expected=priceVersion===1?upgrade?.legacyCosts[rank-1]:priceVersion===2?upgrade?.costs[rank-1]:undefined;
        if(!skin?.unlocked(data)||!upgrade||!workshopSupports(skin.id,upgrade.id)||rank>3||entry.rank!==rank||!Number.isInteger(expected)||entry.cost!==expected||remaining<entry.cost)continue;
        ranks.set(key,rank);best.set(upgrade.id,Math.max(rank,best.get(upgrade.id)||0));remaining-=entry.cost;
        valid.push({skin:skin.id,id:upgrade.id,rank,cost:entry.cost,priceVersion});
    }
    if(!(data.workshopVersion>=2))return valid;
    // A shared record is a purchase independent of a particular model. A
    // concurrent older device may have bought a matching legacy rank; keep
    // both actual paid entries. No extra rank or refund is synthesized.
    const sharedRanks=new Set();
    for(const entry of raw){
        if(entry?.skin!==sharedWorkshopSkin)continue;
        const upgrade=workshopUpgrades.find(u=>u.id===entry.id);
        const rank=entry.rank,key=entry.id+':'+rank,previous=best.get(entry.id)||0;
        if(!upgrade||!Number.isInteger(rank)||rank<1||rank>3||rank>previous+1||entry.priceVersion!==2||entry.cost!==upgrade.costs[rank-1]||remaining<entry.cost||sharedRanks.has(key))continue;
        sharedRanks.add(key);best.set(entry.id,Math.max(previous,rank));remaining-=entry.cost;
        valid.push({skin:sharedWorkshopSkin,id:entry.id,rank,cost:entry.cost,priceVersion:2});
    }
    return valid;
}
function workshopBalance(data){
    return workshopEarned(data)-normalizeWorkshopPurchases(data.upgrades,data).reduce((sum,p)=>sum+p.cost,0);
}
function workshopRanks(data,skin){
    const ranks={};
    for(const p of normalizeWorkshopPurchases(data.upgrades,data)){
        if(data.workshopVersion>=2||p.skin===skin)ranks[p.id]=Math.max(ranks[p.id]||0,p.rank);
    }
    return ranks;
}
function workshopOwned(data,skin){return Object.keys(workshopRanks(data,skin))}
function normalizeWorkshopEquipment(raw,data){
    const equipped={};
    for(const model of campaignSkins.filter(s=>s.unlocked(data))){
        const entries=raw?.[model.id];
        if(Array.isArray(entries))equipped[model.id]=validWorkshopEquipment(entries,workshopRanks(data,model.id),model.id);
    }
    return equipped;
}
function validWorkshopEquipment(entries,ranks,skin){
    return Array.isArray(entries)?[...new Set(entries.filter(id=>Object.hasOwn(ranks,id)&&(skin===undefined||workshopSupports(skin,id))))].slice(0,3):[];
}
function workshopEquipment(data,skin){
    // Equipment metadata is retained only for old-client compatibility. The
    // current game activates every country purchase at its strongest rank.
    if(!campaignSkins.some(model=>model.id===skin&&model.unlocked(data)))return [];
    const ranks=workshopRanks(data,skin);
    return workshopUpgrades.filter(u=>Object.hasOwn(ranks,u.id)).map(u=>u.id);
}
function legacyWorkshopEquip(data,skin,id){
    const model=campaignSkins.find(s=>s.id===skin);
    if(!model?.unlocked(data)||!workshopSupports(skin,id)||!workshopOwned(data,skin).includes(id))return null;
    const equipment=normalizeWorkshopEquipment(data.equipment,data),list=equipment[skin]||[];
    if(!list.includes(id)&&list.length===3)return null;
    equipment[skin]=list.includes(id)?list.filter(x=>x!==id):[...list,id];
    return {...data,equipment};
}
function workshopPurchase(data,skin,id){
    const model=campaignSkins.find(s=>s.id===skin),upgrade=workshopUpgrades.find(u=>u.id===id);
    const shared=data.workshopVersion>=2;
    const rank=(workshopRanks(data,skin)[id]||0)+1,cost=upgrade?.costs[rank-1];
    if(!model?.unlocked(data)||!upgrade||(!shared&&!workshopSupports(skin,id))||rank>3||workshopBalance(data)<cost)return null;
    const next={...data,upgrades:[...normalizeWorkshopPurchases(data.upgrades,data),{skin:shared?sharedWorkshopSkin:skin,id,rank,cost,priceVersion:2}]};
    // Keep the previous wire-format metadata compatible for an older app.
    // Modern play does not read or enforce these legacy mounting slots.
    if(rank===1&&workshopSupports(skin,id)&&validWorkshopEquipment(data.equipment?.[skin],workshopRanks(data,skin),skin).length<3)return legacyWorkshopEquip(next,skin,id);
    return next;
}
// Generic paint jobs are retired. Once a real model is available, choose
// the first earned real locomotive and keep any compatible fitted modules.
function retireGenericSelection(data){
    if(!(data.workshopVersion>=2)||locomotiveById(data.skin))return;
    const model=locomotiveCollection.find(m=>locomotiveProgress(m,data).unlocked);
    if(!model)return;
    const old=data.skin;
    data.skin=model.id;
    if(!Object.hasOwn(data.equipment,model.id)){
        const fitted=validWorkshopEquipment(data.equipment?.[old],workshopRanks(data,model.id),model.id);
        if(fitted.length)data.equipment[model.id]=fitted;
    }
}
// Synchronous, isolated country context for validating and merging saves from
// the other maps without changing the player's selected country or UI.
function withCampaignCountry(country,fn){
    const prior=gameCountry;
    if(!countryById(country))throw Error('Unknown country');
    try{gameCountry=country;selectLocomotiveCountry(country);campaignList=campaignsForCountry(country);campaignSkins=makeCampaignSkins();return fn();}
    finally{gameCountry=prior;selectLocomotiveCountry(prior);campaignList=campaignsForCountry(prior);campaignSkins=makeCampaignSkins();}
}
function cloudNormalizeCampaign(country,save,workshopVersion=3){return withCampaignCountry(country,()=>createCampaignProgress(save,workshopVersion));}
function cloudCampaignEmpty(data){return !data||(!Object.values(data.routes||{}).some(r=>r.length)&&!data.upgrades?.length&&!data.retainedLocomotives?.length);}
function mergeCloudCampaign(country,local,remote){return withCampaignCountry(country,()=>{
    const a=createCampaignProgress(local),b=createCampaignProgress(remote);
    if(JSON.stringify(a)===JSON.stringify(b))return a;
    if(cloudCampaignEmpty(a))return b;
    if(cloudCampaignEmpty(b))return a;
    // Never attach achievements to a different seed or legacy board.
    if(a.layoutSeed!==b.layoutSeed||JSON.stringify(a.legacyRouteCounts)!==JSON.stringify(b.legacyRouteCounts)||JSON.stringify(a.legacyGeometryCounts)!==JSON.stringify(b.legacyGeometryCounts))return null;
    const routes={};
    for(const c of campaignList){
        const x=campaignRoutes(a,c.id),y=campaignRoutes(b,c.id);
        if(x.length||y.length)routes[c.id]=Array.from({length:Math.max(x.length,y.length)},(_,i)=>{
            const route={stars:Math.max(x[i]?.stars||0,y[i]?.stars||0),points:Math.max(x[i]?.points||0,y[i]?.points||0)};
            const reward=Math.max(campaignRouteReward(x[i]),campaignRouteReward(y[i]));
            if(reward!==20)route.reward=reward;
            return route;
        });
    }
    const purchases=new Map();
    for(const p of [...a.upgrades,...b.upgrades]){
        const key=p.skin+':'+p.id+':'+p.rank,old=purchases.get(key);
        if(old&&(old.cost!==p.cost||old.priceVersion!==p.priceVersion))return null;
        if(!old)purchases.set(key,p);
    }
    const upgrades=[...purchases.values()];
    const candidate={...a,routes,upgrades,equipment:{...b.equipment,...a.equipment},retainedLocomotives:[...new Set([...a.retainedLocomotives,...b.retainedLocomotives])]};
    const normalized=createCampaignProgress(candidate);
    // Do not silently drop a purchase or allow double-spending the same gold.
    if(normalized.upgrades.length!==upgrades.length)return null;
    return normalized;
});}
