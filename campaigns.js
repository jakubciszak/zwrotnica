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
    "route": "Poznań → Wolsztyn → Leszno · Poznań → Gniezno",
    "fact": "Gniezno przypomina o pierwszych Piastach, a Wolsztyn zachowuje dziedzictwo kolei parowej w zabytkowej parowozowni."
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
// Preserve the original three GB regions, their IDs, tiers and seeds. Only
// appended regions use the expanded itinerary; USA is unchanged.
const britishNewCampaigns=Object.freeze([
  {
    "id": "gb-cornwall",
    "name": "Kornwalia",
    "description": "Po nadmorskiej linii prowadź składy przez rozjazdy i zamykaj rogatki.",
    "icon": "≈",
    "tiers": [
      2,
      3,
      4,
      5,
      7,
      9,
      10,
      13
    ],
    "seed": 332475771,
    "theme": "coast"
  },
  {
    "id": "gb-wales",
    "name": "Dolina Taff i Walia",
    "description": "Obsługuj stacje pasażerskie w dawnym przemysłowym sercu południowej Walii.",
    "icon": "▲",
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
    "seed": 2206281901,
    "theme": "hills"
  },
  {
    "id": "gb-yorkshire",
    "name": "Yorkshire i wybrzeże",
    "description": "Połącz historyczny York z wybrzeżem: ustawiaj rozjazdy i obsługuj rogatki.",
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
    "seed": 1253959089,
    "theme": "fields"
  },
  {
    "id": "gb-peak",
    "name": "Peak District",
    "description": "Wśród wrzosowisk pokonuj obowiązkowe objazdy i zatrzymuj się po pasażerów.",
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
    "seed": 2105158572,
    "theme": "hills"
  },
  {
    "id": "gb-east-anglia",
    "name": "Norfolk i Anglia Wschodnia",
    "description": "Nad wodami Norfolk Broads pilnuj rozjazdów i rogatek.",
    "icon": "≈",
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
    "seed": 568266947,
    "theme": "lake"
  },
  {
    "id": "gb-devon",
    "name": "Devon i Riviera Angielska",
    "description": "Prowadź kilka składów nad morzem, obsługuj przystanki i uważaj na rozjazdy.",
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
    "seed": 1839472755,
    "theme": "coast"
  },
  {
    "id": "gb-lake-district",
    "name": "Lake District i Kumbria",
    "description": "Wśród jezior i wzgórz odkrywaj objazdy oraz obsługuj pasażerów.",
    "icon": "≈",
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
    "seed": 3010571410,
    "theme": "lake"
  },
  {
    "id": "gb-lowlands",
    "name": "Szkockie Lowlands",
    "description": "Zostań dyspozytorem środkowej Szkocji: wypuszczaj składy ręcznie i obsługuj terminal kontenerowy.",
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
    "seed": 2260216540,
    "theme": "industry"
  }
].map(c=>Object.freeze({...c,tiers:Object.freeze(c.tiers)})));
const britishRegionDetails=Object.freeze({
  "city": {
    "region": "Londyn i Tamiza",
    "fact": "Londyn jest stolicą Wielkiej Brytanii; szybką koleją dojeżdżamy do hrabstwa Kent."
  },
  "mountain": {
    "region": "Szkockie Highlands",
    "fact": "West Highland Line prowadzi wśród wrzosowisk i szkockich jezior."
  },
  "port": {
    "region": "Liverpool i Mersey",
    "fact": "Kolej Wirral Line przekracza rzekę Mersey w tunelu."
  },
  "gb-cornwall": {
    "region": "Kornwalia",
    "fact": "W St Erth od głównej linii Kornwalii odgałęzia się krótka kolej do St Ives. Trasa przecina tereny nad zatoką i prowadzi przez Carbis Bay."
  },
  "gb-wales": {
    "region": "Dolina Taff i Walia",
    "fact": "Sieć Valley Lines łączy Cardiff z miastami doliny Taff, w tym Pontypridd i Merthyr Tydfil. Tory przypominają o przemysłowej historii dolin południowej Walii."
  },
  "gb-yorkshire": {
    "region": "Yorkshire i wybrzeże",
    "fact": "York jest ważnym węzłem wschodniej Anglii. Na trasie ku Morzu Północnemu pociągi zatrzymują się w Malton i Seamer, zanim dotrą do Scarborough."
  },
  "gb-peak": {
    "region": "Peak District",
    "fact": "Hope Valley Line między Sheffield i Manchesterem dociera do Grindleford, Hathersage, Bamford, Hope i Edale. To prawdziwa kolejowa brama do Peak District."
  },
  "gb-east-anglia": {
    "region": "Norfolk i Anglia Wschodnia",
    "fact": "Bittern Line prowadzi z Norwich przez Norfolk Broads do Cromer i Sheringham. W Hoveton & Wroxham można przesiąść się do wąskotorowej Bure Valley Railway."
  },
  "gb-devon": {
    "region": "Devon i Riviera Angielska",
    "fact": "Brunel wybrał nadmorski przebieg kolei między Exeter i Newton Abbot. W Dawlish i Teignmouth tory biegną przy klifach i falochronach."
  },
  "gb-lake-district": {
    "region": "Lake District i Kumbria",
    "fact": "Lakes Line odgałęzia się od głównej magistrali w Oxenholme i prowadzi przez Kendal, Burneside oraz Staveley do Windermere, bramy do Lake District."
  },
  "gb-lowlands": {
    "region": "Szkockie Lowlands",
    "fact": "Magistrala przez Falkirk High łączy Edinburgh Waverley i Glasgow Queen Street przez Haymarket, Linlithgow, Polmont i Croy. To jeden z głównych korytarzy środkowej Szkocji."
  }
});
function newBritishRegion(id){return gameCountry==='gb'&&britishNewCampaigns.some(c=>c.id===id)}
function campaignExistsInEarlierSave(saved,c){
    // A pre-expansion UK save never attempted an appended region; do not
    // freeze that region's newly unlocked frontier as legacy geometry.
    return !newBritishRegion(c.id)||Array.isArray(saved.routes?.[c.id])&&saved.routes[c.id].length>0||saved.last?.id===c.id||
        ['legacyRouteCounts','legacyGeometryCounts','legacyJunctionCounts'].some(k=>Object.hasOwn(saved[k]||{},c.id));
}
function junctionRegionEligible(id){
    const i=campaignList.findIndex(c=>c.id===id);
    const originalBritish=gameCountry==='gb'&&i>=0&&i<originalCampaigns.length;
    return i>=0&&i>=Math.floor((originalBritish?originalCampaigns.length:campaignList.length)/2);
}
function regionalMountainMission(id){return ['mountain','dolny-slask','bieszczady','gb-peak','gb-lake-district'].includes(id)}
function campaignsForCountry(id){
    const c=countryById(id);
    if(id==='pl')return polishCampaigns;
    const base=originalCampaigns.map((campaign,i)=>Object.freeze({...campaign,seed:c.seeds[i]}));
    return Object.freeze(id==='gb'?[...base,...britishNewCampaigns]:base);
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
    const regionIndex=campaignList.findIndex(c=>c.id===id);
    // Geometry v3 inserts new exercises into later, not yet attempted stages.
    // The existing authored levels, scoring records and unlocked frontier survive.
    if(data?.geometryVersion===3&&!(id==='wielkopolska'&&stage===5)&&junctionRegionEligible(id)&&stage>=4&&old.level>=10&&stage>=(data.legacyJunctionCounts?.[id]||0)&&(stage===7||(stage+regionIndex)%2===0)){
        const rand=seededRandom(old.seed^0xf4b095cb),types=levels[old.level].trains===3?['common','separate','mixed']:['common','separate'];
        const variant=types[Math.floor(rand()*types.length)];
        for(let i=0;i<32;i++){
            const board=generateJunctionLevel(old.level,rand,variant);
            if(!board)continue;
            const task=campaignOperation(board,id,stage);
            if(campaignOperationKind(id,stage)&&!task)continue;
            if(campaignScoreReference(board,timetable(old.level,'normal').limit,{operation:task}))return {...old,board};
        }
    }
    if(![2,3].includes(data?.geometryVersion)||stage<(data.legacyGeometryCounts?.[id]||0)||old.level<4)return old;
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
        if(!campaignScoreReference(expanded,timetable(level,'normal').limit,{mountain:regionalMountainMission(id),operation:task}))continue;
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
function createCampaignProgress(saved,workshopVersion=3,geometryVersion=saved?.geometryVersion===3?3:2){
    const data={version:1,locomotiveUnlockVersion:2,retainedLocomotives:[],routes:{},last:null,skin:'classic',upgrades:[],equipment:{},layoutSeed:validLayoutSeed(saved?.layoutSeed)&&saved.version===1?saved.layoutSeed:randomLayoutSeed(),legacyRouteCounts:{}};
    if(workshopVersion>=2)data.workshopVersion=workshopVersion;
    if(workshopVersion===3&&[2,3].includes(geometryVersion)){data.geometryVersion=geometryVersion;data.legacyGeometryCounts={};if(geometryVersion===3)data.legacyJunctionCounts={};}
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
            const count=campaignExistsInEarlierSave(saved,c)?campaignUnlocked(data,c.id)+1:0;
            if(count>0)data.legacyRouteCounts[c.id]=count;
        }
    }
    if([2,3].includes(data.geometryVersion))for(const c of campaignList){
        // Prior versions did not track attempted routes. Freeze every
        // completed level plus its available frontier, even if never played.
        const count=[2,3].includes(saved.geometryVersion)?saved.legacyGeometryCounts?.[c.id]:campaignExistsInEarlierSave(saved,c)?campaignUnlocked(data,c.id)+1:0;
        if(Number.isInteger(count)&&count>0&&count<=c.tiers.length)data.legacyGeometryCounts[c.id]=count;
    }
    if(data.geometryVersion===3)for(const c of campaignList){
        const count=saved.geometryVersion===3?saved.legacyJunctionCounts?.[c.id]:campaignExistsInEarlierSave(saved,c)?campaignUnlocked(data,c.id)+1:0;
        if(Number.isInteger(count)&&count>0&&count<=c.tiers.length)data.legacyJunctionCounts[c.id]=count;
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

// Tourist is intentionally local-only. It neither owns rewards nor participates
// in canonical campaign saves/cloud sync; only contiguous completed stages
// and best personal sightseeing scores are persisted, per country.
function createTouristProgress(raw){
    const data={version:1,routes:{},classic:[],last:null,layout:null};
    if(raw?.version!==1)return data;
    function validRecords(entries,max){
        const result=[];
        for(const v of (Array.isArray(entries)?entries:[]).slice(0,max)){
            if(!v||!Number.isInteger(v.stars)||v.stars<1||v.stars>3)break;
            result.push({stars:v.stars,points:Number.isSafeInteger(v.points)&&v.points>=0?v.points:0});
        }
        return result;
    }
    for(const c of campaignList)data.routes[c.id]=validRecords(raw.routes?.[c.id],c.tiers.length);
    data.classic=validRecords(raw.classic,levels.length);
    if(validLayoutSeed(raw.layout?.layoutSeed)){
        const layout=raw.layout,counts=key=>Object.fromEntries(campaignList.filter(c=>Number.isInteger(layout[key]?.[c.id])&&layout[key][c.id]>0&&layout[key][c.id]<=c.tiers.length).map(c=>[c.id,layout[key][c.id]]));
        data.layout={layoutSeed:layout.layoutSeed,legacyRouteCounts:counts('legacyRouteCounts'),geometryVersion:[2,3].includes(layout.geometryVersion)?layout.geometryVersion:1,legacyGeometryCounts:counts('legacyGeometryCounts'),...(layout.geometryVersion===3?{legacyJunctionCounts:counts('legacyJunctionCounts')}:{})};
    }
    const last=raw.last,c=campaignById(last?.id);
    if(last?.id==='classic'||c){
        const max=last.id==='classic'?Math.min(levels.length-1,data.classic.length):Math.min(c.tiers.length-1,data.routes[c.id].length);
        data.last={id:last.id,stage:Number.isInteger(last.stage)?Math.max(0,Math.min(max,last.stage)):0};
    }
    return data;
}
const touristStorageKey=()=> 'switchyard:tourist:v1:'+gameCountry;
function loadTouristProgress(){
    try{return createTouristProgress(JSON.parse(localStorage.getItem(touristStorageKey())))}catch{return createTouristProgress(null)}
}
function saveTouristProgress(data){
    try{localStorage.setItem(touristStorageKey(),JSON.stringify(data));return true}catch{return false}
}
function awardTourist(data,id,stage,stars,points){
    const c=campaignById(id),max=id==='classic'?levels.length:c?.tiers.length;
    if(!max)return null;
    const routes=id==='classic'?data.classic:(data.routes[id]??=[]);
    if(!max||!Number.isInteger(stage)||stage<0||stage>=max||stage>routes.length||!Number.isInteger(stars)||stars<1||stars>3||!Number.isSafeInteger(points)||points<0)return null;
    const previous=routes[stage],newRecord=!previous||points>previous.points;
    routes[stage]={stars:Math.max(previous?.stars||0,stars),points:Math.max(previous?.points||0,points)};
    data.last={id,stage:Math.min(max-1,Math.max(stage,routes.length))};
    return {newRecord};
}
// Currency is earned from best route achievements, not replayable score events.
// Purchases and bounded route rewards live in the same versioned country save.
const workshopUpgrades=Object.freeze([
    {id:'precision',name:'Precyzyjny rozjazd',description:'Premia za pierwszy poprawny przejazd każdego składu przez rozjazd: +10 / 20 / 30%.',legacyCosts:Object.freeze([20,35,55]),costs:Object.freeze([45,90,150])},
    {id:'switchman',name:'Automatyczny nastawniczy',description:'Przed nadjeżdżającym składem automatycznie poprawia błędny wolny rozjazd, nie zmieniając wybranych objazdów ani pętli. 1 / 2 / 3 użycia na trasę.',legacyCosts:Object.freeze([35,55,80]),costs:Object.freeze([65,125,200])},
    {id:'brake',name:'Hamulec awaryjny',description:'Automatycznie zatrzymuje skład na 3 sekundy przed zajętym lub błędnie połączonym torem, jeśli inne zabezpieczenie nie pomoże. Pozostałe jadą dalej. 1 / 2 / 3 użycia.',legacyCosts:Object.freeze([30,45,65]),costs:Object.freeze([55,105,175])},
    {id:'warning',name:'Sygnał ostrzegawczy',description:'Automatycznie podświetla błędy w najbliższych 2 / 4 / 6 polach trasy jadącego składu przez 4 sekundy gry. Jedno użycie na trasę.',legacyCosts:Object.freeze([20,35,50]),costs:Object.freeze([40,80,140])},
    {id:'departure',name:'Lepszy rozruch',description:'Dodatkowe 3 / 6 / 10 sekund na ustawienie torów przed odjazdem.',legacyCosts:Object.freeze([15,30,45]),costs:Object.freeze([40,75,125])},
    {id:'undo',name:'Cofnięcie obrotu',description:'Automatycznie cofa ostatni błędny ręczny obrót, gdy nadjeżdża skład, jeśli poprzednie ustawienie było właściwe. 1 / 2 / 3 użycia.',legacyCosts:Object.freeze([20,35,55]),costs:Object.freeze([45,90,150])},
    {id:'shield',name:'Tarcza bezpieczeństwa',description:'Zatrzymaj automatycznie skład przed naprawialnym niepołączonym torem. Ruszy po poprawce. 1 / 2 / 3 użycia. Nie chroni przed kolizją ani zamkniętym mostem.',legacyCosts:Object.freeze([35,55,80]),costs:Object.freeze([65,125,200])},
    {id:'freight',name:'Premia towarowa',description:'W Porcie lub na Pomorzu Zachodnim dostarcz ładunki dowolną lokomotywą. +10 / 20 / 30% punktów za pola każdego dostarczonego składu.',legacyCosts:Object.freeze([25,40,65]),costs:Object.freeze([55,105,175])},
    {id:'perfect',name:'Mistrz przejazdu',description:'Za ukończoną trasę z trzema gwiazdkami bez zadziałania zabezpieczeń i sygnału ostrzegawczego: +10 / 20 / 30% podstawowych punktów trasy.',legacyCosts:Object.freeze([25,45,65]),costs:Object.freeze([50,100,170])}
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
function cloudNormalizeCampaign(country,save,workshopVersion=3,geometryVersion=save?.geometryVersion===3?3:2){return withCampaignCountry(country,()=>createCampaignProgress(save,workshopVersion,geometryVersion));}
function cloudCampaignEmpty(data){return !data||(!Object.values(data.routes||{}).some(r=>r.length)&&!data.upgrades?.length&&!data.retainedLocomotives?.length);}
function mergeCloudCampaign(country,local,remote){return withCampaignCountry(country,()=>{
    const a=createCampaignProgress(local),b=createCampaignProgress(remote);
    if(JSON.stringify(a)===JSON.stringify(b))return a;
    if(cloudCampaignEmpty(a))return b;
    if(cloudCampaignEmpty(b))return a;
    // Never attach achievements to a different seed or legacy board.
    if(a.layoutSeed!==b.layoutSeed||a.geometryVersion!==b.geometryVersion||JSON.stringify(a.legacyJunctionCounts)!==JSON.stringify(b.legacyJunctionCounts)||JSON.stringify(a.legacyRouteCounts)!==JSON.stringify(b.legacyRouteCounts)||JSON.stringify(a.legacyGeometryCounts)!==JSON.stringify(b.legacyGeometryCounts))return null;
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

// Geographic context only. Each row is an explicitly selected origin and
// one destination per train, on a documented real railway corridor. The
// route IDs, stages, puzzle generator and saves above remain unchanged.
// Railway stops use their official names; these are not timetables or claims
// of current direct passenger service. Sources describe the physical routes.
const wolsztynRailway=Object.freeze({
    line:['Korytarz linii 357 · Poznań–Wolsztyn','Line 357 corridor · Poznań–Wolsztyn'],
    fact:['W Wolsztynie w 1907 r. ukończono parowozownię z czterostanowiskową halą, wieżą wodną i obrotnicą o średnicy 16,2 m. Po 1909 r. halę powiększono do ośmiu stanowisk. Parowozownia chroni dziedzictwo techniki parowej, a szlak do Poznania prowadzi przez Grodzisk Wielkopolski.','Wolsztyn’s steam depot was completed in 1907 with a four-bay engine shed, water tower and a 16.2-metre turntable. The shed was expanded to eight bays after 1909. The depot preserves steam railway heritage; the railway towards Poznań passes through Grodzisk Wielkopolski.'],
    sources:[['Koleje Wielkopolskie — PKM 3 Poznań–Wolsztyn','https://koleje-wielkopolskie.com.pl/dla-pasazera/nasze-trasy/'],['PKP PLK — linia 357 Poznań–Wolsztyn','https://www.plk-sa.pl/o-nas/dla-mediow/informacja-prasowa/od-niedzieli-pociagi-znow-pojada-z-poznania-do-wolsztyna/'],['Parowozownia Wolsztyn — historia','https://parowozowniawolsztyn.pl/?page_id=2201']]
});
const wolsztynLesznoRailway=Object.freeze({
    line:['Linia 359 · Wolsztyn–Leszno','Line 359 · Wolsztyn–Leszno'],
    fact:['Dawny dworzec w Lesznie uruchomiono w 1856 r. Przypominał zamek w stylu angielskiego neogotyku, z wieżyczkami i krenelażem. Jego projekt przypisuje się Wilhelmowi Grapowowi, twórcy dworca we Wrocławiu. Rozbudowa z lat 1904–1906 zachowała ten charakter, lecz w trakcie przebudowy w latach 1969–1971 dworzec utracił historyczną fasadę i zamkową bryłę. Nowy, modernistyczny dworzec otwarto 30 października 1971 r. Koleje Wielkopolskie podają, że zachowany dawny herb Leszna umieszczono na budynku z okazji 150-lecia kolei.','The old Leszno railway station opened in 1856. Its turrets and crenellations gave it the look of an English Gothic Revival castle. Its design is attributed to Wilhelm Grapow, architect of Wrocław’s main station. The 1904–1906 expansion retained this character, but reconstruction in 1969–1971 erased the historic facade and castle-like silhouette. The modernist station was inaugurated on 30 October 1971. According to Koleje Wielkopolskie, the surviving city coat of arms from the old station was mounted on the building for the railway’s 150th anniversary.'],
    sources:[['Koleje Wielkopolskie — Leszno–Zbąszynek','https://koleje-wielkopolskie.com.pl/dla-pasazera/nasze-trasy/'],['PKP PLK — wykaz linii kolejowych (linia 359)','https://www.plk-sa.pl/fileadmin/Menu/Nasze_otoczenie/Akty_prawne/Instrukcje/Id/Id-12/Id-12__D-29__Wykaz_Linii_09.2026.pdf#page=97'],['Miasto Leszno — Palcem po Lesznie (s. 3)','https://ngo.leszno.pl/files/53816/Palcem_po_Lesznie_broszura.pdf#page=3'],['Archiwum Państwowe w Lesznie — Rocznik Leszczyński, t. 17 (s. 31)','https://www.archiwum.leszno.pl/new/container/RoczLeszcz-17-v5%201.06.pdf#page=31'],['Koleje Wielkopolskie — historia dworca i herb (s. 15)','https://koleje-wielkopolskie.com.pl/wp-content/uploads/2025/05/593061.pdf#page=15']],
    card:true,
    illustration:Object.freeze({id:'pl-leszno-historic',caption:['Leszno · dawny dworzec przed przebudową 1969–1971 · ilustracja historyczna','Leszno · former station before the 1969–1971 reconstruction · historical illustration']})
});
const realRailwayCorridors=Object.freeze({
    pl:{
        city:{
            line:['Linie 2 i 7 · Mazowsze','Lines 2 and 7 · Mazovia'],
            stations:['Warszawa Centralna','Warszawa Wschodnia','Otwock','Celestynów','Pilawa','Garwolin','Sobolew','Dęblin'],
            routes:[[1,0],[0,2],[2,3],[3,4],[4,5],[5,6],[1,7],[7,0,4]],
            sources:[['PKP PLK — schemat węzła Warszawa','https://www.plk-sa.pl/files/public/user_upload/pdf/Reg_przydzielania_tras/Regulamin_sieci_2025-2026/v.11/Regulamin_sieci_25-26_v11.pdf#page=51'],['PKP PLK — linia 7','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/deblin-komfortowa-stacja-miedzy-lublinem-i-warszawa-3725']],
            fact:['Linia nr 7 prowadzi z Warszawy przez Otwock i Dęblin w kierunku Lublina. Warszawa Centralna łączy się z tą trasą przez Warszawę Wschodnią.','Railway line 7 runs from Warsaw through Otwock and Dęblin towards Lublin. Warsaw Central is connected to that line via Warsaw East.'],card:6
        },
        mountain:{
            line:['Linia 99 · Kolejowa zakopianka','Line 99 · Railway to Zakopane'],
            stations:['Chabówka','Raba Wyżna','Sieniawa','Nowy Targ','Szaflary','Biały Dunajec','Poronin','Zakopane'],
            routes:[[0,1],[1,3],[3,5],[0,6,3],[3,7,5],[0,7,6],[7,0,4],[7,1,3,6]],
            sources:[['PKP PLK — Chabówka–Zakopane','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/wygodniej-z-krakowa-pod-giewont-3361']],
            fact:['Linia kolejowa Chabówka – Zakopane wiedzie przez Nowy Targ i podhalańskie miejscowości u podnóża Tatr.','The railway from Chabówka to Zakopane passes through Nowy Targ and settlements near the Tatra Mountains.'],card:5
        },
        port:{
            line:['Linie 202 i 213 · Półwysep Helski','Lines 202 and 213 · Hel Peninsula'],
            stations:['Gdynia Główna','Gdynia Chylonia','Rumia','Reda','Puck','Władysławowo','Chałupy','Kuźnica (Hel)','Jastarnia','Hel'],
            routes:[[0,3,2],[3,5,4],[5,8,7],[0,9,5],[3,9,6,8],[9,0,4,8],[0,8,5,7],[8,0,3,5]],
            sources:[['POLREGIO — Gdynia–Hel (2025/26)','https://polregio.pl/media/27955/gd2_20251214_20260307.pdf#page=1'],['PKP PLK — linia 213','https://www.plk-sa.pl/files/public/user_upload/pdf/Reg_przydzielania_tras/Regulamin_sieci_2015_2016/04.02.2016/N_ZAL_2.6_20160203114706.pdf#page=54']],
            fact:['Linia 213 biegnie od Redy przez Puck, Władysławowo i nadmorskie miejscowości półwyspu aż do Helu.','Line 213 runs from Reda via Puck, Władysławowo and the coastal settlements of the peninsula to Hel.'],card:5
        },
        mazury:{
            line:['Linie 353 i 38 · Warmia i Mazury','Lines 353 and 38 · Warmia & Masuria'],
            stations:['Olsztyn Główny','Czerwonka','Korsze','Kętrzyn','Sterławki Wielkie','Giżycko','Wydminy','Ełk'],
            routes:[[0,1],[1,2],[2,3],[3,5],[0,5,2],[2,7,5],[7,0,5],[5,7,6]],
            sources:[['PKP PLK — linia 38','https://www.plk-sa.pl/o-nas/dla-mediow/informacja-prasowa/gizycko-pociagi-wracaja-na-tory-do-olsztyna/'],['PKP PLK — trasy modelowe linii 38','https://www.plk-sa.pl/files/public/user_upload/pdf/Trasy_Modelowe/Wykaz_tras_modelowych/21.03.2024/ZALACZNIK_NR_62_do_Procedury_-_zmiana_nr_2_-_10.03.2024.pdf#page=1']],
            fact:['Giżycko i Kętrzyn leżą na linii kolejowej nr 38. Ten odcinek łączy kolejowo Ełk i Korsze, skąd tory prowadzą dalej do Olsztyna.','Giżycko and Kętrzyn are on railway line 38, which links Ełk and Korsze and connects onward to Olsztyn.'],card:5
        },
        podlasie:{
            line:['Linie 32, 52 i 31 · Podlasie','Lines 32, 52 and 31 · Podlasie'],
            stations:['Białystok','Białystok Stadion','Lewickie','Strabla','Bielsk Podlaski','Lewki','Orlanka','Stare Berezowo','Hajnówka','Orzeszkowo','Czeremcha'],
            routes:[[0,3],[3,4],[4,8],[0,4,3],[4,7,6],[8,10,9],[8,0,4],[10,8,4,5]],
            sources:[['PKP PLK — Bielsk Podlaski–Hajnówka','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/po-25-latach-znow-pociagiem-z-bielska-podlaskiego-do-hajnowki-5288'],['PKP PLK — linie 31 i 32','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/wygodniej-pojedziemy-koleja-na-podlasiu-3265'],['PKP PLK — Hajnówka–Czeremcha','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/znow-podroze-pociagiem-z-hajnowki-do-czeremchy-4907']],
            fact:['Odcinek Lewki – Hajnówka po 25-letniej przerwie znów został udostępniony podróżnym w 2021 roku.','Passenger services on the Lewki–Hajnówka section returned in 2021 after a 25-year interruption.'],card:5
        },
        wielkopolska:{
            line:['Korytarz linii 353 · Poznań–Gniezno','Line 353 corridor · Poznań–Gniezno'],
            heading:['Korytarze linii 353, 357 i 359 · Wielkopolska','Lines 353, 357 and 359 corridors · Greater Poland'],
            summary:'Poznań → Wolsztyn → Leszno · Poznań → Gniezno',
            stations:['Poznań Główny','Poznań Garbary','Poznań Wschód','Ligowiec','Kobylnica','Biskupice Wielkopolskie','Promno','Pobiedziska Letnisko','Pobiedziska','Gniezno','Wolsztyn','Leszno','Włoszakowice'],
            routes:[[0,10],[2,4],[4,8],[0,8,4],[0,9,6],[10,11,12],[8,0,4,6],[0,7,3,5]],
            routeDetails:{0:wolsztynRailway,5:wolsztynLesznoRailway},
            sources:[['Koleje Wielkopolskie — trasy i stacje','https://koleje-wielkopolskie.com.pl/dla-pasazera/nasze-trasy/'],['Koleje Wielkopolskie — Poznań–Mogilno (2026)','https://koleje-wielkopolskie.com.pl/wp-content/uploads/2026/09/Poznan-Mogilno-od-25-X-1.pdf#page=2']],
            fact:['Poznań i Gniezno są połączone szlakiem prowadzącym przez Pobiedziska. Linia 353 wyrusza z Poznania Wschodu w kierunku północno-wschodnim.','Poznań and Gniezno are connected by a railway through Pobiedziska. Line 353 heads northeast from Poznań Wschód.'],card:0
        },
        'dolny-slask':{
            line:['Linia 274 · Kolej Sudecka','Line 274 · Sudeten railway corridor'],
            stations:['Wrocław Główny','Wrocław Zachodni','Smolec','Kąty Wrocławskie','Mietków','Jaworzyna Śląska','Wałbrzych Miasto','Wałbrzych Główny','Marciszów','Janowice Wielkie','Jelenia Góra'],
            routes:[[0,3],[3,5],[5,7,6],[0,7,5],[7,10,8],[10,0,5],[0,10,7,9],[10,5,8,6]],
            sources:[['PKP PLK — linia Wrocław–Jelenia Góra','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/jelenia-gora-nowoczesna-stacja-dla-mieszkancow-i-turystow-3417'],['PKP PLK — stacje linii 274','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/klodzko-miasto-kolej-dostepniejsza-dla-podroznych-3776'],['Koleje Dolnośląskie — Wrocław Główny–Jelenia Góra','https://kolejedolnoslaskie.pl/rozklad-jazdy/wroclaw-glowny/jelenia-gora/']],
            fact:['Linia 274 prowadzi z rejonu Wrocławia w Sudety przez Jaworzynę Śląską i Wałbrzych do Jeleniej Góry.','Line 274 connects the Wrocław area with the Sudetes via Jaworzyna Śląska and Wałbrzych to Jelenia Góra.'],card:5
        },
        'gorny-slask':{
            line:['Linia 137 · Górnośląski węzeł kolejowy','Line 137 · Upper Silesian railway corridor'],
            stations:['Katowice','Katowice Załęże','Chorzów Batory','Świętochłowice','Ruda Śląska Chebzie','Zabrze','Gliwice'],
            routes:[[0,2],[0,4,2],[2,5,4],[4,6,5],[6,2,4],[0,6,5,4],[6,0,2,4],[6,1,3,5]],
            sources:[['PKP PLK — Katowice–Gliwice','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/z-gliwic-szybciej-i-wygodniej-do-katowic-i-do-warszawy-2980']],
            fact:['Między Katowicami a Gliwicami tory przebiegają przez Chorzów Batory, Świętochłowice, Rudę Śląską i Zabrze.','Between Katowice and Gliwice, the railway passes through Chorzów Batory, Świętochłowice, Ruda Śląska and Zabrze.'],card:5
        },
        bieszczady:{
            line:['Linia 108 · Karpacki szlak','Line 108 · Carpathian railway corridor'],
            stations:['Jasło','Sanok','Zagórz','Uherce','Ustrzyki Dolne','Krościenko'],
            routes:[[0,1],[1,2],[2,3],[1,4,3],[2,4,3],[4,0,2],[0,5,2,4],[5,1,3,4]],
            sources:[['PKP PLK — linia 108','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/plk-zapewnily-kolejowe-polaczenie-do-przejscia-granicznego-w-kroscienku-6815'],['PKP PLK — Sanok–Ustrzyki Dolne','https://www.plk-sa.pl/o-spolce/biuro-prasowe/informacje-prasowe/szczegoly/wakacyjna-korekta-rozkladu-jazdy-pociagow-7-9754']],
            fact:['Linia 108 łączy miejscowości w karpackich dolinach, m.in. Sanok, Zagórz, Uherce i Ustrzyki Dolne. To historyczny szlak kolejowy prowadzący w stronę granicy.','Line 108 links settlements in the Carpathian valleys, including Sanok, Zagórz, Uherce and Ustrzyki Dolne. It is a historic railway towards the border.'],card:5
        },
        'zachodnie-pomorze':{
            line:['Korytarz linii 401 · Szlak do portu','Line 401 corridor · Railway to the port'],
            stations:['Szczecin Główny','Szczecin Port Centralny','Szczecin Dąbie','Goleniów','Wysoka Kamieńska','Wolin','Międzyzdroje','Świnoujście','Świnoujście Port'],
            routes:[[0,3,2],[3,5,4],[5,7,6],[0,7,3],[0,8,5,7],[8,0,3,6],[5,8,6,7],[7,0,2,5]],
            sources:[['POLREGIO — Szczecin–Świnoujście (2026/27)','https://polregio.pl/media/30543/370-372_20261213_20270313.pdf'],['PKP PLK — linia 401','https://www.plk-sa.pl/o-nas/dla-mediow/informacja-prasowa/kpo-zmienia-polska-kolej-sprawniejsze-polaczenia-z-portami-i-nowe-perspektywy-rozwoju/']],
            fact:['Linia 401 prowadzi od Szczecina Dąbia przez Goleniów i Wolin do Świnoujścia. Jest częścią połączenia kolejowego z portem morskim.','Line 401 runs from Szczecin Dąbie through Goleniów and Wolin to Świnoujście, forming part of the railway connection to the seaport.'],card:5
        },
        malopolska:{
            line:['Linie 91 i 109 · SKA1','Lines 91 and 109 · SKA1 commuter corridor'],
            stations:['Kraków Główny','Kraków Grzegórzki','Kraków Zabłocie','Kraków Płaszów','Kraków Prokocim','Kraków Bieżanów','Kraków Bieżanów Drożdżownia','Wieliczka Bogucice','Wieliczka Park','Wieliczka Rynek-Kopalnia'],
            routes:[[0,2],[2,3],[3,5,4],[5,9,7],[0,9,3],[9,0,3,5],[0,8,5,7],[8,0,3,6]],
            sources:[['Koleje Małopolskie — stacje SKA1','https://kolejemalopolskie.com.pl/pl/aktualnosci/9693_poznaj--szczegoly-linii-ska1-wieliczka-rynek-kopalnia-krakow-glowny-krakow-lotnisko'],['Koleje Małopolskie — linia 109','https://www.kolejemalopolskie.com.pl/pl/rozklad-jazdy-kml/wieliczka-bogucice']],
            fact:['Kraków Bieżanów jest początkiem linii 109 do Wieliczki Rynek-Kopalnia; stacja końcowa leży w pobliżu zabytkowej kopalni soli.','Kraków Bieżanów is the start of line 109 to Wieliczka Rynek-Kopalnia, whose terminal is near the historic salt mine.'],card:5
        }
    },
    gb:{
        city:{
            line:['High Speed 1 i linie Kent','High Speed 1 and Kent railways'],
            stations:[['london-st-pancras','London St Pancras International'],'Stratford International','Ebbsfleet International','Ashford International','Folkestone Central','Dover Priory'],
            routes:[[1,0],[0,2],[2,3],[3,4],[4,5],[0,5],[5,0],[0,4,3]],
            sources:[['Southeastern — Highspeed','https://www.southeasternrailway.co.uk/high-speed'],['Southeastern — Dover Priory','https://www.southeasternrailway.co.uk/dover/']],
            fact:['W 2009 roku Southeastern uruchomił krajowe szybkie pociągi z Kent do London St Pancras International. Pociągi Javelin osiągają do 140 mil na godzinę.','Southeastern introduced domestic high-speed trains from Kent to London St Pancras International in 2009. The Javelin trains reach up to 140 mph.'],card:6
        },
        mountain:{
            line:['West Highland Line · Szkocja','West Highland Line · Scotland'],
            stations:['Glasgow Queen Street','Crianlarich','Bridge of Orchy','Rannoch','Corrour','Spean Bridge','Fort William','Glenfinnan','Arisaig','Mallaig'],
            routes:[[0,1],[1,3],[3,4],[0,6,4],[6,9,7],[9,6,8],[0,9,6],[9,0,6,7]],
            sources:[['ScotRail — West Highland Line timetable','https://www.scotrail.co.uk/media/3800/download?inline=#page=1']],
            fact:['West Highland Line łączy Glasgow Queen Street z Fort William oraz Mallaig, prowadząc przez górskie stacje takie jak Corrour i Glenfinnan.','The West Highland Line connects Glasgow Queen Street, Fort William and Mallaig, passing through mountain stations such as Corrour and Glenfinnan.'],card:5
        },
        port:{
            line:['Merseyrail · Wirral Line','Merseyrail · Wirral Line'],
            stations:[['liverpool-lime-street','Liverpool Lime Street (Wirral Line)'],'Liverpool Central','James Street','Hamilton Square','Birkenhead Central','Rock Ferry','Port Sunlight','Hooton','Chester'],
            routes:[[0,3,2],[3,5,4],[5,7,6],[0,8,7],[3,8,5,7],[8,0,3,6],[0,7,5,6],[8,1,3,7]],
            sources:[['Merseyrail — Wirral Line timetable and network map','https://merseyrail.org/media/gyjbec5o/wirral-line-booklet-sep-26-compressed.pdf#page=1'],['Merseyrail — station list','https://www.merseyrail.org/media/rocgdyjq/wirral-line-booklet-may-26-compressed.pdf#page=20']],
            fact:['Pociągi Wirral Line łączą stacje Liverpoolu z półwyspem Wirral, przekraczając Mersey. Hamilton Square to węzeł tras Wirral Line.','The Wirral Line connects central Liverpool to the Wirral across the Mersey. Hamilton Square is a junction for Wirral Line routes.'],card:5
        },
        "gb-cornwall":{
          "line": [
            "Cornish Main Line i St Ives Bay Line",
            "Cornish Main Line & St Ives Bay Line"
          ],
          "stations": [
            "Truro",
            "Redruth",
            "Camborne",
            "St Erth",
            "Lelant",
            "Carbis Bay",
            "St Ives"
          ],
          "routes": [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              4
            ],
            [
              4,
              6,
              5
            ],
            [
              0,
              6,
              3
            ],
            [
              6,
              0,
              3
            ],
            [
              3,
              6,
              5,
              4
            ]
          ],
          "fact": [
            "W St Erth od głównej linii Kornwalii odgałęzia się krótka kolej do St Ives. Trasa przecina tereny nad zatoką i prowadzi przez Carbis Bay.",
            "The St Ives branch leaves the Cornish Main Line at St Erth and follows the bay through Carbis Bay."
          ],
          "sources": [
            [
              "GWR — St Ives Bay Line",
              "https://www.gwr.com/-/media/gwr-sc-website/files/timetables/december-26-may-27/K5-train-times-13-December-2026-to-15-May-2027.pdf#page=1"
            ],
            [
              "GWR — network map",
              "https://www.gwr.com/travel-information/train-times"
            ]
          ],
          "card": 5
        },
        "gb-wales":{
          "line": [
            "Valley Lines · dolina Taff",
            "Valley Lines · Taff Valley"
          ],
          "stations": [
            "Cardiff Central",
            "Cardiff Queen Street",
            "Taffs Well",
            "Trefforest",
            "Pontypridd",
            "Abercynon",
            "Quakers Yard",
            "Merthyr Vale",
            "Troed-y-rhiw",
            "Pentre-bach",
            "Merthyr Tydfil"
          ],
          "routes": [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              4,
              2
            ],
            [
              4,
              5,
              3
            ],
            [
              5,
              10,
              7
            ],
            [
              10,
              0,
              4
            ],
            [
              0,
              10,
              5,
              8
            ]
          ],
          "fact": [
            "Sieć Valley Lines łączy Cardiff z miastami doliny Taff, w tym Pontypridd i Merthyr Tydfil. Tory przypominają o przemysłowej historii dolin południowej Walii.",
            "The Valley Lines link Cardiff with Taff Valley towns including Pontypridd and Merthyr Tydfil, recalling South Wales’s industrial heritage."
          ],
          "sources": [
            [
              "Transport for Wales — Cardiff–Merthyr Tydfil",
              "https://tfw.wales/trains-cardiff-central-to-merthyr-tydfil"
            ],
            [
              "TfW — South Wales network",
              "https://tfw.wales/sites/default/files/2026-10/TfW-Fleet-Specification-V2_ENG.pdf#page=43"
            ]
          ],
          "card": 6
        },
        "gb-yorkshire":{
          "line": [
            "Korytarz York–Scarborough",
            "York–Scarborough corridor"
          ],
          "stations": [
            "Leeds",
            "Garforth",
            "York",
            "Malton",
            "Seamer",
            "Scarborough"
          ],
          "routes": [
            [
              0,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              4
            ],
            [
              4,
              5,
              3
            ],
            [
              5,
              2,
              4
            ],
            [
              2,
              5,
              3
            ],
            [
              5,
              0,
              2,
              3
            ],
            [
              0,
              5,
              3,
              4
            ]
          ],
          "fact": [
            "York jest ważnym węzłem wschodniej Anglii. Na trasie ku Morzu Północnemu pociągi zatrzymują się w Malton i Seamer, zanim dotrą do Scarborough.",
            "York is a major railway junction; the route towards the North Sea passes through Malton and Seamer before reaching Scarborough."
          ],
          "sources": [
            [
              "TransPennine Express — York–Scarborough",
              "https://www.tpexpress.co.uk/travelling-with-us/routes/trains-from-york-to-scarborough"
            ],
            [
              "TransPennine Express — York–Seamer",
              "https://www.tpexpress.co.uk/travelling-with-us/routes/trains-from-york-to-seamer"
            ],
            [
              "TransPennine Express — network timetables",
              "https://www.tpexpress.co.uk/travel-updates/timetables"
            ]
          ],
          "card": 6
        },
        "gb-peak":{
          "line": [
            "Hope Valley Line · Penniny",
            "Hope Valley Line · Pennines"
          ],
          "stations": [
            "Sheffield",
            "Dore & Totley",
            "Grindleford",
            "Hathersage",
            "Bamford",
            [
              "hope",
              "Hope (Derbyshire)"
            ],
            "Edale",
            "Chinley"
          ],
          "routes": [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3,
              1
            ],
            [
              3,
              5,
              4
            ],
            [
              5,
              6,
              1
            ],
            [
              6,
              0,
              3
            ],
            [
              0,
              7,
              4,
              6
            ],
            [
              7,
              0,
              5,
              3
            ]
          ],
          "fact": [
            "Hope Valley Line między Sheffield i Manchesterem dociera do Grindleford, Hathersage, Bamford, Hope i Edale. To prawdziwa kolejowa brama do Peak District.",
            "The Hope Valley Line between Sheffield and Manchester serves Grindleford, Hathersage, Bamford, Hope and Edale, a railway gateway to the Peak District."
          ],
          "sources": [
            [
              "Northern — Hope Valley Line timetable",
              "https://www.northernrailway.co.uk/sites/default/files/templates/N23/2025-12-14-to-2026-05-16-1772119663.pdf#page=1"
            ],
            [
              "Northern — Peak District by rail",
              "https://www.northernrailway.co.uk/destinations/the-peak-district"
            ]
          ],
          "card": 5
        },
        "gb-east-anglia":{
          "line": [
            "Bittern Line · Norfolk",
            "Bittern Line · Norfolk"
          ],
          "stations": [
            "Norwich",
            "Salhouse",
            "Hoveton & Wroxham",
            "Worstead",
            "North Walsham",
            "Gunton",
            "Cromer",
            "West Runton",
            "Sheringham"
          ],
          "routes": [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              4,
              2
            ],
            [
              4,
              6,
              5
            ],
            [
              6,
              8,
              7
            ],
            [
              8,
              0,
              4,
              6
            ],
            [
              0,
              8,
              2,
              5
            ]
          ],
          "fact": [
            "Bittern Line prowadzi z Norwich przez Norfolk Broads do Cromer i Sheringham. W Hoveton & Wroxham można przesiąść się do wąskotorowej Bure Valley Railway.",
            "The Bittern Line runs from Norwich through the Norfolk Broads to Cromer and Sheringham. Hoveton & Wroxham connects with the narrow-gauge Bure Valley Railway."
          ],
          "sources": [
            [
              "Greater Anglia — Bittern Line",
              "https://www.greateranglia.co.uk/bittern-line"
            ],
            [
              "Greater Anglia — route map",
              "https://www.greateranglia.co.uk/media/9665/download?inline=#page=1"
            ]
          ],
          "card": 6
        },
        "gb-devon":{
          "line": [
            "Riviera Line · Devon",
            "Riviera Line · Devon"
          ],
          "stations": [
            "Exeter St Davids",
            "Exeter St Thomas",
            "Marsh Barton",
            "Starcross",
            "Dawlish Warren",
            "Dawlish",
            "Teignmouth",
            "Newton Abbot",
            "Torre",
            "Torquay",
            "Paignton"
          ],
          "routes": [
            [
              0,
              1,
              2
            ],
            [
              2,
              3,
              4
            ],
            [
              3,
              5,
              4
            ],
            [
              5,
              6,
              4
            ],
            [
              6,
              7,
              8,
              9
            ],
            [
              7,
              10,
              9,
              8
            ],
            [
              10,
              0,
              5,
              7
            ],
            [
              0,
              10,
              6,
              5
            ]
          ],
          "fact": [
            "Brunel wybrał nadmorski przebieg kolei między Exeter i Newton Abbot. W Dawlish i Teignmouth tory biegną przy klifach i falochronach.",
            "Brunel chose a coastal railway between Exeter and Newton Abbot. At Dawlish and Teignmouth the tracks run beside cliffs and seawalls."
          ],
          "sources": [
            [
              "GWR — Riviera Line",
              "https://www.gwr.com/-/media/gwr-sc-website/files/timetables/december-26-may-27/D1-train-times-13-December-2026-to-15-May-2027.pdf#page=1"
            ],
            [
              "Network Rail — coastal route",
              "https://www.networkrail.co.uk/wp-content/uploads/2019/05/West-of-Exeter-Route-Resilience-Study.pdf#page=9"
            ]
          ],
          "card": 5
        },
        "gb-lake-district":{
          "summary":"Oxenholme Lake District → Kendal → Windermere",
          "line": [
            "Lakes Line · Kumbria",
            "Lakes Line · Cumbria"
          ],
          "stations": [
            "Oxenholme Lake District",
            "Kendal",
            "Burneside",
            "Staveley",
            "Windermere",
            "Lancaster"
          ],
          "routes": [
            [
              0,
              1
            ],
            [
              1,
              2
            ],
            [
              2,
              3
            ],
            [
              3,
              4,
              2
            ],
            [
              4,
              0,
              1
            ],
            [
              0,
              4,
              3
            ],
            [
              4,
              2,
              1,
              3
            ],
            [
              1,
              4,
              0,
              2
            ]
          ],
          "fact": [
            "Lakes Line odgałęzia się od głównej magistrali w Oxenholme i prowadzi przez Kendal, Burneside oraz Staveley do Windermere, bramy do Lake District. Lancaster leży na południowym dojeździe główną magistralą.",
            "The Lakes Line branches off the main railway at Oxenholme and runs through Kendal, Burneside and Staveley to Windermere, a gateway to the Lake District. Lancaster is on the main-line approach from the south."
          ],
          "sources": [
            [
              "Northern — Lakes Line stations",
              "https://www.northernrailway.co.uk/news/growing-number-tourists-travelling-popular-lake-district-destination-train-new-record-expected"
            ],
            [
              "Northern — Kendal station",
              "https://www.northernrailway.co.uk/stations/kendal"
            ]
          ],
          "card": 6
        },
        "gb-lowlands":{
          "line": [
            "Edinburgh–Glasgow przez Falkirk High",
            "Edinburgh–Glasgow via Falkirk High"
          ],
          "stations": [
            "Edinburgh Waverley",
            "Haymarket",
            "Linlithgow",
            "Polmont",
            "Falkirk High",
            "Croy",
            "Glasgow Queen Street"
          ],
          "routes": [
            [
              0,
              1
            ],
            [
              1,
              2,
              3
            ],
            [
              2,
              4,
              3
            ],
            [
              4,
              6,
              5
            ],
            [
              6,
              0,
              4
            ],
            [
              0,
              6,
              2,
              4
            ],
            [
              6,
              1,
              3,
              5
            ],
            [
              1,
              6,
              4,
              2
            ]
          ],
          "fact": [
            "Magistrala przez Falkirk High łączy Edinburgh Waverley i Glasgow Queen Street przez Haymarket, Linlithgow, Polmont i Croy. To jeden z głównych korytarzy środkowej Szkocji.",
            "The main line via Falkirk High connects Edinburgh Waverley with Glasgow Queen Street through Haymarket, Linlithgow, Polmont and Croy. It is a key railway corridor of central Scotland."
          ],
          "sources": [
            [
              "ScotRail — Edinburgh–Glasgow via Falkirk High",
              "https://www.scotrail.co.uk/media/43532/download#page=18"
            ],
            [
              "ScotRail — Queen Street station routes",
              "https://www.scotrail.co.uk/media/3017/download?inline=#page=1"
            ]
          ],
          "card": 5
        }
    },
    us:{
        city:{
            line:['Metra · Linia BNSF, Chicago','Metra · BNSF Line, Chicago'],
            stations:[['chicago-union','Chicago Union Station'],'Halsted','Cicero','Berwyn','Riverside','Brookfield','LaGrange Road','Naperville','Aurora'],
            routes:[[1,0],[0,2],[2,3],[3,4],[4,5],[5,6],[6,7],[8,0,7]],
            sources:[['Metra — BNSF Line station guide','https://metra.com/sites/default/files/inline-files/Metra%20Stations%20Guide%202023a.pdf#page=6'],['Metra — BNSF Line description','https://metra.com/sites/default/files/assets/metra_state_of_the_system_2018_reduced_2.pdf#page=118']],
            fact:['Linia BNSF kolei Metra biegnie z Chicago Union Station na zachód do Aurory. To przykład podmiejskiej kolei obsługującej obszar Chicago.','Metra’s BNSF Line runs west from Chicago Union Station to Aurora, an example of commuter rail serving metropolitan Chicago.'],card:7
        },
        mountain:{
            line:['California Zephyr · Góry Skaliste','California Zephyr · Rocky Mountains'],
            stations:[['denver-union','Denver Union Station'],'Fraser–Winter Park','Granby','Glenwood Springs','Grand Junction','Green River (UT)','Helper','Provo','Salt Lake City (Amtrak Station)'],
            routes:[[0,1],[1,2],[2,3],[0,4,3],[4,8,6],[8,0,4],[0,8,3],[8,1,4,6]],
            sources:[['Amtrak — California Zephyr','https://www.amtrak.com/california-zephyr-train'],['Amtrak — Colorado stops','https://media.amtrak.com/2026/07/coloradoadasp/'],['Amtrak — California Zephyr timetable','https://content.amtrak.com/content/timetable/California%20Zephyr.pdf?pubDate=20251223#page=1']],
            fact:['California Zephyr łączy Denver z Salt Lake City, przekraczając Góry Skaliste i prowadząc przez Glenwood Springs i Grand Junction.','The California Zephyr links Denver and Salt Lake City, crossing the Rocky Mountains via Glenwood Springs and Grand Junction.'],card:5
        },
        port:{
            line:['Amtrak Cascades · Północno-zachodni Pacyfik','Amtrak Cascades · Pacific Northwest'],
            stations:[['seattle-king-street','Seattle King Street Station'],'Tukwila','Tacoma','Olympia/Lacey Centennial Station','Centralia','Kelso/Longview','Vancouver (WA)',['portland-union','Portland Union Station']],
            routes:[[0,2,1],[2,4,3],[4,6,5],[0,4,2],[0,7,2,6],[7,0,4,6],[2,7,4,6],[7,1,3,5]],
            sources:[['Amtrak Cascades — stations and corridor','https://amtrakcascades.com/stations/'],['Amtrak Cascades — Seattle King Street','https://amtrakcascades.com/stations/seattle/']],
            fact:['Amtrak Cascades łączy miasta północno-zachodniego wybrzeża USA, m.in. Seattle, Tacoma i Portland. Dworzec Seattle King Street wyróżnia wieża zegarowa.','Amtrak Cascades connects cities of the Pacific Northwest, including Seattle, Tacoma and Portland. Seattle King Street Station is notable for its clock tower.'],card:5
        }
    }
});
function railwayStation(country,entry){
    const [identifier,name]=Array.isArray(entry)?entry:[null,entry];
    const slug=name.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    return {id:country+'-'+(identifier||slug),name};
}
// Compact, independently sourced UK station cards. The route and its
// educational facts are separate from the fictional puzzle geometry.
const gbStationFacts=Object.freeze({
    'gb-london-st-pancras':{fact:['Nad stacją zbudowano w XIX wieku ogromną halę o dachu bez podpór wewnętrznych. Ceglana fasada neogotyckiego hotelu Midland Grand stała się symbolem St Pancras.','In the nineteenth century St Pancras gained a vast clear-span train shed; the red-brick Gothic Revival Midland Grand Hotel became its landmark.'],source:['Historic England — St Pancras','https://historicengland.org.uk/listing/the-list/list-entry/1342037']},
    'gb-glasgow-queen-street':{fact:['Queen Street otwarto w 1842 r. Wiktoriańska kolebkowa hala z 1880 r. przetrwała i została włączona w przeszklony współczesny dworzec.','Queen Street opened in 1842. Its Victorian barrel-vaulted shed of 1880 survives within the modern glazed station.'],source:['Historic Environment Scotland — Queen Street','https://portal.historicenvironment.scot/apex/f?p=1505:300:::::VIEWTYPE,VIEWREF:designation,LB32822']},
    'gb-liverpool-lime-street':{fact:['W 1867 roku rozpoczęto budowę żelaznej hali Lime Street; później powstała druga, równoległa hala. Kamienna fasada kryje monumentalne sklepienia.','Work on Lime Street’s iron train shed began in 1867; a second parallel shed followed. Its stone screen fronts the great vaulted roofs.'],source:['Historic England — Lime Street','https://historicengland.org.uk/listing/the-list/list-entry/1293335']},
    'gb-st-erth':{fact:['Granity i łupek z Kornwalii, filigranowe wsporniki i ozdobne zadaszenia tworzą dobrze zachowany zespół dawnej West Cornwall Railway, zbudowany około 1852 r. To stacja węzłowa odnogi do St Ives.','Dating from around 1852, St Erth retains granite buildings, Cornish slate roofs and ornamental canopy brackets. It is the junction for the St Ives branch.'],source:['Historic England — St Erth','https://historicengland.org.uk/listing/the-list/list-entry/1143618']},
    'gb-cardiff-central':{fact:['Przebudowa z lat 1932–1934 nadała stacji klasycyzującą fasadę z kamienia portlandzkiego, zegar nad dachem i kolumnowe pawilony. To wyjątkowo kompletny przykład architektury Great Western Railway.','A 1932–34 reconstruction gave Cardiff Central its classical Portland-stone front, rooftop clock and pedimented pavilions. It is an unusually complete Great Western Railway station of its era.'],source:['Cadw — Cardiff Central','https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=14063&lang=en']},
    'gb-pontypridd':{fact:['Od 1907 r. stację rozbudowywano dla pasażerów i ruchu węglowego na Taff Vale Railway. Zachowany zakrzywiony peron wyspowy ma bogato zdobione ceglane budynki i długą stalową wiatę.','Reconstruction began in 1907 for the busy Taff Vale Railway. Its curved island platform retains ornamental brick buildings and a long steel canopy.'],source:['Cadw — Pontypridd','https://cadwpublic-api.azurewebsites.net/reports/listedbuilding/FullReport?id=13525']},
    'gb-york':{fact:['Dworzec powstały w latach 1872–1877 zachwyca łukiem przeszklonej hali: żelazne kratownice wsparto na żeliwnych kolumnach. Cegła pochodziła ze Scarborough.','Built in 1872–77, York has a spectacular curved glazed train shed with iron trusses on cast-iron columns. Its yellow brick came from Scarborough.'],source:['Historic England — York','https://historicengland.org.uk/listing/the-list/list-entry/1256554']},
    'gb-scarborough':{fact:['Stacja z 1845 r. ma trzy klasyczne pawilony. Charakterystyczną wieżę zegarową z ołowianą kopułą dostawiono w 1882 r., gdy nadmorski kurort przyciągał podróżnych.','Opened in 1845, Scarborough has three classical pavilions. Its distinctive Baroque clock tower with a lead dome was added in 1882.'],source:['Historic England — Scarborough','https://historicengland.org.uk/listing/the-list/list-entry/1243452']},
    'gb-sheffield':{fact:['Po otwarciu bezpośredniej linii do Londynu w 1870 r. stację rozbudowano w latach 1904–1905. Jej front z piaskowca wyróżnia rytm dwunastu oszklonych łuków i zdobionych szczytów.','After the direct London route opened in 1870, Sheffield station expanded in 1904–05. The gritstone entrance is distinguished by twelve glazed arches and decorated gables.'],source:['Historic England — Sheffield','https://historicengland.org.uk/listing/the-list/list-entry/1270904']},
    'gb-norwich':{fact:['Czerwonoceglany dworzec z 1886 r. jest bogato zdobiony klasycznymi detalami. Kopuła z latarnią i zegar nad głównym wejściem są jego znakami rozpoznawczymi.','The 1886 red-brick station is richly decorated with classical details. Its domed roof with lantern and the clock above the central entrance are distinctive landmarks.'],source:['Historic England — Norwich','https://historicengland.org.uk/listing/the-list/list-entry/1051837']},
    'gb-dawlish':{fact:['Obecny dworzec otwarto w 1875 r. Budynki w stylu włoskim z tynku i granitu stoją tuż przy morzu. Pochyły kamienny cokół od strony morza chroni zabudowę przed falami.','The present Italianate station opened in 1875. Its stucco and granite buildings sit beside the sea; the battered stone base on the seaward side helps withstand the waves.'],source:['Historic England — Dawlish','https://historicengland.org.uk/listing/the-list/list-entry/1096669']},
    'gb-windermere':{fact:['Linia z Oxenholme dotarła tutaj w 1847 r. Dzisiejszy niewielki budynek i wiata końcowej stacji są inne niż dawny rozległy dworzec; miejscowa grupa pasażerów pomogła zachować charakter zabudowy z kamienia.','The railway from Oxenholme reached Windermere in 1847. The modest present-day terminal is different from the former large station; a local rail users’ group helped secure a substantial local-stone shelter.'],source:['Lakes Line Rail User Group — historia / history','https://llrug.co.uk/group-history/']},
    'gb-edinburgh-waverley':{fact:['Waverley otwarto w 1846 r., a przebudowano w latach 1892–1902. Dworzec w dolinie między Starym i Nowym Miastem ma niskie, przeszklone dachy, zaprojektowane tak, by nie zasłaniać panoramy Edynburga.','Waverley opened in 1846 and was rebuilt in 1892–1902. Set between the Old and New Towns, its glazed roofs were kept low to protect Edinburgh’s historic skyline.'],source:['Network Rail — Edinburgh Waverley','https://www.networkrail.co.uk/who-we-are/our-history/iconic-infrastructure/the-history-of-edinburgh-waverly-station/']},
    'gb-corrour':{fact:['Na pustkowiu Rannoch Moor stacja wznosi się 408 m n.p.m. To najwyższa stacja kolei głównej Wielkiej Brytanii. Poczekalnia i nietypowa kwadratowa wieża nastawni z 1894 r. przypominają zabudowę posiadłości.','Standing 408 m above sea level on remote Rannoch Moor, Corrour is Britain’s highest mainline station. The 1894 waiting room and unusual square signal-box tower recall estate architecture.'],source:['Historic Environment Scotland — Corrour','https://portal.historicenvironment.scot/apex/f?p=1505:300:::::VIEWTYPE,VIEWREF:designation,LB52057'],extra:['ScotRail — najwyższa stacja / highest station','https://www.scotrail.co.uk/media/3499/download?inline=#page=1']},
    'gb-glenfinnan':{fact:['Stacja z 1901 r. ma drewnianą poczekalnię z szerokim okapem oraz zabytkową nastawnię. Dziś mieści muzeum kolei West Highland; dawne dźwignie nastawni nadal są na miejscu.','Opened in 1901, Glenfinnan has a chalet-style waiting room and a historic timber signal box. Its railway museum preserves the old signal-box levers.'],source:['Historic Environment Scotland — Glenfinnan','https://portal.historicenvironment.scot/apex/f?p=1505:300:::::VIEWTYPE,VIEWREF:designation,LB312']}
});
function gbStationCards(stations){
    return [...new Map(stations.filter(s=>Object.hasOwn(gbStationFacts,s.id)).map(s=>[s.id,{...s,...gbStationFacts[s.id]}])).values()];
}
function stationFactSources(base,cards){
    return [...new Map([...base,...cards.flatMap(c=>c.extra?[c.source,c.extra]:[c.source])].map(pair=>[pair[1],pair])).values()];
}
const realRailwayRouteCache=new Map();
function campaignRouteInfo(country,id,stage){
    if(!Number.isInteger(stage)||!Object.hasOwn(realRailwayCorridors,country)||!Object.hasOwn(realRailwayCorridors[country],id))return null;
    const key=country+':'+id+':'+stage;
    if(realRailwayRouteCache.has(key))return realRailwayRouteCache.get(key);
    const corridor=realRailwayCorridors[country][id],c=campaignsForCountry(country).find(x=>x.id===id);
    if(!corridor||!c||!Number.isInteger(stage)||stage<0||stage>=c.tiers.length)return null;
    const row=corridor.routes[stage];if(!row)return null;
    const [origin,...destinations]=row.map(i=>railwayStation(country,corridor.stations[i]));
    if(destinations.length!==levels[c.tiers[stage]].trains)throw Error('Railway route must name every destination');
    const details=corridor.routeDetails?.[stage]||corridor;
    const stationCards=country==='gb'?gbStationCards([...destinations,origin]):[];
    // Only the first route containing a newly illustrated station introduces
    // it automatically. All other routes still expose the station card via info.
    const previous=country==='gb'?new Set(corridor.routes.slice(0,stage).flatMap(r=>r.map(i=>railwayStation(country,corridor.stations[i]).id))):null;
    const stationIntro=stationCards.some(c=>!previous.has(c.id));
    const info=Object.freeze({origin:Object.freeze(origin),destinations:Object.freeze(destinations.map(Object.freeze)),name:origin.name+' → '+destinations[0].name,line:details.line,fact:details.fact,sources:stationCards.length?stationFactSources(details.sources,stationCards):details.sources,card:stage===corridor.card||details.card===true||stationIntro,illustration:details.illustration||null,...(stationCards.length?{stationCards}: {})});
    realRailwayRouteCache.set(key,info);return info;
}
const junctionInfoCache=new WeakMap();
function junctionRouteInfo(info,board,country,id){
    if(junctionInfoCache.has(board))return junctionInfoCache.get(board);
    const stations=realRailwayCorridors[country][id].stations.map(s=>railwayStation(country,s));
    const ends=[...new Set(board.services.map(r=>r.end))];
    const terminal=new Map(ends.map((r,j)=>[r,info.destinations[j]]));
    const pool=[info.origin,...stations.filter(s=>s.id!==info.origin.id)].filter(s=>!ends.some(r=>terminal.get(r).id===s.id));
    const origins=board.services.map((r,i)=>pool[i]||{id:'junction-start-'+i,name:'ABC'[i]});
    const destinations=board.services.map(r=>terminal.get(r.end));
    const name=origins.map(s=>s.name).join(' / ')+' → '+[...terminal.values()].map(s=>s.name).join(' / ');
    const cards=country==='gb'?gbStationCards([...destinations,...origins]):[];
    const baseSources=country==='gb'?info.sources.filter(([_,url])=>!(info.stationCards||[]).some(c=>c.source[1]===url||c.extra?.[1]===url)):info.sources;
    const result={...info,origin:origins[0],origins,destinations,name,...(country==='gb'?{stationCards:cards,sources:stationFactSources(baseSources,cards)}:{})};
    junctionInfoCache.set(board,result);return result;
}
function campaignRailwaySummary(country,id){
    if(!Object.hasOwn(realRailwayCorridors,country)||!Object.hasOwn(realRailwayCorridors[country],id))return '';
    const corridor=realRailwayCorridors[country][id];
    return corridor.summary||railwayStation(country,corridor.stations[0]).name+' → '+railwayStation(country,corridor.stations.at(-1)).name;
}

function campaignRailwayHeading(country,id){
    if(!Object.hasOwn(realRailwayCorridors,country)||!Object.hasOwn(realRailwayCorridors[country],id))return null;
    const corridor=realRailwayCorridors[country][id];return corridor.heading||corridor.line;
}
// Mastery points are intentionally separate from spendable rail tokens and
// ranked scores. A replay qualifies once per route, not once per victory.
// Local ledger keys include the country and stable campaign-world seed.
const masteryRewards=[100,250,500];
const masterySpecs=Object.freeze([
    {id:'fast',icon:'4×',title:['Pełna para','Full steam'],desc:['Ukończ różne trasy w tempie 4× od odjazdu do mety. Bez zadań wymuszających zwolnienie.','Finish different routes at 4× from departure to arrival. No operations that enforce slower travel.'],targets:[3,5,10]},
    {id:'early',icon:'⏱',title:['Przed czasem','Ahead of time'],desc:['Wypuść pierwszy skład przed końcem pierwotnego odliczania: kolejno 5, 10 i 15 s wcześniej.','Send the first train before the original countdown expires: 5, 10 and 15 seconds early.'],targets:[3,5,10]},
    {id:'combo',icon:'⚡',title:['Na pełnych obrotach','Flat out'],desc:['Na tej samej próbie: odjazd co najmniej 10 s wcześniej, 4× do mety i 3 gwiazdki.','On the same attempt: depart at least 10 seconds early, 4× to arrival and 3 stars.'],targets:[1,3,5]},
    {id:'hard',icon:'◆',title:['Ekspres regionalny','Regional express'],desc:['Przejedź każdą trasę w regionie na poziomie Trudnym. Liczą się całe regiony.','Finish every route in a region on Hard. Counts complete regions.'],targets:[1,2,3],regional:true},
    {id:'stars',icon:'★',title:['Mistrz regionu','Regional master'],desc:['Zdobądź wszystkie 3 gwiazdki na każdej trasie w regionie. Liczą się także wcześniejsze wyniki.','Earn three stars on every route in a region. Existing records count too.'],targets:[1,2,3],regional:true},
    {id:'precision',icon:'◎',title:['Bez zbędnych ruchów','Precision driver'],desc:['Ukończ trasę w liczbie ruchów nie większej niż na wzorcowej trasie punktowej, bez podpowiedzi i pomocy aktywnych ulepszeń.','Finish with no more moves than the score reference route, without hints or active upgrade assistance.'],targets:[3,5,10]},
    {id:'explore',icon:'↻',title:['Mistrz objazdów','Master of detours'],desc:['Wykorzystaj objazd i odwiedź co najmniej tyle różnych torów, ile przewiduje punktowa trasa wzorcowa.','Take the detour and visit at least as many distinct tracks as the score reference route.'],targets:[1,3,5]},
    {id:'dispatch',icon:'🚦',title:['Dyspozytor','Dispatcher'],desc:['Doprowadź trzy składy do celu bez awaryjnego hamowania i ratowania przez osłonę.','Guide three trains to their destinations without emergency brakes or shield rescue.'],targets:[1,2,4]},
    {id:'cargo',icon:'▣',title:['Mistrz logistyki','Logistics master'],desc:['Ukończ trasę z załadunkiem bez błędnych odłożeń, cofania i resetowania kontenerów.','Complete a cargo route without invalid drops, undoing or resetting its containers.'],targets:[1,2,3]},
    {id:'manual',icon:'⚒',title:['Stara szkoła','Old school'],desc:['Ukończ trasę bez jakichkolwiek ulepszeń warsztatu i bez podpowiedzi. Wybierz próbę bez ulepszeń.','Finish a route without workshop upgrades or hints. Choose a run without upgrades.'],targets:[3,5,10]},
    {id:'triple',icon:'➜',title:['Idealna synchronizacja','Perfect timing'],desc:['Na trasie z trzema składami wypuść pierwszy 10 s przed czasem i doprowadź wszystkie bez ratunku hamulcem lub osłoną.','On a three-train route, depart the first 10 seconds early and deliver all without brake or shield rescue.'],targets:[1,2,3]}
]);
const masteryWeeklyPool=[
    {id:'early',title:['Wczesna zmiana','Early shift'],desc:['Odjazd co najmniej 5 s przed czasem.','Depart at least 5 seconds early.'],target:2},
    {id:'fast',title:['Szybkie połączenia','Fast connections'],desc:['Tempo 4× przez całą jazdę.','Travel at 4× throughout.'],target:2},
    {id:'manual',title:['Bez wspomagania','Unassisted'],desc:['Bez podpowiedzi i ulepszeń.','Without hints or upgrades.'],target:2},
    {id:'perfect',title:['Gwiezdna zmiana','Star shift'],desc:['3 gwiazdki na różnych trasach.','Three stars on different routes.'],target:2}
];
const masteryWeek=now=>Math.floor((now/86400000+3)/7);
function masteryWeeklySpecs(week){return [masteryWeeklyPool[week%4],masteryWeeklyPool[(week+1)%4]];}
const masteryKey=(data,country=gameCountry)=>'switchyard:mastery:v1:'+country+':'+data.layoutSeed;
const masteryRouteId=(id,stage)=>id+':'+stage;
function masteryRouteKeys(data){return new Set(campaignList.flatMap(c=>campaignRoutes(data,c.id).map((_,i)=>masteryRouteId(c.id,i))));}
const masteryFlagIds=['fast','combo','hard','precision','explore','dispatch','cargo','manual','triple','perfect'];
function normalizeMasteryFacts(value){
    if(!value||typeof value!=='object'||Array.isArray(value))return {};
    const result={};for(const flag of masteryFlagIds)if(value[flag]===true)result[flag]=true;
    if(Number.isInteger(value.early)&&value.early>0&&value.early<=200)result.early=value.early;
    return result;
}
function createMasteryState(raw,data,now=Date.now()){
    const current=masteryWeek(now),valid=masteryRouteKeys(data);
    // Never roll the active week backwards, and never award a past contract twice.
    const week=Number.isInteger(raw?.week)&&raw.week>=0&&raw.week<=current+5200?Math.max(current,raw.week):current;
    function facts(entries){const out={};for(const key of valid){const v=normalizeMasteryFacts(entries?.[key]);if(Object.keys(v).length)out[key]=v;}return out;}
    const claims=Array.isArray(raw?.weeklyClaims)?[...new Set(raw.weeklyClaims.filter(x=>typeof x==='string'&&/^\d{1,6}:(early|fast|manual|perfect)$/.test(x)&&Number(x.split(':')[0])<=week&&masteryWeeklySpecs(Number(x.split(':')[0])).some(s=>s.id===x.split(':')[1])))].sort():[];
    return {version:1,week,routes:facts(raw?.routes),weekly:raw?.week===week?facts(raw.weekly):{},weeklyClaims:claims};
}
function readMastery(data,now=Date.now()){
    try{return createMasteryState(JSON.parse(localStorage.getItem(masteryKey(data))),data,now);}catch{return createMasteryState(null,data,now);}
}
function saveMastery(data,ledger){try{localStorage.setItem(masteryKey(data),JSON.stringify(ledger));return true;}catch{return false;}}
function masteryMatches(facts,id,tier=0){return id==='early'?(facts?.early||0)>=[5,10,15][tier]:facts?.[id]===true;}
function masteryValue(data,ledger,spec,tier=0){
    if(spec.id==='stars')return campaignList.filter(c=>campaignRoutes(data,c.id).length===c.tiers.length&&campaignRoutes(data,c.id).every(r=>r.stars===3)).length;
    if(spec.id==='hard')return campaignList.filter(c=>c.tiers.every((_,i)=>ledger.routes[masteryRouteId(c.id,i)]?.hard)).length;
    return Object.values(ledger.routes).filter(f=>masteryMatches(f,spec.id,tier)).length;
}
function masteryTargets(spec){return spec.regional?(gameCountry==='gb'?[1,2,3]:[1,Math.ceil(campaignList.length/2),campaignList.length]):spec.targets;}
function masteryMedals(data,ledger){
    return masterySpecs.flatMap(spec=>masteryTargets(spec).map((target,tier)=>({id:spec.id,tier,target,points:masteryRewards[tier],done:masteryValue(data,ledger,spec,tier)>=target}))).filter(x=>x.done);
}
function masteryPoints(data,ledger){return masteryMedals(data,ledger).reduce((sum,m)=>sum+m.points,0)+75*ledger.weeklyClaims.length;}
function masteryWeeklyValue(ledger,id){return Object.values(ledger.weekly).filter(f=>masteryMatches(f,id)).length;}
function masteryRecord(data,ledger,id,stage,facts,now=Date.now()){
    const next=createMasteryState(ledger,data,now),key=masteryRouteId(id,stage);
    if(!masteryRouteKeys(data).has(key))return next;
    const clean=normalizeMasteryFacts(facts);
    const combine=prior=>{const out={...prior,...clean};if(prior?.early)out.early=Math.max(prior.early,clean.early||0);return out;};
    next.routes[key]=combine(next.routes[key]);
    // An attempt ending in a new week may qualify there, but the same route
    // is never counted twice in the current week. No penalty for a missed week.
    if(masteryWeek(now)===next.week){
        next.weekly[key]=combine(next.weekly[key]);
        for(const spec of masteryWeeklySpecs(next.week))if(masteryWeeklyValue(next,spec.id)>=spec.target&&!next.weeklyClaims.includes(next.week+':'+spec.id))next.weeklyClaims.push(next.week+':'+spec.id);
        next.weeklyClaims.sort();
    }
    return next;
}
// Filter actual generated boards, not a campaign label or a presumed tier.
function masteryBoardEligible(board,id,stage,type){
    const task=campaignOperation(board,id,stage);
    if(type==='fast'||type==='combo')return !task&&!board.signals?.length;
    if(type==='cargo')return task?.kind==='cargo';
    if(type==='dispatch'||type==='triple')return board.services.length===3;
    if(type==='explore')return !!board.detour;
    return true;
}
