'use strict';
const game=$('#game'),board=$('#grid'),modal=$('#modal');
const dx=[0,1,0,-1],dy=[-1,0,1,0],flip=d=>(d+2)%4;
const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchControls=location.hostname==='appassets.androidplatform.net'||matchMedia('(pointer:coarse)').matches;
const holdDelay=460;
const pad=n=>String(n).padStart(2,'0');
let level=0,l,tiles,terrain,mode,moves,hints,remaining,limit,speed,elapsed,stageT=0;
let originalPlanningLimit=0,departureRemaining=0,scoreReference=null;
let difficulty='normal',occupied,fleet,issue,culprit,finished,practice=false,tipTimeout,timerIcon='',portrait=false;
let rotated=new Map(),paused=false,focused=0,last=0,stamps=[],effect=0,audio,sound=true;
const fieldPoints=10, stationPoints=150, bridgePoints=100;
let records=[],stationVisited=false,bridgeOpen=false,newRecord=false;
let campaignId=null,campaignStage=0,challengeConfig=null,previousDifficulty=null,newRewards=[],revealedRewards=new Set(),newRegions=[];
let campaignProgress=loadCampaignProgress(),touristProgress=loadTouristProgress();
// An owner-only preview never modifies campaign, Tourist or ranked progress.
let developerRun=null;
// A challenge-selected route may start at 4× or temporarily disable workshop
// assistance. These are run options, never purchases or global preferences.
let masteryLaunch=null,masteryRun=null,masteryNotice=null;
const masteryText=(pl,en)=>gameLanguage==='en'?en:pl;
const masteryLabel=pair=>pair[gameLanguage==='en'?1:0];
const developerAuthorized=()=>window.SwitchyardPlayGamesBackup?.developerAuthorized?.()===true;
const devText=(pl,en)=>document.documentElement.lang==='en'?en:pl;
let driverProfile=loadDriver(),touristProfile=loadTouristProfile(),driverDifficulty='normal';
let onlineAccumulator=0;
let playbackRate=1,operation=null,streetTraffic=null,streetArt=null;
const playbackRates=[1,2,4];
// Tourist is intentionally not in the shared ranked difficulty catalog.
const offlineDifficulties={...difficulties,tourist:{name:'Turysta',speed:difficulties.easy.speed}};
const touristMode=()=>difficulty==='tourist'&&!onlineActive();
const playTimetable=(n,id)=>id==='tourist'?{...timetable(n,'easy'),limit:0}:timetable(n,id);
let runWorkshop={owned:{},used:{},bonus:0,warning:null,lastTurn:null,tileEntries:new Map(),goldGain:0,routeGain:0,starGain:0,skin:'classic'};
const workshopLimited=['switchman','brake','warning','undo','shield'];
const workshopActive=()=>!onlineActive()&&!practice&&!touristMode();
const workshopRank=id=>workshopActive()?(runWorkshop.owned[id]||0):0;
const hasWorkshop=id=>workshopRank(id)>0;
const workshopCharges=id=>id==='warning'&&hasWorkshop(id)?1:workshopRank(id);
const workshopRemaining=id=>Math.max(0,workshopCharges(id)-(runWorkshop.used[id]||0));
const workshopBonus=()=>hasWorkshop('precision')?runWorkshop.bonus:0;
const workshopCargoActive=()=>hasWorkshop('freight')&&['port','zachodnie-pomorze'].includes(campaignId);
const workshopCargoBonus=()=>workshopCargoActive()?fleet.reduce((sum,f)=>sum+(f.cargo&&f.arrived?f.passed.size*workshopRank('freight'):0),0):0;
function workshopPerfectBonus(base){
    return hasWorkshop('perfect')&&mode==='won'&&fleet.every(f=>f.arrived)&&rating()===3&&!Object.values(runWorkshop.used).some(n=>n>0)?Math.floor(base*workshopRank('perfect')/10):0;
}

// Touch controls rotate once per gesture: tap clockwise, hold counterclockwise.
// A moved/cancelled finger never rotates, so zoomed board panning stays distinct.
function bindTurnGesture(cell,turn){
    let contact=null,lastTouch=-Infinity;
    function clear(){if(contact){clearTimeout(contact.timer);contact=null;}cell.classList.remove('touch-hold');}
    cell.addEventListener('pointerdown',e=>{
        if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
        clear();lastTouch=performance.now();
        if(!e.isPrimary||cell.disabled)return;
        const c=contact={id:e.pointerId,x:e.clientX,y:e.clientY,held:false,cancelled:false};
        cell.classList.add('touch-hold');
        c.timer=setTimeout(()=>{
            if(contact!==c||c.cancelled||!cell.isConnected||cell.disabled)return;
            c.held=true;cell.classList.remove('touch-hold');turn(-1);
        },holdDelay);
    });
    cell.addEventListener('pointermove',e=>{
        if(!contact||contact.id!==e.pointerId)return;
        if(Math.hypot(e.clientX-contact.x,e.clientY-contact.y)>10){contact.cancelled=true;clearTimeout(contact.timer);cell.classList.remove('touch-hold');}
    });
    cell.addEventListener('pointerup',e=>{
        if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
        lastTouch=performance.now();
        if(contact&&contact.id===e.pointerId&&!contact.held&&!contact.cancelled&&!cell.disabled)turn(1);
        clear();
    });
    cell.addEventListener('pointercancel',e=>{if(contact?.id===e.pointerId){lastTouch=performance.now();clear();}});
    cell.onclick=e=>{
        if(e.pointerType==='touch'||e.pointerType==='pen'||(e.detail&&performance.now()-lastTouch<900)){e.preventDefault();return;}
        if(e.detail)cell.blur();turn(1);
    };
    cell.oncontextmenu=e=>{e.preventDefault();if(e.pointerType==='touch'||e.pointerType==='pen'||performance.now()-lastTouch<900)return;turn(-1);};
}
const homeScreen=$('#home'),gameScreen=$('main');
let homeVisits=0;
const homeVisible=()=>!homeScreen.hidden;
const tutorialKey='zwrotnica:tutorial:v1';
let tutorialDone=false,onboarding=null;
try{tutorialDone=localStorage.getItem(tutorialKey)==='done'}catch{}
function rememberTutorial(){tutorialDone=true;try{localStorage.setItem(tutorialKey,'done')}catch{}}
function hasProgress(){return tutorialDone||playTotals().completed>0||playClassicStars().length>0||onlineActive()||moves>0;}
function engineHasSteam(skin){
    const model=locomotiveById(skin);
    return model?model.type==='steam':true;
}
function paintHomeTrain(angle=0){
    $('.home-engine').classList.toggle('no-steam',!engineHasSteam(campaignProgress.skin));
    const engine=$('#homeTrain');const g=ctx(engine);g.clearRect(0,0,engine.width,engine.height);g.drawImage(trainSprite(angle,0,campaignProgress.skin),0,0);drawFittedUpgrades(g,workshopLoadout(campaignProgress, campaignProgress.skin));
}
// Each menu sign contains a hand-drawn miniature using the same actual game
// sprites, board palette and rail geometry, rather than abstract generic icons.
function paintHomeMenuArt(){
    const visiting=touristMode(),skin=campaignProgress.skin;
    function landscape(g,sky,ground){box(g,sky,0,0,96,56);box(g,ground,0,39,96,17);}
    function track(g,y){box(g,'#544b47',0,y,96,11);for(let x=2;x<96;x+=9)box(g,'#b28e69',x,y,4,11);box(g,'#d7c6a9',0,y+1,96,2);box(g,'#e5d4ba',0,y+8,96,2);}
    function miniTrain(g,x,y,w=54,h=36,id=0){g.drawImage(trainSprite(0,id,skin),x,y,w,h)}
    function pixelPin(g,x,y,col){box(g,'#282e3a',x-4,y-5,9,10);box(g,col,x-3,y-4,7,7);box(g,'#f1e5c4',x-1,y-2,3,3);box(g,'#282e3a',x,y+5,1,3);}
    for(const canvas of homeScreen.querySelectorAll('canvas[data-menu-art]')){
        const g=ctx(canvas),kind=canvas.dataset.menuArt;g.clearRect(0,0,96,56);g.imageSmoothingEnabled=false;
        if(kind==='play'){
            landscape(g,visiting?'#9abfa9':'#b8c5c6',visiting?'#71956d':'#7f9692');
            for(const [x,y,w] of [[4,15,20],[71,8,18],[56,20,19]]){box(g,'#dde0c4',x,y,w,4);box(g,'#dde0c4',x+5,y-3,w-9,3);}
            if(visiting){poly(g,'#577e68',0,38,19,23,36,37,62,18,96,40);g.drawImage(driverAvatarSprite(touristProfile),25,2,52,52);box(g,'#e2cb94',73,34,11,13);box(g,'#9b7954',75,36,7,1);box(g,'#9b7954',75,40,7,1);}
            else {g.drawImage(station(0),62,4,32,31);track(g,43);miniTrain(g,6,14,61,41);}
        }else if(kind==='tourist'){
            landscape(g,visiting?'#b9c9d4':'#c6d6b8',visiting?'#789294':'#6f9877');
            poly(g,'#8aaba0',0,41,20,18,48,38,74,14,96,42);box(g,'#729078',2,43,94,13);
            g.drawImage(driverAvatarSprite(visiting?driverProfile:touristProfile),21,1,54,54);
            if(visiting){track(g,45);miniTrain(g,59,25,33,22);}else{box(g,'#473c42',72,33,14,19);box(g,'#c39b61',73,34,12,16);box(g,'#ecd696',75,36,8,2);box(g,'#8a6e4c',75,41,8,2);box(g,'#8a6e4c',79,38,2,9);}
        }else if(kind==='campaigns'){
            box(g,'#c4c6a3',0,0,96,56);poly(g,'#92a981',0,0,38,0,25,19,43,32,11,54,0,54);poly(g,'#7c9fa7',66,0,96,0,96,56,70,56,79,31,61,23);
            const route=[[12,39],[35,17],[53,39],[78,13]];
            for(let i=1;i<route.length;i++){const [x,y]=route[i-1],[u,v]=route[i];g.strokeStyle='#5e5651';g.lineWidth=5;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();g.strokeStyle='#e7d9b6';g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();}
            for(let i=0;i<route.length;i++)pixelPin(g,...route[i],['#de994e','#6b968b','#d4b15d','#c45c45'][i]);
        }else if(kind==='online'){
            landscape(g,'#7997ad','#667b88');track(g,17);track(g,43);miniTrain(g,1,0,51,34,0);miniTrain(g,43,24,51,34,1);box(g,'#293b51',42,19,13,17);box(g,'#abc3c4',47,21,3,12);box(g,'#abc3c4',44,25,9,3);
        }else if(kind==='mastery'){
            box(g,'#304d5b',0,0,96,56);track(g,43);miniTrain(g,3,14,57,38);
            // Brass mechanical station clock with a stamped star.
            box(g,'#172a34',67,4,23,30);box(g,'#b17f43',69,6,19,25);box(g,'#f4dda1',72,9,13,16);
            box(g,'#263746',78,11,2,8);box(g,'#263746',79,18,5,2);box(g,'#a66c36',73,27,11,2);
            box(g,'#f5cb6b',57,5,3,11);box(g,'#f5cb6b',53,9,11,3);box(g,'#fff0bd',57,9,3,3);
        }else if(kind==='workshop'){
            box(g,'#9b8171',0,0,96,56);for(let y=2;y<38;y+=8)for(let x=(y%16?0:8);x<96;x+=16){box(g,'#79645d',x,y,15,1);box(g,'#79645d',x,y,1,7);}
            box(g,'#493f44',0,39,96,17);track(g,43);miniTrain(g,3,14,63,42);
            // Fitted modules have a recognizable pixel wrench, copper gear and workbench.
            box(g,'#2d323d',71,20,19,22);box(g,'#bd9868',72,21,17,5);box(g,'#d5bb87',75,27,11,2);box(g,'#899fa1',79,11,4,17);box(g,'#899fa1',75,10,5,4);box(g,'#899fa1',83,10,5,4);box(g,'#899fa1',76,26,10,3);box(g,'#f3d16f',74,36,10,5);
        }
        // Thin bevel and pixel corner marks are baked into the miniature, not a generic icon container.
        box(g,'#1c2936',0,0,96,1);box(g,'#1c2936',0,55,96,1);box(g,'#1c2936',0,0,1,56);box(g,'#1c2936',95,0,1,56);
    }
    for(const tool of homeScreen.querySelectorAll('.home-tool')){
        const symbol=tool.querySelector(':scope > span[aria-hidden="true"]');if(!symbol)continue;
        let c=symbol.querySelector('canvas');if(!c){c=document.createElement('canvas');c.width=28;c.height=24;c.setAttribute('aria-hidden','true');symbol.replaceChildren(c);}
        const g=ctx(c);g.clearRect(0,0,28,24);g.imageSmoothingEnabled=false;
        if(tool.id==='homeTutorial'||tool.id==='tutorialMechanics'){
            box(g,'#1c2633',2,3,24,19);box(g,'#dbbd79',3,4,22,17);box(g,'#f7e1b4',4,5,9,14);box(g,'#f7e1b4',15,5,9,14);box(g,'#856343',13,4,2,17);for(let y=8;y<18;y+=3){box(g,'#7c6959',6,y,5,1);box(g,'#7c6959',17,y,5,1);}
            if(tool.id==='tutorialMechanics'){box(g,'#294d51',18,12,10,10);box(g,'#b4d2b2',19,13,8,8);box(g,'#335c5e',22,14,2,6);box(g,'#335c5e',20,16,6,2);}
        }else if(tool.id==='homeProfile'){g.drawImage(trainSprite(0,0,skin),0,1,28,19);box(g,'#ad824a',6,20,16,3);box(g,'#ffe19a',7,20,14,1);}
        else if(tool.id==='homeSettings'){for(const [y,x] of [[5,8],[12,17],[19,12]]){box(g,'#8095a1',3,y,22,2);box(g,'#e4be75',x,y-2,5,6);box(g,'#f8e0a6',x,y-2,5,1);}}
    }
}
function animateHomeTrain(){
    if(quiet)return;
    const began=performance.now();let previous=-1;
    function frame(now){
        if(!homeVisible()||homeVisits!==1)return;
        const t=Math.min(1,(now-began)/1150),index=Math.floor(t*28);
        if(index!==previous){paintHomeTrain(22*(1-Math.pow(1-t,2)));previous=index;}
        if(t<1)requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

// Release notes are bundled, not supplied by an untrusted server. Keep each
// entry for users who skip releases; the package contract checks the latest
// entry against the Android manifest. The remote feed only carries a published
// Play version, never code, URLs, account information or installation IDs.
const releaseHistory=Object.freeze([
    {code:44,version:'0.9.13',pl:['Wielka Brytania ma teraz 11 kampanii i 88 tras. Odkrywaj Kornwalię, Walię, Yorkshire, Peak District, Anglię Wschodnią, Devon, Kumbrię i szkockie Lowlands.','Nowe dworce, pocztówki i cztery lokomotywy do zdobycia. Dotychczasowe brytyjskie postępy, nagrody i układy tras pozostają.'],en:['Great Britain now has 11 campaigns and 88 routes. Discover Cornwall, Wales, Yorkshire, the Peak District, East Anglia, Devon, Cumbria and the Scottish Lowlands.','New stations, postcards and four collectible locomotives. Existing British progress, rewards and route layouts are preserved.']},
    {code:43,version:'0.9.12',pl:['Aktualizacja wydania Android; mechanika gry, wyzwania i postępy pozostają takie jak w 0.9.11.'],en:['Android release update; gameplay, challenges and progress remain unchanged from 0.9.11.']},
    {code:42,version:'0.9.11',pl:['11 rodzin wyzwań maszynisty z medalami i dwa kontrakty tygodniowe.','Przejeżdżaj trasy na 4× od startu, ruszaj przed czasem i zdobywaj medale za precyzję, objazdy i inne zadania.','Punkty mistrzostwa są zapisywane lokalnie i nie zmieniają waluty ani zakupów.'],en:['11 driver challenge families with medals and two weekly contracts.','Complete routes at 4× from departure, start early and earn medals for precision, detours and other objectives.','Mastery points are stored locally and do not change currency or purchases.']},
    {code:41,version:'0.9.10',pl:['Usprawnienia narzędzi testowych i testowania tras bez zmiany zapisanych postępów.'],en:['Improved route testing tools without modifying saved progress.']},
    {code:40,version:'0.9.9',pl:['Przyciski menu online i kooperacji mają teraz pikselowe obramowania i przetłoczenia zgodne ze stylem gry.','Pola wyboru, zaproszeń i kontrolki wspólnej dyspozytorni wyglądają spójnie na telefonie i komputerze.'],en:['Online and co-op buttons now use the same pixel-art borders and bevels as the rest of the game.','Selection fields, invitations and shared-dispatch controls have a consistent look on mobile and desktop.']},
    {code:39,version:'0.9.8',pl:['Zapraszaj do kooperacji przez link. Po kliknięciu otworzysz właściwy pokój w aplikacji lub przeglądarce.','Nowe czytelne menu online z osobnymi trybami i przeprojektowaną wspólną dyspozytornią.','Resetuj lokalne postępy w ustawieniach po potwierdzeniu. Konto i ustawienia pozostają; kopia w chmurze jest zachowana, a synchronizacja wstrzymana.'],en:['Invite friends to co-op with a link. Open the correct room in the app or browser.','Redesigned online mode selection and shared dispatch interface.','Reset local progress in settings after confirmation. Your account and preferences remain; cloud backup is preserved and sync is paused.']},
    {code:38,version:'0.9.7',pl:['Nowe węzły kolejowe: dwa lub trzy składy z różnych stacji, wspólne i osobne cele oraz semafory STOP/JEDŹ.','Automatyczny nastawniczy i cofnięcie obrotu nie przerywają wybranych pętli ani objazdów. Nadal poprawiają błędnie ustawione rozjazdy.','Ukończone i odblokowane wcześniej trasy pozostają bez zmian.'],en:['New railway junctions: two or three trains from different stations, shared and separate destinations and STOP/GO signals.','Automatic signalman and undo no longer interrupt chosen loops or detours. They still correct misaligned switches.','Previously completed and unlocked routes are preserved.']},
    {code:37,version:'0.9.6',pl:['Kupione ulepszenia uruchamiają się same w odpowiednich sytuacjach.','Żetony kolejowe zastępują symbole prawdziwych walut. Zachowano wszystkie salda i zakupy.','Warsztat pozostaje przy kupowanym ulepszeniu, a awatar jest widoczny podczas przewijania garderoby.'],en:['Purchased upgrades trigger automatically in appropriate situations.','Rail tokens replace real-money currency symbols. All balances and purchases are preserved.','The workshop stays at the purchased upgrade and the avatar stays visible while browsing wardrobes.']},
    {code:36,version:'0.9.5',pl:['Pocztówki w trybie Turysta i kampanii mają osobną historię. Odblokowanie regionu w kampanii pokaże ciekawostki niezależnie od wcześniejszego zwiedzania.'],en:['Tourist and campaign postcards have separate viewing histories. Unlocking a campaign region now shows its postcard even after a Tourist visit.']},
    {code:35,version:'0.9.4',pl:['Graj online otwiera od razu wyzwanie dnia, prywatne pojedynki i kooperację. Play Games nadal synchronizuje postępy kampanii.'],en:['Play online opens daily challenges, private duels and co-op directly. Play Games still syncs campaign progress.']},
    {code:34,version:'0.9.3',pl:['Przed pierwszą trasą w nowym regionie ciekawostki otwierają się automatycznie po przejściu dalej, także w trybie Turysta.'],en:['Regional postcards open automatically when continuing to the first route in a new region, including Tourist mode.']},
    {code:33,version:'0.9.2',pl:['Pocztówki mogą być teraz aktualizowane bez instalowania nowej wersji gry.','Pobrane opisy i ilustracje są dostępne także offline.'],en:['Regional postcards can now be updated without installing a new game version.','Downloaded descriptions and illustrations remain available offline.']},
    {code:32,version:'0.9.1',pl:['19 nowych pocztówek z ciekawostkami w Polsce, Wielkiej Brytanii i USA.','Westerplatte, Żuraw, Malbork, ruchome wydmy i wiele innych miejsc.'],en:['19 new illustrated postcards across Poland, Great Britain and the USA.','Discover Westerplatte, Gdańsk Crane, Malbork, moving dunes and many more places.']},
    {code:31,version:'0.9.0',pl:['Android: opcjonalne logowanie Play Games i automatyczna synchronizacja kampanii.','Prywatne pojedynki i kooperacja bez konta; dotychczasowe lokalne postępy pozostają.'],en:['Android: optional Play Games sign-in and automatic campaign synchronization.','Private duels and co-op without a game account; your local progress is preserved.']},
    {code:30,version:'0.8.9',pl:['Terminal kontenerowy: steruj suwnicą, chwyć, przesuń i opuść kontener na wagon.','Kontenery mają proporcjonalne rozmiary na placu, haku i wagonie; zielone pola pokazują poprawne dopasowanie.'],en:['Container terminal: move the crane, grab, carry and lower each container onto the wagon.','Proportionate container sizes in the yard, on the hook and wagon; green cells show valid placement.']},
    {code:29,version:'0.8.8',pl:['Nowy samouczek na prawdziwej planszy prowadzi krok po kroku do pierwszego udanego przejazdu.','Menu główne w stylu kolejowych tablic z ilustracjami pixel art.','Turysta wyróżniony w menu, z niezależnym profilem, własnym awatarem i cywilnymi strojami.'],en:['New playable tutorial guides you step by step through your first successful journey.','Railway sign-inspired main menu with original pixel-art illustrations.','Prominent Tourist mode with a separate avatar profile and civilian outfits.']},
    {code:28,version:'0.8.7',pl:['Stacje pasażerskie: otwieraj i zamykaj drzwi w odpowiednich oknach czasowych.','Terminal kontenerowy: zmieść na wagonie wszystkie kontenery, obracaj je i korzystaj z dźwigu.','Układanki rosną od 3 do 8 kontenerów. W trybie Turysta nadal bez presji czasu.'],en:['Passenger stations: open and close doors in the correct time windows.','Container terminal: use the crane to fit and rotate every container onto the wagon.','Loading puzzles grow from 3 to 8 containers. Tourist mode remains free of time pressure.']},
    {code:27,version:'0.8.6',pl:['Tryb Turysta: bez odliczania do startu, ręczne wypuszczanie każdego składu i dowolne zatrzymywanie.','Wszystkie regiony dostępne od początku; trasy w każdym regionie odblokowują się kolejno.','Osobny lokalny postęp bez rankingu i wpływu na normalną kampanię, walutę lub nagrody.'],en:['Tourist mode: no departure countdown, manually dispatch every train and stop or resume as often as you like.','Every region is available from the start; routes within each region unlock in order.','Separate local progress, no ranking or changes to standard campaign rewards, currency or progression.']},
    {code:26,version:'0.8.5',pl:['35 nowych, szczegółowych pocztówek regionalnych, w tym Parowozownia Wolsztyn.','Wolsztyn na rzeczywistych trasach z Poznania i do Leszna; osobna historyczna karta dawnego dworca Leszna.','Nowe plansze z różnymi kształtami objazdów: większość bez pętli, część z pętlą.','Zachowane dotychczasowe plansze, rekordy, zakupy i postępy, także w kopii kampanii.'],en:['35 new detailed regional postcards, including the Wolsztyn steam locomotive depot.','Wolsztyn on real railway connections from Poznań and to Leszno; a historic fact card about the old Leszno station.','New boards with varied detour shapes: most are branch-only, some permit a loop.','Existing boards, records, purchases and progress are preserved, including campaign backup.']},
    {code:25,version:'0.8.4',pl:['136 tras kampanii opartych na prawdziwych połączeniach kolejowych w Polsce, Wielkiej Brytanii i USA.','Nazwy stacji, przydział celów dla A/B/C, 17 ciekawostek o trasach i 12 charakterystycznych dworców w pixel art.','Układy zagadek są fikcyjne. Zachowane dotychczasowe plansze, postępy i zasady gry.'],en:['136 campaign routes based on real rail connections in Poland, Great Britain and the USA.','Real station names and A/B/C destinations, 17 route facts and 12 distinctive pixel-art stations.','Puzzle geometry is fictional. Existing boards, progress and rules are preserved.']},
    {code:24,version:'0.8.3',pl:['Gwiazdki zależą od punktów, czasu, ruchów i premii trasy, nie od samego limitu ruchów.','1 gwiazdka za ukończenie, 2 od 75% i 3 od 90% idealnego wyniku tras wzorcowych.','Ocena działa offline, bez premii warsztatu. Stare rekordy i zasady online pozostają bez zmian.'],en:['Stars depend on score, time, moves and route bonuses, not simply the move limit.','One star for completion, two at 75% and three at 90% of the ideal designed-route reference.','Offline scoring excludes workshop bonuses. Previous records and online rules are preserved.']},
    {code:23,version:'0.8.2',pl:['Z odkrytej karty nagrody wybierzesz lokomotywę lub założysz strój bez otwierania kolekcji.','Wszystkie kupione ulepszenia są automatycznie aktywne na każdej lokomotywie w danym kraju.','Zachowane zakupy, waluty i postępy.'],en:['Select an earned locomotive or wear an outfit directly from its revealed reward card.','All purchased upgrades are automatically active on every locomotive in that country.','Purchases, currencies and progress are preserved.']},
    {code:22,version:'0.8.1',pl:['Kooperacja na żywo: dwa telefony, jedna plansza i wspólny wynik.','Każdy gracz steruje własną strefą torów. Wspólna gotowość, odjazd i pauza.','Prywatny tryb pilotażowy poziomów 1–8, bez konta i czatu.'],en:['Live co-op: two phones, one shared board and score.','Each player controls a track zone. Shared readiness, departure and pause.','Private pilot mode for levels 1–8, without an account or chat.']},
    {code:21,version:'0.8.0',pl:['Animowane instruktaże przy pierwszym napotkaniu nowych mechanik.','Pojedynki: podgląd statusu i przybliżonego postępu rywala na żywo.','Nowa punktacja rankingowa: −100 pkt za każdą nieudaną lub porzuconą próbę.','Ciągłe drogi i żywy ruch samochodów reagujący na rogatki.'],en:['Animated tutorials when you first encounter new mechanics.','Duels: live opponent status and approximate progress.','New ranked scoring: −100 points for each unsuccessful or abandoned attempt.','Continuous roads with traffic that responds to crossing gates.']},
    {code:20,version:'0.7.9',pl:['Rogatki: zamknij w odpowiednim momencie, otwórz po przejeździe.','Postoje pasażerskie z otwieraniem drzwi i odjazdem.','Terminale kontenerowe, załadunek i boczne trasy powrotne.','Dotychczasowe plansze, punkty i zakupy zachowane.'],en:['Crossing gates: close at the right moment and reopen after passage.','Passenger stops with boarding and departure.','Container terminals, loading and optional return routes.','Existing boards, points and purchases are preserved.']},
    {code:19,version:'0.7.8',pl:['Trzy możliwe drogi na trasach kampanii z objazdem: skrót, objazd i pełna pętla.','Trzydrożne rozjazdy i dodatkowe punkty za nowe pola pętli.','Plansze, zapisy i reguły gry online pozostają bez zmian.'],en:['Three viable routes on campaign boards with detours: shortcut, detour and full loop.','Three-way switches and extra points for new tiles on a loop.','Board layouts, saved progress and online rules are unchanged.']},
    {code:18,version:'0.7.7',pl:['Informacja o nowej wersji w menu głównym.','Ekran „Co nowego?” po aktualizacji oraz historia zmian.','Opcjonalne sprawdzanie aktualizacji bez logowania.'],en:['New release notice in the main menu.','A “What’s new?” screen after updating and a release history.','Optional update checks without signing in.']},
    {code:17,version:'0.7.6',pl:['Punktacja za tory, ruchy, pozostały czas i stacje dodatkowe.','Waluta zależy od wyniku; powtórki dają tylko różnicę.','Dotychczasowe postępy, nagrody i zakupy zachowane.'],en:['Score breakdown for tracks, moves, remaining time and bonus stations.','Currency depends on performance; replays only earn improvements.','Existing progress, rewards and purchases are preserved.']}
]);
const currentRelease=releaseHistory[0],releaseChannel='internal';
const releaseSeenKey='zwrotnica:release:seen',releaseOptKey='zwrotnica:release:checks';
const releaseNative=location.hostname==='appassets.androidplatform.net';
// The packaged Android WebView retains its original layout contract.
const responsiveWeb=!releaseNative;
if(responsiveWeb)document.documentElement.classList.add('web-responsive');
const releaseText=(pl,en)=>gameLanguage==='pl'?pl:en;
const releaseRead=k=>{try{return localStorage.getItem(k)}catch{return null}};
const releaseWrite=(k,v)=>{try{localStorage.setItem(k,String(v));return true}catch{return false}};
let releaseSeen=Number(releaseRead(releaseSeenKey))||0,releaseConsent=releaseRead(releaseOptKey)==='yes';
let releaseInstall=null,releaseAvailable=null,releaseStatus='idle',releaseRequest=null,releaseLastCheck=-Infinity;
function releaseLabels(){
    $('#homeRelease').textContent=releaseText('Co nowego?','What’s new?')+' · '+currentRelease.version;
    $('#homeUpdate').hidden=!releaseAvailable;
    $('#homeUpdateTitle').textContent=releaseText('Nowa wersja ','New version ')+(releaseAvailable?.version||'');
    $('#homeUpdateHint').textContent=releaseText('Sprawdź aktualizację w Google Play','Check the update in Google Play');
    const status=$('#releaseStatus');
    if(status){
        status.textContent=releaseStatus==='checking'?releaseText('Sprawdzam…','Checking…'):
            releaseStatus==='error'?releaseText('Nie udało się sprawdzić. Spróbuj ponownie.','Could not check. Try again.'):
            releaseAvailable?releaseText('W Google Play opublikowano: ','Published on Google Play: ')+releaseAvailable.version+' · '+releaseText('Sklep potwierdzi dostępność dla Twojego konta.','The store will confirm availability for your account.'):
            releaseStatus==='current'?releaseText('Nie ma nowszego ogłoszonego wydania.','No newer published release announced.'):
            releaseText('Sprawdź, czy opublikowano nową wersję.','Check whether a newer release was published.');
        $('#releaseStore').hidden=!releaseAvailable;
        $('#releaseCheck').disabled=releaseStatus==='checking';
        $('#releaseToggle').textContent=releaseConsent?releaseText('Wyłącz automatyczne sprawdzanie','Turn off automatic checks'):releaseText('Włącz automatyczne sprawdzanie','Enable automatic checks');
        $('#releaseToggle').setAttribute('aria-pressed',String(releaseConsent));
    }
}
function releaseCheck(manual=false){
    // No requests on an offline install or from a new player without a
    // deliberate action. Check only for a Play-installed native build.
    if(!releaseInstall?.play||(!manual&&!releaseConsent)||releaseRequest)return;
    if(!manual&&performance.now()-releaseLastCheck<6*60*60*1000)return;
    const controller=new AbortController();releaseRequest=controller;releaseLastCheck=performance.now();
    releaseStatus='checking';releaseLabels();
    const timeout=setTimeout(()=>controller.abort(),6000);
    fetch('https://switchyard.srv1201847.hstgr.cloud/api/v1/play-release',{
        method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal
    }).then(async r=>{
        if(!r.ok)throw Error('release unavailable');
        const feed=await r.json(),item=feed?.schema===1?feed[releaseChannel]:undefined;
        if(!item||!Number.isSafeInteger(item.code)||item.code<1||item.code>2147483647||typeof item.version!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(item.version))throw Error('invalid release');
        if(releaseRequest!==controller)return;
        releaseAvailable=item.code>currentRelease.code?{code:item.code,version:item.version}:null;
        releaseStatus='current';
    }).catch(()=>{if(releaseRequest===controller){releaseAvailable=null;releaseStatus='error'}}).finally(()=>{
        clearTimeout(timeout);if(releaseRequest===controller){releaseRequest=null;releaseLabels();}
    });
}
function releaseToggle(){
    releaseConsent=!releaseConsent;
    releaseWrite(releaseOptKey,releaseConsent?'yes':'no');
    if(releaseConsent){releaseLastCheck=-Infinity;releaseCheck(true);releaseLabels();}
    else{
        const pending=releaseRequest;releaseRequest=null;if(pending)pending.abort();
        releaseAvailable=null;releaseStatus='idle';releaseLabels();
    }
}
function releaseShow(since=0){
    const history=releaseHistory.filter(r=>r.code>since);
    const notes=(history.length?history:[currentRelease]).map(r=>'<h3 class="release-caption">'+releaseText('Wersja ','Version ')+r.version+'</h3><ul class="release-list">'+(gameLanguage==='pl'?r.pl:r.en).map(t=>'<li>'+t+'</li>').join('')+'</ul>').join('');
    show(releaseText('Co nowego?','What’s new?'),notes+
        '<section class="release-checks"'+(!releaseInstall?.play?' hidden':'')+'><p>'+releaseText('Sprawdzanie pobiera tylko publiczną informację o wersji z serwera gry (bez konta). Aktualizację instaluje Google Play. Możesz wyłączyć automatyczne sprawdzanie w dowolnym momencie.','Checking retrieves only public release metadata from the game server, without an account. Google Play installs the update. You can turn automatic checks off any time.')+'</p>'+
        '<p id="releaseStatus" role="status"></p><a id="releaseStore" class="key gold" href="https://play.google.com/store/apps/details?id=pl.zwrotnica.game" hidden>'+releaseText('Otwórz Google Play','Open Google Play')+'</a>'+
        choice('releaseCheck',releaseText('Sprawdź teraz','Check now'),false)+choice('releaseToggle',releaseText('Włącz automatyczne sprawdzanie','Enable automatic checks'),false)+'</section>'+
        choice('releaseBack',releaseText('Wróć do gry','Return to game')),dismiss);
    $('#releaseBack').onclick=dismiss;$('#releaseCheck').onclick=()=>releaseCheck(true);
    $('#releaseToggle').onclick=releaseToggle;releaseLabels();
}
function releaseHome(){
    releaseLabels();
    if(releaseNative&&!releaseInstall)return; // Wait for the local package facts.
    if(!homeVisible()||document.querySelector('dialog[open]'))return;
    if(releaseSeen<currentRelease.code){
        const previous=releaseSeen;
        // An upgrade from a build predating this feature has no marker.
        // On Android, PackageInfo distinguishes it from a first install.
        const upgraded=previous>0||releaseNative&&releaseInstall.updated;
        releaseSeen=currentRelease.code;releaseWrite(releaseSeenKey,releaseSeen);
        if(upgraded&&!new URL(location.href).searchParams.has('duel'))releaseShow(previous||currentRelease.code-1);
    }
    releaseCheck();
}
window.addEventListener('message',e=>{
    if(!releaseNative||typeof e.data!=='string')return;
    const m=/^switchyard-native-release:(\d+):([01]):([01])$/.exec(e.data);
    if(!m||Number(m[1])!==currentRelease.code||releaseInstall)return;
    releaseInstall={updated:m[2]==='1',play:m[3]==='1'};
    if(homeVisible())releaseHome();
});

function showHome(skipCloud=false){
    if(developerRun){
        difficulty=developerRun.previousDifficulty;developerRun=null;
        withoutMechanicIntro(()=>{
            const last=playLast();
            if(last?.id==='classic'){campaignId=null;reset(Math.min(last.stage,levels.length-1),false);}
            else {const route=last&&playAvailable(last.id)?last:playResume();campaignId=route.id;campaignStage=Math.min(route.stage,playUnlocked(route.id));reset(campaignById(campaignId).tiers[campaignStage],false);}
        });
    }
    if(onboarding){finishTutorial(true);return;}
    clearPracticeLink();
    if(modal.open)modal.close();
    showMobileMenu(false);paused=true;onlineAccumulator=0;syncPlayback();
    gameScreen.hidden=true;homeScreen.hidden=false;
    if(homeVisits++)$('.home-hero').classList.add('home-still');
    const total=playTotals();
    $('#homeRoutes').textContent=total.completed+'/'+total.total;
    $('#homeStars').textContent='★ '+total.stars+'/'+(total.total*3);
    $('#homeCollection').textContent=collectionCount(campaignProgress)+'/'+locomotiveCollection.length;
    const visiting=touristMode();
    updateWorkshopHome();
    if(!visiting)updateCollectionNotice();
    $('#homeTourist').disabled=onlineActive();
    $('#homeTourist').setAttribute('aria-pressed',String(visiting));
    $('#homeTouristTitle').textContent=tr(visiting?'Wróć do trybu maszynisty':'Tryb turysty');
    $('#homeTouristHint').textContent=tr(visiting?'Twoje kolejowe postępy czekają':'Zwiedzaj wszystkie regiony bez presji czasu');
    homeScreen.classList.toggle('tourist-home',visiting);
    $('#homeCollection').parentElement.hidden=visiting;
    $('#homeWorkshop').hidden=visiting;
    $('#homeMastery').hidden=visiting;$('#homeMastery').disabled=onlineActive();
    $('#homeMasteryTitle').textContent=masteryText('Wyzwania maszynisty','Driver challenges');
    $('#homeMasteryHint').textContent=masteryPoints(campaignProgress,readMastery(campaignProgress))+' '+masteryText('pkt mistrzostwa','mastery pts');
    $('#homeProfile').hidden=visiting;
    window.SwitchyardOnline?.cloudLabel?.();if(!touristMode()&&skipCloud!==true)window.SwitchyardOnline?.campaignChanged?.();
    const country=countryById(gameCountry);
    $('#homeCountry').textContent=country.flag+' '+tr(country.name)+' ▾';
    $('#homeCountry').disabled=onlineActive();$('#homeTutorial').disabled=onlineActive();
    paintDriverHome();paintHomeMenuArt();
    $('#homeCampaigns strong').textContent=tr(visiting?'Mapa podróży':'Kampanie');
    $('#homeCampaignHint').textContent=(visiting?tr('Turysta')+' · ':'')+country.cities.map(tr).join(' → ');
    $('#homePlayLabel').textContent=tr(visiting?(playTotals().completed||playClassicStars().length||moves||mode==='run'?'Kontynuuj zwiedzanie':'Zwiedzaj'):(hasProgress()?'Kontynuuj':'Zagraj'));
    const last=playLast();
    $('#homePlayHint').textContent=onlineActive()?tr('Wróć do wyzwania'):['count','run'].includes(mode)?tr('Wznów bieżącą trasę'):hasProgress()&&last?.id&&last.id!=='classic'&&campaignById(last.id)?(campaignRouteInfo(gameCountry,last.id,Math.max(0,Math.min(last.stage,playUnlocked(last.id))))?.name||tr(campaignCity(last.id))):tr(visiting?'Wybierz trasę lub zwiedzaj od początku':hasProgress()?'Wróć na swoją trasę':'Twój pierwszy odjazd');
    homeScreen.scrollTop=0;
    paintHomeTrain();if(homeVisits===1)animateHomeTrain();
    $('#homePlay').focus({preventScroll:true});releaseHome();
}
function enterGame(){homeScreen.hidden=true;gameScreen.hidden=false;}
function resumeCurrent(){
    const info=currentRouteInfo();
    if(mode==='ready'&&campaignId&&(shouldIntroduceRegion(campaignId,campaignStage)||info?.card&&!routeFactSeen(campaignId,campaignStage))){openCampaignRoute(campaignId,campaignStage,showHome);return;}
    enterGame();
    if(mode==='won'&&!onlineActive()&&!practice){
        const last=playLast();
        if(last?.id==='classic')startClassic(Math.min(last.stage,levels.length-1));
        else if(last&&playAvailable(last.id))openCampaignRoute(last.id,Math.min(last.stage,playUnlocked(last.id)),showHome);
        else {const next=playResume();openCampaignRoute(next.id,next.stage,showHome);}
    }else if(mode==='lost')retry();
    else if(mode==='won')result();
    else if(mode==='ready'&&!onlineActive())reset(level,practice,l);
    else {dismiss();resize();}
}
// A real, small, deterministic training board with an actual connected bend.
// No normal progression, records, country selection, or online state is used.
function tutorialBoard(){
    const grid=Array(24).fill('.');
    const path=[6,7,8,14,15,16,17],turns='5520555';
    for(let i=0;i<path.length;i++)grid[path[i]]=turns[i];
    grid[7]='4';grid[8]='3';grid[14]='3';
    return {w:6,h:4,start:1,m:3,services:[{path,turns,end:2}],detour:null,bonus:null,gate:null,sw:null,grid:grid.join('')};
}
// Capture the dormant game, not its durable save. Returning from a replay
// restores even a paused moving train, including occupancy and task progress.
function captureTutorialRun(){
    const prior={level,l,tiles,terrain,mode,moves,hints,remaining,limit,speed,elapsed,stageT,originalPlanningLimit,departureRemaining,scoreReference,
        occupied,fleet,issue,culprit,finished,practice,focused,effect,stationVisited,bridgeOpen,newRecord,campaignId,campaignStage,difficulty,
        previousDifficulty,newRewards,revealedRewards:new Set(revealedRewards),newRegions,onlineAccumulator,playbackRate,operation,streetTraffic,streetArt,masteryLaunch,masteryRun,masteryNotice,
        rotated:new Map(rotated),runWorkshop,zoomed};
    return ()=>{({level,l,tiles,terrain,mode,moves,hints,remaining,limit,speed,elapsed,stageT,originalPlanningLimit,departureRemaining,scoreReference,
        occupied,fleet,issue,culprit,finished,practice,focused,effect,stationVisited,bridgeOpen,newRecord,campaignId,campaignStage,difficulty,
        previousDifficulty,newRewards,revealedRewards,newRegions,onlineAccumulator,playbackRate,operation,streetTraffic,streetArt,masteryLaunch,masteryRun,masteryNotice,rotated,runWorkshop,zoomed}=prior);};
}
const tutorialMoves=[
    {tile:17,sign:0,need:5},
    {tile:7,sign:1,need:5},
    {tile:8,sign:-1,need:2},
    {tile:14,sign:1,need:0}
];
function tutorialDirective(){
    if(onboarding.failed)return tr('Spróbuj ponownie — połącz podświetlone tory.');
    const right=touchControls?'Dotknij krótko tor, aby obrócić w prawo.':'Kliknij podświetlony tor lewym przyciskiem (obrót w prawo).';
    if(onboarding.wrongDirection&&onboarding.step===2)return tr(touchControls?'Przytrzymaj tor dłużej — krótki dotyk obraca w prawo.':'Użyj prawego przycisku myszy albo Shift+Enter, aby obrócić w lewo.');
    return [
        tr(touchControls?'Pociąg A jedzie do stacji A. Dotknij podświetlonego toru przy stacji.':'Pociąg A jedzie do stacji A. Kliknij podświetlony tor przy stacji.'),
        tr(right)+' '+tr('Ustaw tor na wprost.'),
        tr(touchControls?'Przytrzymaj podświetlony zakręt, aby obrócić go w lewo.':'Kliknij prawym przyciskiem podświetlony zakręt, aby obrócić go w lewo.'),
        tr(right)+' '+tr('Połącz drugi zakręt.'),
        tr('Wszystkie tory połączone. Naciśnij Odjazd.'),
        tr('Obserwuj, jak pociąg dojeżdża do stacji.'),
        tr('Udało się! Pociąg dotarł do stacji.')
    ][onboarding.step];
}
function syncTutorialStep(focus=false){
    const active=!!onboarding,guide=$('#tutorialGuide'),skip=$('#tutorialSkip'),done=$('#tutorialStart');
    document.body.classList.toggle('onboarding',active);
    guide.hidden=!active;skip.hidden=!active;done.hidden=!active||(!onboarding.failed&&onboarding.step!==6);
    if(!active)return;
    const complete=onboarding.step===6,launch=onboarding.step===4,step=tutorialMoves[onboarding.step];
    const label=complete?'✓':Math.min(5,onboarding.step+1)+' / 5';
    $('#tutorialStep').textContent=label;
    const message=tutorialDirective();if($('#tutorialHint').textContent!==message)$('#tutorialHint').textContent=message;
    $('#tutorialKeyboard').hidden=touchControls||!step||step.sign===0;
    $('#tutorialKeyboard').textContent=tr('Klawiatura: Enter w prawo, Shift+Enter w lewo.');
    done.textContent=onboarding.failed?tr('Spróbuj ponownie'):onboarding.continueGame?tr('Ruszajmy!'):tr('Wróć do menu');
    skip.textContent=tr(onboarding.continueGame?'Pomiń samouczek':'Wyjdź z samouczka');
    $('#go').disabled=!launch;
    $('#go').hidden=complete||onboarding.failed;
    $('#go').classList.toggle('tutorial-target',launch);
    for(const cell of board.querySelectorAll('button[data-i]')){
        const target=!!step&&Number(cell.dataset.i)===step.tile;
        cell.classList.toggle('tutorial-target',target);
        cell.disabled=!target;
        if(target)cell.setAttribute('aria-current','step');else cell.removeAttribute('aria-current');
    }
    if(focus){
        const target=step?board.querySelector('[data-i="'+step.tile+'"]'):launch?$('#go'):complete||onboarding.failed?done:null;
        target?.focus({preventScroll:true});
    }
}
function restartTutorial(){
    if(!onboarding)return;
    onboarding.step=0;onboarding.failed=false;onboarding.wrongDirection=false;
    reset(0,true,tutorialBoard());syncTutorialStep(true);
}
function openTutorial(continueGame=false){
    if(onlineActive()||onboarding)return;
    cancelAnimationFrame(mechanicGuideFrame);
    onboarding={step:0,failed:false,continueGame:continueGame===true,restore:captureTutorialRun()};
    campaignId=null;campaignStage=0;
    document.body.classList.add('onboarding');
    restartTutorial();
}
function finishTutorial(forceHome=false){
    if(!onboarding)return;
    const previous=onboarding;
    onboarding=null;rememberTutorial();clearTimeout(tipTimeout);
    previous.restore();resetSignals();
    // Restore the actual prior board and HUD; no saved route is written.
    syncTutorialStep();
    $('#go').hidden=false;$('#go').classList.remove('tutorial-target');
    document.body.dataset.theme=currentTheme();
    $('#difficulty').disabled=onlineActive()||!!developerRun;$('#shuffle').disabled=onlineActive()||!!campaignId;
    $('#difficulty').dataset.mode=difficulty;$('#difficultyName').textContent=tr(offlineDifficulties[difficulty].name);
    $('#difficulty').setAttribute('aria-label',tr('Poziom trudności: ')+tr(offlineDifficulties[difficulty].name)+tr('. Zmień trudność'));
    $('#moves').hidden=fleet.length>1;$('#dispatch').hidden=fleet.length===1;
    $('#queue').innerHTML=fleet.map(f=>'<span id="car'+f.id+'" class="car"></span>').join('');
    $('#levelLabel').textContent=stageName();lettering($('#num'),pad(stageIndex()+1),'#fff3d3');lettering($('#total'),'/'+stageCount(),'#a6b8d2');
    $('#levels').title=tr('Plansza ')+l.w+' × '+l.h+' · '+tr('Kampanie i trening');
    $('#levels').setAttribute('aria-label',stageName()+' '+(stageIndex()+1)+' / '+stageCount()+'. '+$('#levels').title);
    terrain=fixedBoard(l,tiles,level,portrait,currentTheme());timerIcon='';
    updateNamedRoute();updateMission();updateNumbers();updateQueue();syncOperation();layout();action();timer();defaultTip();paint();
    if(previous.continueGame&&!forceHome)resumeCurrent();else showHome(true);
}
function campaignCity(id){return internationalCountryMaps[gameCountry].places[campaignList.findIndex(c=>c.id===id)]?.city||''}
function countryPicker(back=showHome){
    if(onlineActive())return;
    show(tr('Wybierz kraj'),'<p>'+tr('Każdy kraj ma własną mapę, trasy, kolekcję i żetony kolejowe. Postępy i saldo zapisują się osobno.')+'</p><div class="country-options">'+countryList.map(country=>'<button class="campaign-card country-option" data-country="'+country.id+'" aria-pressed="'+(gameCountry===country.id)+'"><span class="country-flag">'+country.flag+'</span><span class="campaign-info"><strong>'+tr(country.name)+'</strong><small>'+country.cities.map(tr).join(' → ')+' · '+countryCurrency[country.id]+'</small></span><span aria-hidden="true">'+(gameCountry===country.id?'✓':'›')+'</span></button>').join('')+'</div>'+choice('country-back',tr('Wróć'),false),back);
    modal.querySelectorAll('[data-country]').forEach(button=>button.onclick=()=>{
        const next=button.dataset.country;
        if(next!==gameCountry){
            if(!touristMode())saveCampaignProgress(campaignProgress);
            selectCampaignCountry(next);
            campaignProgress=loadCampaignProgress();touristProgress=loadTouristProgress();
            if(modal.open)modal.close();
            const last=playLast();
            if(last?.id==='classic')startClassic(last.stage);
            else {const route=last&&playAvailable(last.id)?last:playResume();startCampaign(route.id,Math.min(route.stage,playUnlocked(route.id)));}
            showHome();
        }
        back();
    });
    $('#country-back').onclick=back;
}
function paintDriverHome(){
    const canvas=$('#homeDriverArt');
    canvas.width=64;canvas.height=64;
    const visiting=touristMode(),profile=visiting?touristProfile:driverProfile;
    ctx(canvas).drawImage(driverAvatarSprite(profile),0,0);
    $('#homeDriverName').textContent=visiting?touristName(profile):driverName(profile);
    $('#homeAvatarRole').textContent=tr(visiting?'Profil turysty':'Profil maszynisty');
    $('#homeDriver').setAttribute('aria-label',tr(visiting?'Profil turysty':'Twój profil'));
}
function driverPicker(back=showHome){
    const visiting=touristMode(),draft={...(visiting?touristProfile:driverProfile)};
    const names={title:visiting?['Bez określenia','Turystka (ona)','Turysta (on)']:['Bez określenia','Maszynistka (ona)','Maszynista (on)'],face:['Okrągła','Kwadratowa','Owalna','Sercowata'],hair:['Krótkie','Zaczesane','Kręcone','Długie','Bez włosów','Bob','Warkocze','Kucyk'],skin:['Jasna','Ciepła','Opalona','Brązowa','Ciemna'],hairColor:['Brązowe','Kasztanowe','Czarne','Śliwkowe','Blond','Rude','Siwe','Białe'],facialHair:['Brak','Krótki zarost','Wąsy','Broda'],accessory:['Brak','Okulary','Piegi']};
    const options=(key,label)=>'<fieldset class="driver-options"><legend>'+tr(label)+'</legend><div>'+driverAppearance[key].map((id,i)=>'<button type="button" class="driver-option" data-driver-key="'+key+'" data-driver-value="'+id+'" aria-pressed="'+(draft[key]===id)+'">'+(key==='skin'||key==='hairColor'?'<span class="skin-dot '+(key==='skin'?'skin-':'hair-')+id+'" aria-hidden="true"></span>':'')+tr(names[key][i])+'</button>').join('')+'</div></fieldset>';
    const uniforms=(visiting?touristOutfits:driverUniforms).map(uniform=>{
        const progress=visiting?{unlocked:true,value:0}:driverUniformProgress(uniform),country=uniform.country?countryById(uniform.country):null;
        return '<button class="driver-uniform '+(progress.unlocked?'':'locked')+'" data-uniform="'+uniform.id+'" aria-pressed="'+(draft.uniform===uniform.id)+'" '+(progress.unlocked?'':'disabled')+'><canvas width="64" height="64" aria-hidden="true"></canvas><strong>'+(country?country.flag+' ':'')+tr(uniform.name)+'</strong><small>'+(uniform.goal?progress.value+'/'+uniform.goal+' '+tr('tras'):tr('Dostępny'))+'</small></button>';
    }).join('');
    show(tr(visiting?'Profil turysty':'Twój profil'),'<div class="driver-hero'+(visiting?' tourist-hero':'')+'"><canvas id="driverPreview" width="64" height="64" aria-hidden="true"></canvas><div><label for="driverName">'+tr('Imię postaci')+'</label><input id="driverName" maxlength="24" autocomplete="off" placeholder="'+tr('Imię postaci')+'"><small>'+tr(visiting?'Twój turysta ma osobny wygląd i imię, zapisane tylko na tym urządzeniu.':'Imię i awatar pozostają na tym urządzeniu.')+'</small></div></div>'+
        '<div class="driver-editor">'+options('title','Jak Cię nazywać?')+options('face','Kształt twarzy')+options('skin','Karnacja')+options('hair','Fryzura')+options('hairColor','Kolor włosów')+options('facialHair','Zarost')+options('accessory','Dodatki')+
        '<h3>'+tr('Garderoba')+'</h3><p>'+tr(visiting?'Wybierz swobodny strój na podróż. Garderoba maszynisty pozostaje bez zmian.':'Zdobywaj stroje z epok kolejowych w każdym kraju. Odblokowane stroje możesz nosić wszędzie.')+'</p><div class="driver-wardrobe">'+uniforms+'</div>'+
        choice('saveDriver',tr('Zapisz profil'))+choice('driverBack',tr('Wróć do menu'),false)+'</div>',back);
    $('#driverName').value=draft.name;
    function draw(){
        ctx($('#driverPreview')).clearRect(0,0,64,64);
        ctx($('#driverPreview')).drawImage(driverAvatarSprite(draft),0,0);
        modal.querySelectorAll('[data-driver-key]').forEach(button=>button.setAttribute('aria-pressed',String(draft[button.dataset.driverKey]===button.dataset.driverValue)));
        modal.querySelectorAll('[data-uniform]').forEach(button=>{
            button.setAttribute('aria-pressed',String(draft.uniform===button.dataset.uniform));
            const c=button.querySelector('canvas'),g=ctx(c);g.clearRect(0,0,64,64);g.drawImage(driverAvatarSprite({...draft,uniform:button.dataset.uniform}),0,0);
        });
    }
    modal.querySelectorAll('[data-driver-key]').forEach(button=>button.onclick=()=>{draft[button.dataset.driverKey]=button.dataset.driverValue;draw()});
    modal.querySelectorAll('[data-uniform]:enabled').forEach(button=>button.onclick=()=>{draft.uniform=button.dataset.uniform;draw()});
    $('#saveDriver').onclick=()=>{draft.name=$('#driverName').value;if(visiting)touristProfile=saveTouristProfile(draft);else driverProfile=saveDriver(draft);showHome()};
    $('#driverBack').onclick=showHome;
    draw();
}
function prepareModeRoute(){
    const last=playLast();
    if(last?.id==='classic'||(!last&&gameCountry==='pl'&&playClassicStars().length)){
        const stage=Math.min(last?.stage??playClassicStars().length,playClassicStars().length,levels.length-1);
        campaignId=null;if(touristMode())rememberPlayRoute('classic',stage);reset(stage,false);
    }else{
        const route=last&&playAvailable(last.id)?last:playResume();
        campaignId=route.id;campaignStage=Math.min(route.stage,playUnlocked(route.id));
        if(touristMode())rememberPlayRoute(campaignId,campaignStage);
        reset(campaignById(campaignId).tiers[campaignStage],false);
    }
}
function toggleHomeTourist(){
    if(!homeVisible()||onlineActive())return;
    const target=touristMode()?driverDifficulty:'tourist';
    const apply=()=>{difficulty=target;save();withoutMechanicIntro(()=>{prepareModeRoute();showHome()})};
    if(mode==='count'||mode==='run'||mode==='ready'&&moves>0){
        show(tr('Zmienić tryb gry?'),'<p>'+tr('Zmiana trybu rozpocznie trasę od nowa i przełączy osobne postępy. Dotychczasowe zapisane wyniki pozostaną.')+'</p>'+choice('switch-mode',tr('Zmień tryb'))+choice('cancel-mode',tr('Wróć'),false),showHome);
        $('#switch-mode').onclick=apply;$('#cancel-mode').onclick=showHome;
    }else apply();
}
function homeSettings(){
    show(tr('Ustawienia'),'<p>'+tr('Dźwięk')+': '+tr(sound?'Włączony':'Wyłączony')+'</p>'+choice('homeSound',tr(sound?'Wyłącz dźwięk':'Włącz dźwięk'),false)+
        '<p>'+tr('Trudność')+': '+tr(offlineDifficulties[difficulty].name)+'</p>'+choice('homeDifficulty',tr('Poziom trudności'),false)+
        '<p>'+tr('Wybierz język')+'</p>'+choice('homeLanguage','PL / EN',false)+choice('settingsCountry',tr('Wybierz kraj'),false)+choice('resetProgress',tr('Resetuj postępy'),false)+(developerAuthorized()&&!onlineActive()?choice('developerUnlock',devText('Odblokuj wszystkie trasy','Unlock all routes'),false):'')+choice('homeSettingsBack',tr('Wróć do menu'),false)+(window.SwitchyardPlayGamesBackup?.developerPairAvailable?.()?'<button id="developerVersion" type="button" class="home-release-link">'+devText('Wersja ','Version ')+currentRelease.version+'</button>':''));
    $('#homeSound').onclick=()=>{$('#sound').click();homeSettings()};
    $('#homeDifficulty').disabled=onlineActive();
    $('#homeDifficulty').onclick=()=>chooseDifficulty(homeSettings);
    $('#homeLanguage').onclick=()=>languagePicker(homeSettings);
    $('#settingsCountry').disabled=onlineActive();$('#settingsCountry').onclick=()=>countryPicker(homeSettings);
    $('#resetProgress').disabled=onlineActive()||!!onboarding;
    $('#resetProgress').onclick=confirmProgressReset;
    if($('#developerUnlock'))$('#developerUnlock').onclick=()=>developerRegions(homeSettings);
    if($('#developerVersion')){
        let taps=0,lastTap=0;
        $('#developerVersion').onclick=()=>{const now=Date.now();taps=now-lastTap>1500?1:taps+1;lastTap=now;if(taps>=7){taps=0;window.SwitchyardPlayGamesBackup?.developerPair?.();}};
    }
    $('#homeSettingsBack').onclick=dismiss;
}
// Preview latest geometry from the player's existing salt without migrating real saves.
function developerLayout(){return createCampaignProgress({version:1,layoutSeed:campaignProgress.layoutSeed,geometryVersion:3},3,3);}
function developerBoard(id,stage,layout=developerLayout()){return campaignLoopBoard(campaignBoard(id,stage,layout).board);}
function developerRegions(back=homeSettings){
    if(!developerAuthorized()||onlineActive()){showHome();return;}
    show(devText('Tryb deweloperski','Developer preview'),'<p>'+devText('Wszystkie trasy w wybranym kraju. Wyniki, żetony i postępy nie są zapisywane.','All routes in the selected country. Scores, tokens and progress are not saved.')+'</p>'+campaignList.map(c=>'<button class="key" data-developer-region="'+c.id+'">'+routeEscape(tr(c.name))+'</button>').join('')+choice('developer-back',tr('Wróć'),false),back);
    for(const b of modal.querySelectorAll('[data-developer-region]'))b.onclick=()=>developerRoutes(b.dataset.developerRegion,back);
    $('#developer-back').onclick=back;
}
function developerRoutes(id,back=homeSettings){
    if(!developerAuthorized()||onlineActive()){showHome();return;}
    const c=campaignById(id);if(!c)return;const layout=developerLayout();
    show(devText('TEST: ','TEST: ')+tr(c.name),'<p>'+devText('Wybierz dowolną planszę, niezależnie od postępów.','Choose any board, regardless of progress.')+'</p><div class="campaign-pick">'+c.tiers.map((tier,stage)=>{
        const board=developerBoard(id,stage,layout),raw=campaignRouteInfo(gameCountry,id,stage),info=board.signals?junctionRouteInfo(raw,board,gameCountry,id):raw;
        return '<button class="key" data-developer-stage="'+stage+'">'+pad(stage+1)+'<strong class="route-card-name">'+routeEscape(info.name)+'</strong>'+(board.signals?'<span class="size">🚦 '+tr('Semafory')+'</span>':'')+'<span class="size">'+board.services.length+' '+tr('pociągi')+'</span></button>';
    }).join('')+'</div>'+choice('developer-regions',tr('Wróć'),false),()=>developerRegions(back));
    for(const b of modal.querySelectorAll('[data-developer-stage]'))b.onclick=()=>startDeveloperRoute(id,Number(b.dataset.developerStage),layout);
    $('#developer-regions').onclick=()=>developerRegions(back);
}
function startDeveloperRoute(id,stage,layout=developerLayout()){
    if(!developerAuthorized()||onlineActive()||!campaignById(id)||!Number.isInteger(stage)||stage<0||stage>=campaignById(id).tiers.length)return;
    developerRun={previousDifficulty:developerRun?.previousDifficulty??difficulty};
    if(touristMode())difficulty=driverDifficulty;
    campaignId=id;campaignStage=stage;reset(campaignById(id).tiers[stage],false,developerBoard(id,stage,layout));
}
function developerAccessChanged(){
    if(developerAuthorized()){if(modal.open&&$('#homeSettingsBack'))homeSettings();return;}
    if(developerRun||modal.open&&($('#developerUnlock')||modal.querySelector('[data-developer-stage],[data-developer-region]')))showHome();
}
function confirmProgressReset(){
    if(!homeVisible()||onlineActive()||onboarding)return;
    show(tr('Zresetować postępy?'),'<p>'+tr('Rozpoczniesz od początku we wszystkich krajach. Usuniesz lokalne wyniki kampanii, turysty i treningu, żetony, odblokowane lokomotywy i stroje, odznaki oraz ulepszenia. Samouczki i ciekawostki pojawią się ponownie.')+'</p><p>'+masteryText('Usuniesz też lokalne punkty i medale wyzwań maszynisty.','Local driver challenge points and medals will also be removed.')+'</p><p>'+tr('Zachowasz konto, imię i wygląd postaci oraz ustawienia. Mundur i lokomotywa wrócą do wersji startowych.')+'</p><p>'+tr('Reset dotyczy tylko tego urządzenia i jest trwały. Synchronizacja zostanie wstrzymana, a istniejąca kopia w chmurze pozostanie bez zmian. Wznowienie synchronizacji lub przywrócenie kopii może odzyskać wcześniejsze postępy.')+'</p><p id="resetProgressNotice" role="status"></p>'+choice('cancelProgressReset',tr('Anuluj'),false)+choice('confirmProgressReset',tr('Tak, resetuj postępy')),homeSettings);
    $('#cancelProgressReset').onclick=homeSettings;
    $('#confirmProgressReset').onclick=resetLocalProgress;
}
function resetLocalProgress(){
    if(!homeVisible()||onlineActive()||onboarding)return;
    const notice=$('#resetProgressNotice');
    if(window.SwitchyardOnline?.progressResetReady?.()===false||window.SwitchyardPlayGamesBackup?.progressResetReady?.()===false){
        notice.textContent=tr('Trwa synchronizacja lub odzyskiwanie. Zaczekaj na zakończenie i spróbuj ponownie.');return;
    }
    // Explicit, narrow whitelist. Never clear storage, identity, ranked
    // results/pending attempts, prior recovery copies, settings or preferences.
    // Persist both cloud pauses BEFORE deleting any progression. The changes
    // below are synchronous, so no sync callback can interleave them in this tab.
    const driver={...normalizeProfileAppearance(driverProfile),uniform:'classic'};
    const fresh=Object.fromEntries(countryList.map(c=>[c.id,cloudNormalizeCampaign(c.id,null)]));
    const changes=new Map([
        ['switchyard:campaign-cloud:1',null],
        ...(window.SwitchyardPlayGamesPilot===true?[['switchyard:pgs-sync-paused:1','yes']]:[]),
        ['switchyard:progress-reset:1',JSON.stringify('yes')],
        ...countryList.flatMap(c=>[[campaignStorageKey(c.id),JSON.stringify(fresh[c.id])],['switchyard:tourist:v1:'+c.id,null]]),
        ...Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>/^switchyard:mastery:v1:(pl|gb|us):[1-9]\d{0,9}$/.test(k||'')).map(k=>[k,null]),
        [storeKey,JSON.stringify({stars:[],sound,difficulty,driverDifficulty,records:[]})],
        [driverKey,JSON.stringify(driver)],
        [tutorialKey,null],[mechanicGuideKey,null],[regionPostcardKey,null],['zwrotnica:postcards-seen:v1',null],[routeFactsKey,null],[collectionSeenKey,null]
    ]);
    let before;
    try{
        before=new Map([...changes.keys()].map(k=>[k,localStorage.getItem(k)]));
        // Clear progression data first after the cloud pause, so sufficient
        // quota is available to write new empty saves and the preferences.
        for(const [key,value] of changes){if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);}
        for(const [key,value] of changes)if(localStorage.getItem(key)!==value)throw Error('storage');
    }catch{
        if(before)try{for(const key of before.keys())localStorage.removeItem(key);for(const [key,value] of before)if(value!==null)localStorage.setItem(key,value);}catch{}
        notice.textContent=tr('Nie udało się zapisać resetu. Spróbuj ponownie po sprawdzeniu dostępnego miejsca.');return;
    }
    window.SwitchyardOnline?.progressResetCommitted?.();window.SwitchyardPlayGamesBackup?.progressResetCommitted?.();
    campaignProgress=fresh[gameCountry];touristProgress=createTouristProgress(null);stamps=[];records=[];tutorialDone=false;masteryLaunch=null;masteryNotice=null;
    driverProfile=driver;seenPostcards=new Set();mechanicSeen=new Set();collectionSeen={};
    clearTimeout(tipTimeout);
    withoutMechanicIntro(()=>{prepareModeRoute();showHome(true);});
    show(tr('Postępy zresetowane'),'<p>'+tr('Nowa gra jest gotowa. Kopia w chmurze nie została usunięta; synchronizacja pozostaje wstrzymana.')+'</p>'+choice('progressResetDone',tr('Wróć do menu')),dismiss);
    $('#progressResetDone').onclick=dismiss;
}


const onlineActive=()=>challengeConfig!==null;
const currentTheme=()=>campaignById(campaignId)?.theme||campaignId||'mountain';
const stageIndex=()=>campaignId?campaignStage:level;
const stageCount=()=>campaignId?campaignById(campaignId).tiers.length:levels.length;
const stageName=()=>campaignId?(developerRun?'TEST · ':'')+tr(campaignById(campaignId).name):onlineActive()?tr('Wyzwanie'):practice?tr('Trening'):tr('Poziom');
const playRoutes=id=>touristMode()?campaignRoutes(touristProgress,id):campaignRoutes(campaignProgress,id);
const playPrerequisites=id=>touristMode()?!!campaignById(id):campaignPrerequisites(campaignProgress,id);
const playAvailable=id=>touristMode()?!!campaignById(id):campaignAvailable(campaignProgress,id);
const playUnlocked=id=>touristMode()&&campaignById(id)?Math.min(campaignById(id).tiers.length-1,playRoutes(id).length):campaignUnlocked(campaignProgress,id);
const playTotals=()=>campaignTotals(touristMode()?touristProgress:campaignProgress);
const playLast=()=>touristMode()?touristProgress.last:campaignProgress.last;
const playResume=()=>touristMode()?{id:campaignList[0].id,stage:playUnlocked(campaignList[0].id)}:campaignResume(campaignProgress);
const playClassicStars=()=>touristMode()?touristProgress.classic.map(r=>r.stars):stamps;
const playClassicPoints=()=>touristMode()?touristProgress.classic.map(r=>r.points):records;
function rememberPlayRoute(id,stage){
    if(touristMode()){
        if(!touristProgress.layout){const {layoutSeed,legacyRouteCounts,geometryVersion,legacyGeometryCounts,legacyJunctionCounts}=campaignProgress;touristProgress.layout={layoutSeed,legacyRouteCounts:{...legacyRouteCounts},geometryVersion,legacyGeometryCounts:{...legacyGeometryCounts},...(geometryVersion===3?{legacyJunctionCounts:{...legacyJunctionCounts}}:{})};}
        touristProgress.last={id,stage};saveTouristProgress(touristProgress);
        // Keep the existing board salt stable for a newly visited country.
        // Never emit a cloud change from tourist progression.
        try{if(!localStorage.getItem(campaignStorageKey()))localStorage.setItem(campaignStorageKey(),JSON.stringify(campaignProgress))}catch{}
    }else{campaignProgress.last={id,stage};saveCampaignProgress(campaignProgress)}
}
function stageBest(){
    return campaignId?(playRoutes(campaignId)[campaignStage]?.points||0):playClassicPoints()[level]||0;
}
function leaveChallenge(){
    if(!onlineActive())return;
    window.SwitchyardOnline?.leave();
    challengeConfig=null;
    difficulty=previousDifficulty||difficulty;
    previousDifficulty=null;
    onlineAccumulator=0;
}
function clearPracticeLink(){
    if(/^#trening-\d+$/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);
}
function startClassic(n){
    clearPracticeLink();
    leaveChallenge();
    if(touristMode())n=Math.min(n,playClassicStars().length,levels.length-1);
    campaignId=null;masteryLaunch=null;
    rememberPlayRoute('classic',n);
    reset(n,false);
}
function startTraining(n){
    leaveChallenge();
    campaignId=null;masteryLaunch=null;
    reset(n,true);
}
function prepareJunctionGeometry(id){
    if(!junctionRegionEligible(id))return;
    if(touristMode()){
        const l=touristProgress.layout||campaignProgress;
        if(l.geometryVersion===3)return;
        const legacyJunctionCounts={};
        for(const c of campaignList){
            const count=campaignExistsInEarlierSave(touristProgress,c)?Math.min(c.tiers.length,(touristProgress.routes[c.id]?.length||0)+1):0;
            if(count>0)legacyJunctionCounts[c.id]=count;
        }
        // Keep earlier Tourist layouts as they were, including v1 geometry.
        const legacyGeometryCounts={...l.legacyGeometryCounts};
        if(l.geometryVersion!==2)for(const c of campaignList)legacyGeometryCounts[c.id]=legacyJunctionCounts[c.id];
        touristProgress.layout={layoutSeed:l.layoutSeed,legacyRouteCounts:{...l.legacyRouteCounts},geometryVersion:3,legacyGeometryCounts,legacyJunctionCounts};
        saveTouristProgress(touristProgress);
    }else if(campaignProgress.geometryVersion!==3){
        campaignProgress=createCampaignProgress(campaignProgress,3,3);
        saveCampaignProgress(campaignProgress);
    }
}
function startCampaign(id,stage){
    const c=campaignById(id);
    if(!c||!Number.isInteger(stage)||stage<0)return;
    // An online result may offer a normal unlocked route, but the prior
    // Tourist preference restores its own sequential frontier on exit.
    if(onlineActive()&&previousDifficulty==='tourist'){leaveChallenge();stage=Math.min(stage,playUnlocked(id));}
    if(!playAvailable(id)||stage>playUnlocked(id))return;
    clearPracticeLink();
    leaveChallenge();
    campaignId=id;campaignStage=stage;
    if(masteryLaunch&&(masteryLaunch.country!==gameCountry||masteryLaunch.id!==id||masteryLaunch.stage!==stage))masteryLaunch=null;
    prepareJunctionGeometry(id);
    rememberPlayRoute(id,stage);
    reset(c.tiers[stage],false);
}
function startChallenge(config){
    if(onboarding||developerRun)return;
    if(!config||!Number.isInteger(config.level)||config.level<0||config.level>=levels.length||
        !Number.isInteger(config.seed)||config.seed<0||config.seed>0xffffffff||!Object.hasOwn(difficulties,config.difficulty)||
        typeof config.id!=='string')throw new Error('Invalid challenge');
    clearPracticeLink();
    leaveChallenge();
    previousDifficulty=difficulty;
    campaignId=null;masteryLaunch=null;
    challengeConfig={...config};
    difficulty=config.difficulty;
    reset(config.level,false);
}
function challengePanel(){
    if(!window.SwitchyardOnline?.open)return;
    dismiss();paused=true;syncPlayback();
    window.SwitchyardOnline.open();
}
window.SwitchyardGame={
    startChallenge,showCampaigns:picker,developerAccessChanged,
    cloudSafe:()=>homeVisible()&&!onlineActive(),
    cloudAutoSafe:()=>homeVisible()&&!onlineActive()&&!onboarding&&mode!=='run'&&mode!=='count'&&(mode!=='ready'||moves===0),
    cloudReload:()=>{
        if(!homeVisible()||onlineActive())return;
        campaignProgress=loadCampaignProgress();
        if(touristMode()){showHome();return;}
        const last=playLast();
        if(last?.id==='classic')startClassic(last.stage);
        else {const route=last&&playAvailable(last.id)?last:playResume();startCampaign(route.id,Math.min(route.stage,playUnlocked(route.id)));}
        showHome();
    },
    exitChallenge:()=>{
        if(!onlineActive())return;const wasHome=homeVisible();
        leaveChallenge();
        const last=playLast();
        if(last?.id==='classic')startClassic(Math.min(last.stage,playClassicStars().length,19));
        else if(last&&playAvailable(last.id))startCampaign(last.id,Math.min(last.stage,playUnlocked(last.id)));
        else {const next=playResume();startCampaign(next.id,next.stage);}
        if(wasHome)showHome();else paused=true;
    },
    pause:()=>{paused=true;syncPlayback()},
    resume:()=>{if(homeVisible())dismiss();else if(mode==='won'||mode==='lost')result();else dismiss()},
    raceSnapshot:()=>({visible:!homeVisible()&&!document.hidden&&!paused&&['count','ready','run'].includes(mode),phase:mode==='run'?'running':'planning',progress:Math.min(99,Math.floor(fleet.reduce((sum,f)=>sum+(f.arrived?1:Math.max(0,Math.min(.99,(f.pos+.58)/Math.max(1,f.total)))),0)/Math.max(1,fleet.length)*100))}),
    onlineError:message=>{show(tr('Nie udało się rozpocząć próby'),'<p id="onlineAttemptError"></p>'+choice('again',tr('Spróbuj ponownie')),showHome);$('#onlineAttemptError').textContent=message;$('#again').onclick=retry;},
    getRun:()=>onlineActive()?{...challengeConfig}:campaignId?{campaign:campaignId,stage:campaignStage}:null
};

function basePoints(){
    const fields=fleet.reduce((total,f)=>total+f.passed.size,0);
    const score=routeScore({fields,station:stationVisited,bridge:bridgeOpen,moves,target:starLimit(),remaining:departureRemaining,won:mode==='won',rules:onlineActive()?(challengeConfig.rules??1):2});
    const task=operation?.phase==='done'&&!operation.penalty?(operation.kind==='cargo'?150:operation.kind==='station'?100:120):0;
    return {fields,station:score.stationBonus,bridge:score.bridgeBonus,efficiency:score.efficiency,seconds:score.seconds,timeBonus:score.timeBonus,operation:task,total:score.total+task};
}
function points(){
    const score=basePoints();
    const precision=workshopBonus(),cargo=workshopCargoBonus(),perfect=workshopPerfectBonus(score.fields*fieldPoints+score.station+score.bridge);
    return {...score,workshop:precision+cargo+perfect,precision,cargo,perfect,total:score.total+precision+cargo+perfect};
}
function offlineScoreGrading(){return !onlineActive()&&!!scoreReference}
function scoreGradeSummary(showActual=false){
    if(!offlineScoreGrading())return '';
    const maximum=scoreReference.total,score=basePoints().total,percent=Math.min(100,Math.floor(score*100/maximum));
    return '<div class="score-grade" aria-label="'+tr('Ocena punktowa trasy')+'">'+
        '<strong>'+tr('Idealny wynik tras wzorcowych')+': '+maximum+tr(' pkt')+'</strong>'+
        (showActual?'<div>'+tr('Wynik do oceny (bez premii warsztatu)')+': '+score+' / '+maximum+' · '+(score>maximum?'≥100%':percent+'%')+'</div>':'')+
        '<div>★ ★ '+tr('od')+' '+Math.ceil(maximum*.75)+tr(' pkt')+' (75%) · ★ ★ ★ '+tr('od')+' '+Math.ceil(maximum*.90)+tr(' pkt')+' (90%)</div>'+
        '<small>'+tr(touristMode()?'Punkt odniesienia w trybie Turysta nie obejmuje czasu. Uwzględnia najlepszą zaprojektowaną trasę, najmniej obrotów i poprawne wykonanie zadania; nie jest ścisłym maksimum wszystkich możliwych dróg.':'Punkt odniesienia zakłada najlepszą zaprojektowaną trasę, najmniej obrotów, pełny czas i poprawną obsługę zadania. Nie jest ścisłym maksimum wszystkich możliwych dróg.')+'</small></div>';
}
function starLimit(){
    const d=l.detour;
    return l.m+(d&&fleet[d.train].passed.has(d.marker)?(fleet[d.train].chosen===fleet[d.train].route.loopAlternative?3:2):0);
}
// Mountains require the detour: the physical switch still determines the
// route actually driven, while planning/hints prefer the required route.
function mountainMission(){return regionalMountainMission(campaignId)&&!onlineActive()&&!practice&&!!l?.detour}
function mountainDetourDone(){return mountainMission()&&fleet[l.detour.train].passed.has(l.detour.marker)&&(l.bonus===null||stationVisited)}
function updateMission(){
    $('#points').textContent=points().total;
    const parts=[],g=l.gate;
    if(g){
        const label=bridgeOpen?tr('Most otwarty'):g.loop?tr('Pętla B'):tr('A otwiera most C');
        parts.push('<span class="'+(bridgeOpen?'done':'')+'">'+(bridgeOpen?'✓ ': '')+label+'</span>');
    }
    if(mountainMission()){
        parts.push('<span class="'+(mountainDetourDone()?'done':'prize')+'">'+
            (mountainDetourDone()?'✓ ':'! ')+letters[l.detour.train]+' · '+tr(l.bonus===null?'Wymagany objazd':'Wymagana stacja')+(l.bonus!==null?' +'+stationPoints:'')+'</span>');
    }else if(l.bonus!==null){
        parts.push('<span class="'+(stationVisited?'done':'prize')+'">'+
            (stationVisited?'✓':'★')+' '+(fleet.length>1?letters[l.detour.train]+' ':'')+'+'+stationPoints+'</span>');
    }else{
        parts.push(l.detour?tr('Objazd +')+extraPoints()+tr(' pkt'):tr('+10 pkt za pole'));
    }
    if(l.signals)parts.push('<span class="prize">🚦 '+tr('Semafory')+'</span>');
    if(l.optionalLoop)parts.push('<span class="prize">↻ '+tr('Pętla dostępna')+'</span>');
    if(workshopCargoActive()){
        const delivered=fleet.filter(f=>f.cargo&&f.arrived).length;
        parts.push('<span class="'+(delivered===fleet.length?'done':'prize')+'" title="'+tr('Ładunki: ')+delivered+'/'+fleet.length+'">▣ '+delivered+'/'+fleet.length+'</span>');
    }
    if(masteryRun?.eligible&&masteryRun.preset){
        const goal=masteryRun.fastPreset?'4×':masteryRun.preset.manual?masteryText('Bez ulepszeń','No upgrades'):masteryText('Wyzwanie','Challenge');
        parts.push('<span class="prize" id="mastery-active-goal">'+goal+'</span>');
    }
    $('#objective').innerHTML=parts.join('');
}
function extraPoints(){
    const path=l.services[l.detour.train];
    return (path.alternative.path.length-path.path.length)*fieldPoints;
}
function visit(f,i,correctSwitch=false){
    if(f.passed.has(i))return;
    if(correctSwitch&&hasWorkshop('precision')&&l.sw?.[i])runWorkshop.bonus+=workshopRank('precision');
    f.passed.add(i);
    if(i===l.bonus&&f.id===l.detour.train&&!stationVisited){
        stationVisited=true;
        tone(784,.14);tone(1046,.22,.05,'triangle',.12);
        showMessage(tr('Stacja premiowa! +')+stationPoints+tr(' pkt'),1800);
    }
    if(i===l.gate?.key&&f.id===l.gate.from&&!bridgeOpen){
        bridgeOpen=true;
        nameCell(l.gate.key);nameCell(l.gate.bridge);
        tone(330,.16);tone(494,.2,.04,'triangle',.14);tone(660,.25,.04,'triangle',.28);
        showMessage(tr('Most otwarty! +')+bridgePoints+tr(' pkt')+(l.gate.loop?tr(' Wyprowadź B z pętli.'):''),2100);
    }
    updateMission();
}
function tally(){
    const p=points();
    const row=(name,value)=>'<div><span>'+name+'</span><b>'+value+tr(' pkt</b></div>');
    return '<div class="tally">'+row(tr('Pola (')+p.fields+' × '+fieldPoints+')',p.fields*fieldPoints)+
        ((!onlineActive()||challengeConfig.rules>=2)&&mode==='won'?row(tr('Oszczędność ruchów (')+moves+')',p.efficiency)+(touristMode()?row(tr('Turysta — bez premii za czas'),0):row(tr('Czas na liczniku (')+p.seconds+' s × 4)',p.timeBonus)):'')+
        (l.bonus!==null?row(tr('Stacja premiowa'),p.station):'')+
        (operation?row(tr('Zadanie kolejowe'),p.operation):'')+(l.gate?row(tr('Otwarcie mostu'),p.bridge):'')+(p.precision?row(tr('Precyzyjny rozjazd'),p.precision):'')+(p.cargo?row(tr('Premia towarowa'),p.cargo):'')+(p.perfect?row(tr('Mistrz przejazdu'),p.perfect):'')+row(tr('Suma'),p.total)+'</div>';
}
function missionDetails(){
    const g=l.gate,d=l.detour;
    const details=[];
    if(masteryRun?.eligible&&masteryRun.preset){const spec=masteryRun.preset.weekly?masteryWeeklyPool.find(x=>x.id===masteryRun.preset.type):masterySpecs.find(x=>x.id===masteryRun.preset.type);if(spec)details.push('<strong>'+masteryLabel(spec.title)+'</strong> · '+masteryLabel(spec.desc));}
    if(g?.loop){
        details.push(tr('<strong>Pętla B.</strong> Na pierwszym turkusowym rozjeździe jedź prosto, na drugim skręć do klucza. Gdy B zwolni oba rozjazdy, przestaw pierwszy na powrót z pętli, a drugi na wprost do mostu.'));
    }else if(g){
        details.push(tr('<strong>Most dla C.</strong> Przestaw oba turkusowe rozjazdy, żeby skierować A przez klucz i z powrotem na główny tor. Przejazd przez klucz otwiera most dla C.'));
    }
    if(operation)details.push(operationInstructions());
    if(l.signals)details.push(tr('Semafory zatrzymują składy przed wspólnym torem. Przełączaj STOP / JEDŹ, przepuszczaj pojedynczo i ustawiaj rozjazdy dla odpowiedniej stacji. Zielone światło nie gwarantuje wolnego toru.'));
    if(touristMode())details.push(tr('Turysta: pociągi ruszają tylko na Twoje polecenie. Dowolnie zatrzymuj i wznawiaj każdy skład. Bez premii za czas i ulepszeń warsztatu; zadania i bezpieczeństwo torów pozostają ważne.'));
    if(portDispatchMode()&&!touristMode())details.push(tr('<strong>Dyspozytura portu.</strong> A rusza normalnie. Ustaw tory dla B i C, a następnie wypuszczaj je ręcznie przyciskiem odjazdu kolejnego składu. Przycisk odblokuje się po zwolnieniu toru wjazdowego i upływie odstępu od poprzedniego odjazdu.'))
    if(workshopCargoActive())details.push(tr('Każdy skład przewozi ładunek. Bonus otrzymasz za dotarcie do przypisanej stacji.'));
    if(hasWorkshop('shield'))details.push(tr('Pozostałe użycia tarczy: ')+workshopRemaining('shield')+'/'+workshopRank('shield'));
    if(g)details.push(tr('Klucz ma kolor i literę stacji, do której prowadzi odblokowany most.'));
    if(g)details.push(tr('Otwórz most przed wjazdem na czerwone pole. Za otwarcie dostaniesz <strong>100 pkt</strong>.'));
    if(d){
        if(l.optionalLoop)details.push(tr('Trzy drogi: skrót, objazd lub pełna pętla. Aby zrobić pętlę, pierwszy rozjazd ustaw na wprost, drugi na powrót bocznym torem. Gdy skład zwolni pierwszy rozjazd, ustaw go na powrót do głównego toru. Po wjechaniu składu na boczny tor i zwolnieniu drugiego rozjazdu ustaw drugi na wprost do stacji. Pętla daje punkty za wszystkie nowe tory, a premia za ruchy uwzględnia trzy dodatkowe przełączenia; powtórne okrążenie nie daje premii. Krótkie i długie dotknięcie przełączają trzy pozycje w przeciwnych kierunkach.'));
        if(mountainMission())details.push('<strong>'+tr('Misja górska')+'</strong>: '+tr('Pociąg ')+letters[d.train]+tr(' musi przejechać przez oznaczony objazd; skrót kończy próbę niepowodzeniem.')+(l.bonus!==null?' '+tr('Odwiedź stację ze złotą gwiazdą.'):''));
        const train=fleet.length>1?tr(' dla ')+letters[d.train]:'';
        details.push(tr('<strong>Objazd')+train+tr('.</strong> Ustaw oba żółte rozjazdy na boczny tor. Dłuższy przejazd daje dodatkowe ')+extraPoints()+tr(' pkt')+
            (l.bonus!==null?tr(' i <strong>150 pkt</strong> za stację ze złotą gwiazdą.'):'.')+tr(' Za objazd premia za ruchy uwzględnia dwa dodatkowe przełączenia.'));
    }
    details.push(tr('Każdy skład zdobywa 10 pkt za każde nowe pole. Kolejne okrążenia nie powiększają wyniku. Rekord zapisuje się po ukończeniu poziomu w kampanii.'));
    if(touristMode())details.push(tr('Turysta — bez premii za czas'));
    else if(!onlineActive()||challengeConfig.rules>=2)details.push(tr('Po ukończeniu trasy otrzymasz do 600 pkt premii za małą liczbę ruchów oraz 4 pkt za każdą pełną sekundę z pierwotnego licznika pozostałą w chwili odjazdu. Dodatkowy czas z warsztatu nie zwiększa tej premii.'));
    else details.push(tr('Ten pojedynek korzysta ze starszej punktacji: przy remisie wygrywa gracz z mniejszą liczbą ruchów.'));
    show(tr('Cele trasy'),(currentRouteInfo()?routeManifest(currentRouteInfo())+'<p class="route-disclaimer">'+routeDisclaimer()+'</p>':'')+tally()+scoreGradeSummary(mode==='won')+'<div class="rules">'+details.map(t=>'<p>'+t+'</p>').join('')+'</div>'+
        (onlineActive()?'<p>'+tr(challengeConfig.family?(challengeConfig.kind==='daily'?'Wynik pozostaje na tym urządzeniu.':'Wynik widzą tylko uczestnicy pojedynku.'):'Wynik wyzwania trafia do rankingu online.')+'</p>':practice?tr('<p>Trening bez zapisu</p>'):tr('<p>Rekord poziomu <strong>')+stageBest()+tr(' pkt</strong></p>'))+
        (!onlineActive()&&mechanicsForRun().length?choice('missionMechanics',guideLang(lessonText('Pokaż instruktaże','Show mechanic guides')),false):'')+choice('back',tr('Wróć do gry')));
    $('#back').onclick=dismiss;
    if($('#missionMechanics'))$('#missionMechanics').onclick=()=>mechanicLibrary(mechanicsForRun(),missionDetails);
}
const storeKey='zwrotnica:1';
try{
    const s=JSON.parse(localStorage.getItem(storeKey));
    if(s&&Array.isArray(s.stars)){
        stamps=s.stars.slice(0,levels.length);
        if(Array.isArray(s.records))records=s.records.slice(0,levels.length).map(n=>Number.isSafeInteger(n)&&n>0?n:0);
        sound=s.sound!==false;
        if(Object.hasOwn(offlineDifficulties,s.difficulty))difficulty=s.difficulty;
        if(Object.hasOwn(difficulties,s.driverDifficulty))driverDifficulty=s.driverDifficulty;
        else if(Object.hasOwn(difficulties,difficulty))driverDifficulty=difficulty;
        level=Math.min(stamps.length,levels.length-1);
    }
}catch{}
function save(){
    const preferred=developerRun?.previousDifficulty||previousDifficulty||difficulty;if(Object.hasOwn(difficulties,preferred))driverDifficulty=preferred;
    try{localStorage.setItem(storeKey,JSON.stringify({stars:stamps,sound,difficulty:preferred,driverDifficulty,records}))}catch{}
}
function enableAudio(){
    if(!sound)return;
    try{
        audio??=new AudioContext();
        if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{}
}
function tone(hz,len=.08,vol=.035,type='sine',delay=0,end=hz){
    if(!sound||!audio||audio.state!=='running')return;
    const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+delay;
    o.connect(v);v.connect(audio.destination);o.type=type;o.frequency.value=hz;
    o.frequency.exponentialRampToValueAtTime(end,t+len);
    v.gain.setValueAtTime(.0001,t);
    v.gain.exponentialRampToValueAtTime(vol,t+.008);
    v.gain.exponentialRampToValueAtTime(.0001,t+len);
    o.start(t);o.stop(t+len+.01);
}
function whistle(){
    for(let d of [0,.23])for(let f of [440,554,660])tone(f,d?.52:.22,.033,'triangle',d,f*1.04);
}
document.addEventListener('pointerdown',enableAudio,{passive:true});
function showMessage(s,delay=0){
    clearTimeout(tipTimeout);
    $('#message').textContent=s;
    if(delay)tipTimeout=setTimeout(defaultTip,delay);
}
function defaultTip(){
    if(onboarding){syncTutorialStep();return;}
    let s=touchControls?tr('Dotknij: obrót w prawo. Przytrzymaj: obrót w lewo. Pierwszy ruch włącza zegar.'):tr('Kliknij tor, aby go obrócić. Pierwszy ruch włącza zegar.');
    if(mode==='count')s=tr('Połącz tory od parowozu do stacji.');
    if(l.sw)s=tr('Żółty rozjazd ma dwa ustawienia. Turkusowe kropki wskazują czynny tor.');
    if(mode==='run')s=tr('Gdy pociąg zjedzie z pola, możesz znów obrócić tor.');
    if(fleet.length>1){
        s=tr('Najpierw ustaw trasę A. Po przejeździe zmień rozjazd dla B.');
        if(fleet.length===3)s=tr('Kolejność przejazdu to A, B i C. Dopasuj litery pociągów i stacji.');
        if(mode==='run')s=tr('Gdy rozjazd zacznie migać, przełącz go dla kolejnego składu.');
    }
    if(l.detour&&fleet.length===1)s=l.bonus===null?tr('Dwa żółte rozjazdy prowadzą na dłuższy objazd.'):tr('Wybierz skrót lub objazd przez stację ze złotą gwiazdą.');
    if(l.bonus!==null&&fleet.length===2&&mode==='ready')s=tr('Skład ')+letters[l.detour.train]+tr(' może zdobyć 150 pkt za stację z gwiazdą. Kliknij pasek punktów.');
    if(l.gate&&!bridgeOpen)s=l.gate.loop?tr('Skieruj B w pętlę po klucz B. Przestaw oba rozjazdy po przejeździe.'):tr('Skieruj A przez klucz C, by otworzyć most dla C.');
    if(l.gate?.loop&&bridgeOpen&&!fleet[l.gate.from].exiting)s=tr('Wyprowadź B z pętli na wprost do mostu.');
    if(l.gate&&!l.gate.loop&&bridgeOpen)s=tr('Most otwarty. Doprowadź wszystkie składy do ich stacji.');
    if(mountainMission()&&!mountainDetourDone()&&['ready','count','run'].includes(mode))s=tr('Pociąg ')+letters[l.detour.train]+tr(l.bonus===null?' musi przejechać przez oznaczony objazd.':' musi odwiedzić stację ze złotą gwiazdą.')+(l.gate&&!bridgeOpen?' '+tr('Pamiętaj o kluczu do mostu.'):'');
    if(portDispatchMode()&&['ready','count','run'].includes(mode)){
        const next=nextPortDispatch();
        if(mode!=='run')s=tr(touristMode()?'Bez zegara. Ustaw tory i wypuść pierwszy skład, gdy zechcesz.':'W porcie kolejne składy wypuszczasz ręcznie. Ustaw trasę A i rozpocznij jazdę.');
        else if(next&&(!l.gate||bridgeOpen||portDispatchStatus(next).ready))s=tr('Przestaw zwolnione rozjazdy i wypuść kolejny skład przyciskiem z jego literą.');
    }
    if(touristMode()&&mode==='ready'&&!operation)s=tr('Bez zegara. Ustaw tory i wypuść pierwszy skład, gdy zechcesz.');
    if(operation&&mode!=='run'&&mode!=='won'&&mode!=='lost')s=tr(operation.kind==='crossing'?'Zamknij rogatki, gdy pociąg się zbliży.':operation.kind==='station'?'Obsłuż przystanek i wypuść skład.':operation.branchRequired?'Terminal na objazdzie lub pętli. Załaduj kontenery.':'Zatrzymaj skład przy terminalu i załaduj kontenery.');
    if(l.signals&&['ready','count','run'].includes(mode))s=tr('Ustaw rozjazdy i semafory. Wspólny tor przepuszcza tylko jeden skład naraz.');
    if(mode==='won')s=fleet.length>1?tr('Wszystkie składy na miejscu!'):tr('Pociąg dotarł do stacji!');
    if(mode==='lost')s=reasonText();
    showMessage(s);
}
function reasonText(){
    if(issue==='operation-missed')return tr('Pociąg ominął obowiązkowe miejsce zadania. Poprowadź skład przez oznaczony tor.');
    if(issue==='mountain-detour')return tr('Pociąg ')+letters[culprit]+tr(' ominął obowiązkowy objazd. Wróć i poprowadź go przez oznaczoną stację.');
    if(issue==='bridge')return l.gate.loop?tr('Skład B musi najpierw przejechać przez klucz w pętli.'):tr('Skład A musi przejechać przez klucz, zanim C dotrze do mostu.');
    if(issue==='station')return tr('Pociąg ')+letters[culprit]+tr(' wjechał na tor do stacji ')+letters[fleet.find(f=>f.route.end===fleet[culprit].next.wrong).id]+'.';
    if(issue==='collision')return tr('Pociąg ')+letters[culprit]+tr(' wjechał na zajęty tor.');
    return fleet.length===1?tr('Tory się nie połączyły.'):tr('Brak przejazdu dla pociągu ')+letters[culprit]+'.';
}
let zoomed=false;
const view=$('#view'),zoomControl=$('#zoom');
// Retry and difficulty changes reuse the board. The picker and die generate a new one.
function reset(n=level,training=practice,boardData=null){
    enterGame();
    zoomed=false;
    practice=training;
    playbackRate=1;
    dismiss();
    level=n;
    l=boardData??(onlineActive()?window.SwitchyardOnline.board(challengeConfig):campaignId?campaignLoopBoard(campaignBoard(campaignId,campaignStage,touristMode()?touristProgress.layout||campaignProgress:campaignProgress).board):generateLevel(n));
    onlineAccumulator=0;
    newRewards=[];revealedRewards.clear();newRegions=[];
    if(onlineActive())window.SwitchyardOnline?.begin(challengeConfig);
    $('#difficulty').disabled=onlineActive()||!!developerRun;
    $('#shuffle').disabled=onlineActive()||!!campaignId;
    document.body.dataset.theme=currentTheme();
    landscape();
    const settings=onboarding?{limit:0,speed:1.55,spacing:99}:playTimetable(n,difficulty);
    const name=tr(offlineDifficulties[difficulty].name);
    $('#difficulty').dataset.mode=difficulty;
    $('#difficultyName').textContent=name;
    $('#difficulty').setAttribute('aria-label',tr('Poziom trudności: ')+name+tr('. Zmień trudność'));
    tiles=Array.from(l.grid,v=>v==='.'?-1:Number(v));
    runWorkshop={owned:workshopActive()?workshopLoadout(campaignProgress,campaignProgress.skin):{},used:{},bonus:0,warning:null,lastTurn:null,tileEntries:new Map(),goldGain:0,routeGain:0,starGain:0,skin:campaignProgress.skin};
    $('#workshopPanel').hidden=true;
    // Brake and preparation upgrades have no role in Tourist: stops are a
    // separate unlimited control and there is no departure countdown.
    if(touristMode()){delete runWorkshop.owned.brake;delete runWorkshop.owned.departure;}
    mode='ready';moves=0;hints=3;originalPlanningLimit=settings.limit;departureRemaining=0;remaining=limit=originalPlanningLimit+([0,3,6,10][workshopRank('departure')]);
    speed=settings.speed;
    elapsed=0;stageT=0;effect=0;
    fleet=makeFleet(settings.spacing);occupied=new Map();finished=false;
    resetSignals();
    const task=campaignId&&!practice&&!onlineActive()?campaignOperation(l,campaignId,campaignStage):null;
    const masteryPreset=masteryLaunch?.country===gameCountry&&masteryLaunch.id===campaignId&&masteryLaunch.stage===campaignStage?masteryLaunch:null;
    const masteryEligible=!!campaignId&&!practice&&!onlineActive()&&!touristMode()&&!onboarding&&!developerRun;
    // Disable assistance only when the player deliberately starts an Old
    // School run, keeping their owned upgrades unchanged.
    if(masteryEligible&&masteryPreset?.manual){runWorkshop.owned={};remaining=limit=originalPlanningLimit;}
    masteryRun={eligible:masteryEligible,preset:masteryEligible?masteryPreset:null,fastPreset:masteryEligible&&!!masteryPreset?.fast&&!task&&!l.signals?.length,fast:true,travelled:false,cargoMistakes:0};masteryLaunch=null;masteryNotice=null;
    operation=task?{...task,phase:task.kind==='crossing'?'open':'approach',penalty:false,deadline:0,stopAt:0}:null;
    scoreReference=!onlineActive()&&!onboarding?campaignScoreReference(l,originalPlanningLimit,{mountain:mountainMission(),operation:task}):null;
    streetTraffic=operation?.road?createStreetTraffic(l,operation.road,S):null;
    streetArt=streetTraffic?streetSurface(l,streetTraffic):null;
    culprit=0;issue='';
    bridgeOpen=false;stationVisited=false;newRecord=false;
    updateMission();syncOperation();
    $('#moves').hidden=fleet.length>1;
    $('#dispatch').hidden=fleet.length===1;
    $('#queue').innerHTML=fleet.map(f=>'<span id="car'+f.id+'" class="car"></span>').join('');
    $('#levelLabel').textContent=stageName();
    updateNamedRoute();updateQueue();
    rotated.clear();
    terrain=fixedBoard(l,tiles,n,portrait,currentTheme());
    focused=l.start*l.w;
    lettering($('#num'),pad(stageIndex()+1),'#fff3d3');
    lettering($('#total'),'/'+stageCount(),'#a6b8d2');
    $('#levels').title=tr('Plansza ')+l.w+' × '+l.h+' · '+tr('Kampanie i trening');
    $('#levels').setAttribute('aria-label',stageName()+' '+(stageIndex()+1)+' / '+stageCount()+'. '+(currentRouteInfo()?.name||'')+' '+$('#levels').title);
    updateNumbers();
    syncPlayback();if(onboarding)syncTutorialStep();layout();defaultTip();action();timer();paint();
    if(onboarding)syncTutorialStep(true);else maybeMechanicIntro();
}
function retry(){
    if(onboarding){restartTutorial();return;}
    if(onlineActive()&&challengeConfig.rules===3&&!(challengeConfig.family&&challengeConfig.kind==='daily')){window.SwitchyardOnline.restart();return;}
    if(masteryRun?.eligible&&masteryRun.preset&&!touristMode())masteryLaunch=masteryRun.preset;
    reset(level,practice,l);
}
function updateNumbers(){
    lettering($('#score'),String(moves),'#fff3d3');
    $('#moves').setAttribute('aria-label',tr('Liczba ruchów: ')+moves);
    $('#left').textContent=hints;
    $('#hint').disabled=onlineActive()||hints<1||finished;
    $('#hint').setAttribute('aria-label',tr('Ustaw kolejny tor. Pozostałe podpowiedzi: ')+hints);
}
function syncPlayback(){
    syncPortDispatch();syncWorkshopControls();syncOperation();syncTouristControls();syncSignals();
    const control=$('#fastForward'),available=mode==='run'&&!paused&&!onlineActive();
    control.hidden=!available;control.disabled=!available||operationUrgent();
    control.dataset.rate=String(playbackRate);
    $('#playbackRate').textContent=playbackRate+'×';
    const next=playbackRates[(playbackRates.indexOf(playbackRate)+1)%playbackRates.length];
    const label=operationUrgent()?tr('Tempo 1× podczas zadania kolejowego'):tr('Tempo jazdy: ')+playbackRate+'×. '+tr('Zmień na ')+next+'×';
    control.setAttribute('aria-label',label);control.title=label;
}
function changePlayback(){
    if(paused||mode!=='run'||onlineActive()||operationUrgent())return;
    playbackRate=playbackRates[(playbackRates.indexOf(playbackRate)+1)%playbackRates.length];
    syncPlayback();
}
function action(){
    syncPlayback();
    let moving=mode==='run';
    icon($('#go canvas'),moving?'pause':'play');
    lettering($('#goText'),moving?tr('PAUZA'):tr('ODJAZD'),ink);
    $('#go').setAttribute('aria-label',moving?tr('Pauza'):tr('Odjazd'));
    $('#go').title=moving?tr('Pauza (spacja)'):tr('Wyślij pociąg (spacja)');
    $('#go').disabled=mode==='won'||mode==='lost';
    if(onboarding)syncTutorialStep();
}
function timer(){
    const moving=mode==='run'||mode==='won'||mode==='lost';
    $('#time').hidden=touristMode();
    if(touristMode()){
        const caption=moving?tr('Postęp trasy'):tr('Ręczny odjazd');
        if(timerIcon!==caption){timerIcon=caption;$('#caption').textContent=caption;$('#bar').className='travel tourist';}
        const ratio=moving?fleet.reduce((sum,f)=>sum+(f.arrived?1:Math.max(0,Math.min(1,(f.pos+.58)/f.total))),0)/fleet.length:0;
        $('#bar span').style.width=100*ratio+'%';
        return;
    }
    const urgent=!moving&&remaining<=5;
    let n=moving?floor(elapsed):Math.ceil(remaining);
    const value=pad(floor(n/60))+':'+pad(n%60);
    if(timerIcon!==value+moving+urgent){
        timerIcon=value+moving+urgent;
        $('#caption').textContent=moving?tr('W trasie'):tr('Odjazd za');
        lettering($('#time'),value,urgent?'#ff7851':'#ffce48');
        $('#time').setAttribute('aria-label',value);
        $('#bar').className=moving?'travel':urgent?'urgent':'';
    }
    const ratio=moving?fleet.reduce((sum,f)=>sum+(f.arrived?1:Math.max(0,Math.min(1,(f.pos+.58)/f.total))),0)/fleet.length:remaining/limit;
    $('#bar span').style.width=100*ratio+'%';
}
const phoneLayout=matchMedia('(max-width:600px) and (orientation:portrait)');
const mobileMenu=$('#mobileMenu'),mobileOptions=$('#mobileOptions');
const header=$('header'),app=$('main'),nav=header.querySelector('nav'),settings=$('#settings'),hud=$('#hud');
// The browser uses a real flexible board slot rather than estimating the
// space occupied by each toolbar. A wide viewport puts controls alongside it.
let webBoardFrame=null,webSidebar=null,webFitWidth=0,webFitHeight=0,webLayoutPending=false;
if(responsiveWeb){
    webBoardFrame=document.createElement('div');webBoardFrame.id='webBoardFrame';
    view.before(webBoardFrame);webBoardFrame.append(view);
    webSidebar=document.createElement('aside');webSidebar.id='webGameSidebar';
    if(typeof ResizeObserver==='function')new ResizeObserver(()=>{
        if(homeVisible()||!l||webLayoutPending||Math.abs(webBoardFrame.clientWidth-webFitWidth)<2&&Math.abs(webBoardFrame.clientHeight-webFitHeight)<2)return;
        webLayoutPending=true;
        requestAnimationFrame(()=>{
            webLayoutPending=false;if(homeVisible()||!l)return;
            if(Math.abs(webBoardFrame.clientWidth-webFitWidth)>=2||Math.abs(webBoardFrame.clientHeight-webFitHeight)>=2){layout();paint();}
        });
    }).observe(webBoardFrame);
}
function placeWebControls(wide){
    if(!responsiveWeb||app.classList.contains('web-wide')===wide)return;
    const before=[hud,$('#raceStatus'),$('#tutorialGuide')],after=[$('#controls'),$('#touristControls'),$('#signalControls'),$('#operationBar'),$('.tip')];
    app.classList.toggle('web-wide',wide);
    // Keep the existing nodes (and all attached handlers) when rotating or
    // resizing. The compact/staked layout restores original document order.
    if(wide){app.append(webSidebar);webSidebar.append(...before,...after);}
    else{for(const element of before)app.insertBefore(element,webBoardFrame);app.append(...after);webSidebar.remove();}
}

function showMobileMenu(open){
    mobileOptions.hidden=!open;
    mobileMenu.setAttribute('aria-expanded',String(open));
    mobileMenu.setAttribute('aria-label',tr(open?'Zamknij':'Menu gry'));
    mobileMenu.querySelector('span').textContent=open?'×':'⋯';
}
function placeMobileControls(compact){
    if(compact&&nav.parentElement!==mobileOptions)mobileOptions.append(nav,settings);
    if(!compact&&nav.parentElement===mobileOptions){
        showMobileMenu(false);
        header.prepend(nav);
        app.insertBefore(settings,hud);
    }
}
mobileMenu.onclick=()=>showMobileMenu(mobileOptions.hidden);
mobileOptions.addEventListener('click',e=>{
    if(e.target.closest('button')){
        showMobileMenu(false);
        if(!document.querySelector('dialog[open]'))mobileMenu.focus();
    }
});
document.addEventListener('pointerdown',e=>{
    if(!mobileOptions.hidden&&!mobileOptions.contains(e.target)&&!mobileMenu.contains(e.target))showMobileMenu(false);
});
document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!mobileOptions.hidden){
        e.stopImmediatePropagation();
        e.preventDefault();
        showMobileMenu(false);
        mobileMenu.focus();
    }
},true);
function layout(){
    const w=innerWidth,h=innerHeight,small=h<=540&&w>h;
    let was=portrait;
    portrait=w/h<.91;
    // Give longer routes more of the screen while keeping controls reachable.
    const density=Math.max(0,Math.min(1,(l.w-7)/11));
    let u=Math.min(h/(900+235*density),portrait?w/(555+85*density):w/815,1.42);
    if(small)u=Math.max(.405,u);
    const wide=responsiveWeb&&w>=1240&&h>=620&&w/h>=1.7;
    // Keep desktop chrome legible without letting it grow proportionally to
    // the whole monitor. The remaining viewport belongs to the board.
    if(responsiveWeb&&w>900&&!small)u=Math.max(.73,Math.min(u,1.14));
    document.documentElement.style.setProperty('--unit',u+'px');
    document.documentElement.style.setProperty('--px',Math.max(2,round(u*3.6))+'px');
    const compact=phoneLayout.matches;
    placeMobileControls(compact);
    placeWebControls(wide);
    header.style.height=(compact?44:wide?Math.max(58,Math.min(80,h*.077)):Math.max(responsiveWeb&&small?44:portrait?38:26,(small?72:95-24*density)*u))+'px';
    const style=compact?getComputedStyle(app):null;
    const chrome=compact?4*parseFloat(style.rowGap)+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom):80*u+(portrait?7:18);
    const toolsSpace=!compact&&w<=h&&!onboarding?settings.offsetHeight+17*u:0;
    const tutorialSpace=onboarding?$('#tutorialGuide').offsetHeight+(compact?parseFloat(style.rowGap):6*u):0;
    const operationSpace=operation?$('#operationBar').offsetHeight+(compact?parseFloat(style.rowGap):6*u):0;
    const raceSpace=$('#raceStatus').hidden?0:$('#raceStatus').offsetHeight+(compact?parseFloat(style.rowGap):6*u);
    const touristSpace=$('#touristControls').hidden?0:$('#touristControls').offsetHeight+(compact?parseFloat(style.rowGap):6*u);
    const signalsSpace=$('#signalControls').hidden?0:$('#signalControls').offsetHeight+(compact?parseFloat(style.rowGap):6*u);
    const spare=Math.max(1,h-raceSpace-touristSpace-signalsSpace-tutorialSpace-toolsSpace-$('#controls').offsetHeight-hud.offsetHeight-header.offsetHeight-$('.tip').offsetHeight-chrome-operationSpace);
    const x=l.w*S,y=l.h*S;
    let fitScale=portrait?Math.min(w*.95/(y+26),spare/(x+148)):Math.min(w*.99/(x+159),spare/(y+26));
    if(responsiveWeb){
        webFitWidth=webBoardFrame.clientWidth;webFitHeight=webBoardFrame.clientHeight;
        // Station artwork/titles extend beyond the end of the rails; road
        // crossings need extra clearance across the other axis. Preserve a
        // single scale for both dimensions so the visual and hit grid agree.
        const crossMargin=operation?.road?64:(wide?96:26);
        fitScale=Math.max(.01,portrait?Math.min((webFitWidth-4)/(y+crossMargin),(webFitHeight-4)/(x+174)):Math.min((webFitWidth-4)/(x+174),(webFitHeight-4)/(y+crossMargin)));
    }
    const a=portrait?y:x,b=portrait?x:y;
    const frameW=portrait?26:20,frameH=portrait?148:26;
    const bw=(a+frameW)*fitScale,bh=(b+frameH)*fitScale;
    const allowZoom=fitScale*S<56;
    zoomed=zoomed&&allowZoom;
    zoomControl.hidden=!allowZoom;
    zoomControl.setAttribute('aria-pressed',String(zoomed));
    zoomControl.title=zoomed?tr('Pokaż całą planszę'):tr('Powiększ planszę');
    zoomControl.setAttribute('aria-label',zoomControl.title);
    icon($('#zoom canvas'),zoomed?'unzoom':'zoom');
    view.dataset.zoom=zoomed?'on':'off';
    const scale=zoomed?Math.max(fitScale*1.35,Math.min(52,Math.max(42,w/8))/S):fitScale;
    const sw=zoomed?(a+(portrait?28:156))*scale:bw;
    const sh=zoomed?(b+(portrait?156:28))*scale:bh;
    document.documentElement.style.setProperty('--bw',bw+'px');
    document.documentElement.style.setProperty('--bh',bh+'px');
    $('#stage').style.width=sw+'px';
    $('#stage').style.height=sh+'px';
    game.width=portrait?y+166:x+174;
    game.height=portrait?x+174:y+166;
    game.style.width=game.width*scale+'px';
    game.style.height=game.height*scale+'px';
    board.style.width=a*scale+'px';
    board.style.height=b*scale+'px';
    board.style.left=(sw-a*scale)/2+'px';
    board.style.top=(sh-b*scale)/2+'px';
    board.style.touchAction=zoomed?'pan-x pan-y':'none';
    view.scrollLeft=zoomed&&portrait?(sw-bw)*(1-(l.start+.5)/l.h):0;
    view.scrollTop=zoomed&&!portrait?(sh-bh)*(l.start+.5)/l.h:0;
    board.style.gridTemplateColumns='repeat('+(portrait?l.h:l.w)+', 1fr)';
    board.style.gridTemplateRows='repeat('+(portrait?l.w:l.h)+', 1fr)';
    const reflowFocus=responsiveWeb&&board.contains(document.activeElement)?document.activeElement?.dataset?.i:null;
    board.replaceChildren();
    tiles.forEach((v,i)=>{
        if(v<0)return;
        const x=i%l.w,y=floor(i/l.w),cell=document.createElement('button');
        const col=portrait?l.h-1-y:x,row=portrait?x:y;
        cell.style.gridColumn=col+1;cell.style.gridRow=row+1;
        cell.dataset.i=i;
        bindTurnGesture(cell,sign=>rotate(i,sign));
        cell.onfocus=()=>{focused=i};
        board.append(cell);
        nameCell(i);
    });
    if(reflowFocus!==null&&reflowFocus!==undefined)board.querySelector('[data-i="'+reflowFocus+'"]:enabled')?.focus({preventScroll:true});
    if(onboarding)syncTutorialStep();
    if(was!==portrait){
        terrain=fixedBoard(l,tiles,level,portrait,currentTheme());
        defaultTip();
    }
}
function setZoom(value){
    zoomed=value;
    layout();
    paint();
    if(zoomed)showMessage(tr('Przeciągnij planszę. Lupa przywraca pełny widok.'),2700);
    else defaultTip();
}
zoomControl.onclick=()=>setZoom(!zoomed);
// Native touch scrolling keeps taps distinct from pans. For mouse drags,
// capture only after crossing a small threshold so ordinary clicks still rotate.
let drag=null;
view.onpointerdown=e=>{
    if(!zoomed||e.button!==0||e.pointerType!=='mouse')return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:view.scrollLeft,top:view.scrollTop};
};
view.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!zoomed||!(e.buttons&1)){drag=null;return}
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!drag.panning&&Math.hypot(x,y)<5)return;
    if(!drag.panning)view.setPointerCapture(e.pointerId);
    drag.panning=true;
    view.scrollLeft=drag.left-x;
    view.scrollTop=drag.top-y;
};
view.onpointerup=view.onpointercancel=()=>{drag=null};
function nameCell(i){
    const c=board.querySelector('[data-i="'+i+'"]');
    if(!c)return;
    const dir=[tr('góra'),tr('prawo'),tr('dół'),tr('lewo')],a=(tiles[i]+Number(portrait))%4,b=(a+(tiles[i]<4?1:2))%4;
    c.disabled=occupied.has(i)||i===l.gate?.bridge||!!onboarding&&tutorialMoves[onboarding.step]?.tile!==i;
    const signalLabel=l.signals?.find(s=>s.tile===i);
    const taskLabel=(signalLabel?tr('Semafor')+' '+letters[signalLabel.train]+'. ':'')+(i===operation?.tile?tr('Zadanie kolejowe')+' · '+operationName()+'. ':'');
    const label=i===l.gate?.left||i===l.gate?.right?tr('Rozjazd przy kluczu. '):mountainMission()&&i===l.detour.marker?tr('Wymagany przystanek pociągu ')+letters[l.detour.train]+'. ':i===l.bonus?tr('Stacja premiowa. '):i===l.gate?.key?tr('Klucz do stacji ')+letters[l.gate.to]+(bridgeOpen?tr(' zebrany. '):tr('. Zbiera skład ')+letters[l.gate.from]+'. '):
        i===l.gate?.bridge?(bridgeOpen?tr('Most otwarty. '):tr('Most zamknięty. '))+tr('Stacja ')+letters[l.gate.to]+'. ':'';
    c.setAttribute('aria-label',taskLabel+label+tr('Rząd ')+c.style.gridRowStart+tr(', kolumna ')+c.style.gridColumnStart+(l.sw?.[i]?.length===3?tr('. Rozjazd trzydrożny: '):l.sw?.[i]?tr('. Rozjazd: '):tr('. Tor: '))+dir[a]+', '+dir[b]);
}
function rotate(i,sign=1,target=null,workshop=false){
    if(onboarding){
        const step=tutorialMoves[onboarding.step];
        if(paused||mode!=='ready'||!step||step.tile!==i||target!==null)return;
        if(step.sign===0){onboarding.step++;syncTutorialStep(true);return;}
        if(sign!==step.sign){onboarding.wrongDirection=true;syncTutorialStep(true);return;}
        onboarding.wrongDirection=false;
    }
    if(paused||finished||!['ready','count','run'].includes(mode)||occupied.has(i)||i===l.gate?.bridge||tiles[i]<0)return;
    const t=tiles[i];
    let next=t<4?(t+sign+4)%4:9-t;
    if(l.sw?.[i]){const opts=l.sw[i];next=opts[(opts.indexOf(t)+sign+opts.length)%opts.length];}
    if(target!==null)next=target;
    if(workshop&&!workshopActive())return;
    if(onlineActive()&&target===null)window.SwitchyardOnline?.rotate(i,sign);
    if(workshopActive()){
        runWorkshop.lastTurn=target===null?{i,before:t,after:next,entries:runWorkshop.tileEntries.get(i)||0}:null;
    }
    tiles[i]=next;
    rotated.set(i,{time:stageT,sign,help:target!==null});
    if(target!==null&&!workshop)hints--;
    nameCell(i);if(!workshop)moves++;updateNumbers();syncWorkshopControls();
    tone(600,.052,.045,'triangle',0,200);tone(175,.067,.04,'triangle',.04,90);
    if(onboarding){
        const step=tutorialMoves[onboarding.step];
        if(step&&tiles[i]===step.need){onboarding.step++;syncTutorialStep(true)}
        return;
    }
    if(mode==='ready'&&!touristMode()){
        mode='count';defaultTip();
    }
    if(!finished&&solved()&&fleet.length===1)showMessage(tr('Trasa gotowa! ')+((mode==='count'||touristMode()&&mode==='ready')?tr('Możesz ruszać.'):tr('Teraz prosto do stacji.')));
    else if(mode==='count'&&solved())showMessage(tr('Tory gotowe. Po przejeździe A przestaw migający rozjazd.'));
    else if(mode==='count'||mode==='run')defaultTip();
}
// A switch has two possible connections. A train takes the connection
// selected when it enters the tile and holds it until its rear clears it.
const fleetColors=[
    ['#db3930','#922330','#ff7a47'],
    ['#196edd','#1a3e95','#57d4ff'],
    ['#8938cd','#512985','#ec99f5']
];
const letters='ABC';
// The port is a dispatcher campaign. Ordinary/offline classic and ranked
// runs keep the original automatic departure schedule and replay rules.
function portDispatchMode(){
    return !onlineActive()&&!!fleet&&fleet.length>1&&(touristMode()||(!l?.signals&&!practice&&(['port','zachodnie-pomorze','gb-lowlands'].includes(campaignId))));
}
function nextPortDispatch(){return portDispatchMode()?fleet.find(f=>!f.launched):null}
function portDispatchStatus(f=nextPortDispatch()){
    if(!f)return {ready:false,wait:0,state:'complete'};
    const previous=fleet[f.id-1],spacing=playTimetable(level,difficulty).spacing;
    if(!previous.launched||mode!=='run')return {ready:false,wait:Math.ceil(spacing),state:'queued'};
    if(l.signals)return {ready:!paused,wait:0,state:paused?'paused':'ready'};
    const wait=Math.max(0,Math.ceil(previous.release+spacing-elapsed-1e-8));
    // The full preceding consist must clear the shared entrance block.
    // Checking only occupied would briefly permit release before it enters.
    const entrance=previous.log[0],cleared=previous.arrived||!!entrance&&previous.pos>=entrance.start+entrance.length+.99;
    if(!cleared||occupied.has(l.start*l.w))return {ready:false,wait,state:'blocked'};
    if(wait>0)return {ready:false,wait,state:'spacing'};
    return {ready:!paused,wait:0,state:paused?'paused':'ready'};
}
function syncPortDispatch(){
    const control=$('#portDispatch'),active=portDispatchMode()&&mode!=='lost'&&mode!=='won'&&!homeVisible();
    control.hidden=!active;control.disabled=true;
    if(!active)return;
    const next=nextPortDispatch(),status=portDispatchStatus(next);
    control.disabled=!status.ready;control.classList.toggle('gold',status.ready);
    $('#portDispatchLetter').textContent=next?next.letter+' ▶':'✓';
    $('#portDispatchLabel').textContent=status.ready?tr('Wyślij'):!next?tr('Gotowe'):status.state==='spacing'?status.wait+'s':tr('Czekaj');
    const label=next?(status.ready?tr('Wyślij pociąg ')+next.letter:tr('Pociąg ')+next.letter+' · '+(status.state==='spacing'?tr('Odstęp: ')+status.wait+'s':status.state==='blocked'?tr('Tor wjazdowy zajęty'):status.state==='paused'?tr('Pauza'):tr('Czeka na odjazd'))):tr('Wszystkie składy wypuszczone');
    if(control.getAttribute('aria-label')!==label){control.setAttribute('aria-label',label);control.title=label}
}
function manualDispatch(){
    const f=nextPortDispatch();
    if(!f||!portDispatchStatus(f).ready)return false;
    f.release=elapsed;
    f.launched=true;
    tone(620,.29,.04,'triangle',0,710);
    updateQueue();syncPortDispatch();
    showMessage(tr('Wypuszczono pociąg ')+f.letter,1800);
    return true;
}
function syncTouristControls(){
    const panel=$('#touristControls');
    const active=touristMode()&&!!fleet&&!homeVisible()&&['ready','count','run'].includes(mode);
    panel.hidden=!active;
    if(!active)return;
    const buttons=panel.querySelectorAll('button[data-tourist-train]');
    if(buttons.length!==fleet.length){
        panel.innerHTML=fleet.map(f=>'<button type="button" class="key tourist-train" data-tourist-train="'+f.id+'"></button>').join('');
    }
    for(const f of fleet){
        const b=panel.querySelector('[data-tourist-train="'+f.id+'"]');
        const ready=mode==='run'&&f.launched&&!f.arrived&&!paused;
        const text=f.arrived?'✓':!f.launched||mode!=='run'?tr('Czeka'):f.touristStopped?'▶ '+tr('Wznów'):'Ⅱ '+tr('Stop');
        if(b.textContent!==f.letter+' · '+text)b.textContent=f.letter+' · '+text;
        b.disabled=!ready;
        b.classList.toggle('gold',f.touristStopped&&!f.arrived);
        b.setAttribute('aria-label',tr('Pociąg ')+f.letter+' · '+(f.touristStopped?tr('Wznów jazdę'):tr('Zatrzymaj skład')));
        b.setAttribute('aria-pressed',String(f.touristStopped));
    }
}
function toggleTouristTrain(id){
    if(!touristMode()||paused||mode!=='run'||homeVisible())return false;
    const f=fleet[id];
    if(!f?.launched||f.arrived)return false;
    // Keep occupancy and all mission states intact; only this train stops.
    f.touristStopped=!f.touristStopped;
    updateQueue();syncTouristControls();return true;
}
function makeFleet(spacing){
    return l.services.map((s,id)=>({
        id,letter:letters[id],route:s,release:!touristMode()&&l.departures?l.departures[id]:spacing*id,launched:id===0,
        signalGreen:false,signalWaiting:false,signalPassed:false,
        arrived:false,exiting:false,brakeUntil:0,shieldStopped:false,touristStopped:false,cargo:workshopCargoActive(),pos:-.58,edge:0,log:[],passed:new Set(),cursor:0,chosen:null,detourEntry:null,
        next:{i:(s.start??l.start)*l.w,from:3},
        total:routeLength(s)
    }));
}
// These are player-controlled game signals, not real interlocking. A red
// signal holds the locomotive outside the approach tile. Green is permission
// to move, not protection against incorrectly set points or occupied track.
function resetSignals(){
    const panel=$('#signalControls');panel.hidden=!l.signals;
    panel.replaceChildren();
    if(l.signals)for(const f of fleet){
        const button=document.createElement('button');button.type='button';button.className='key rail-signal';
        button.dataset.signalTrain=f.id;
        button.addEventListener('click',()=>toggleRailSignal(f.id));panel.append(button);
    }
    syncSignals();
}
function toggleRailSignal(id){
    const f=fleet?.[id];
    if(!l?.signals||paused||!['ready','count','run'].includes(mode)||!f||f.signalPassed||f.arrived)return false;
    f.signalGreen=!f.signalGreen;
    if(f.signalGreen)f.signalWaiting=false;
    syncSignals();paint();return true;
}
function syncSignals(){
    const panel=$('#signalControls'),active=!!l?.signals;if(!panel)return;
    panel.hidden=!active;
    if(!active)return;
    for(const f of fleet){
        const b=panel.querySelector('[data-signal-train="'+f.id+'"]');if(!b)continue;
        const state=f.signalPassed?'passed':f.signalGreen?'green':'red';
        b.dataset.state=state;
        const text=f.letter+' · '+(f.signalPassed?'✓':f.signalGreen?tr('JEDŹ'):tr('STOP'))+(f.signalWaiting?' Ⅱ':'');
        if(b.textContent!==text)b.textContent=text;
        b.disabled=f.signalPassed||paused||!['ready','count','run'].includes(mode);
        b.setAttribute('aria-pressed',String(f.signalGreen&&!f.signalPassed));
        b.setAttribute('aria-label',tr('Semafor')+' '+f.letter+' · '+(f.signalPassed?tr('Minięty'):f.signalGreen?tr('JEDŹ'):tr('STOP'))+(f.signalWaiting?' · '+tr('Pociąg czeka'):''));
    }
}
function signalUrgent(){return !!l?.signals&&mode==='run'&&fleet.some(f=>!f.arrived&&f.launched&&!f.signalPassed&&f.route.path.indexOf(l.signals[f.id].tile)-f.cursor<=3);}
function routeLength(route){
    return 1.85+Array.from(route.turns,t=>t<4?PI/4:1).reduce((a,b)=>a+b,0);
}
function routeFor(f){
    if(f.chosen)return f.chosen;
    if(f.route.loopAlternative){
        const d=l.optionalLoop,via=f.route.alternative;
        if(f.detourEntry===null&&tiles[d.left]===Number(via.turns[via.path.indexOf(d.left)]))return via;
        if(f.detourEntry!==false&&tiles[d.right]===d.exit)return f.route.loopAlternative;
        return f.route;
    }
    if(f.route.alternative&&tiles[l.detour.left]!==5)return f.route.alternative;
    return f.route;
}
function plannedRoute(f){
    const route=routeFor(f);
    if(!f.chosen&&f.detourEntry===null&&route===f.route&&((mountainMission()&&f.id===l.detour.train)||(operation?.branchRequired&&operation.train===f.id)))return f.route.alternative;
    return route;
}
function plan(){
    // Prioritise the first train still to use each piece of track.
    const expected=new Map();
    // In junction puzzles the player, not the letter, chooses dispatch order.
    // Once a train has crossed its signal, its route has priority; red
    // approaches cannot steal hints or automatic point alignment from green.
    const priority=f=>f.signalPassed?0:f.signalGreen?1:2;
    const planningFleet=l.signals?[...fleet].sort((a,b)=>priority(a)-priority(b)||a.id-b.id):fleet;
    for(const f of planningFleet){
        if(f.arrived||f.exiting)continue;
        // A loop revisits its switches. Only skip completed steps, not
        // every tile ever visited. Honour a chosen detour at both endpoints.
        const route=plannedRoute(f);
        for(let j=f.cursor;j<route.path.length;j++){
            const i=route.path[j];
            if(expected.has(i))continue;
            expected.set(i,{need:Number(route.turns[j]),owner:f.id});
        }
    }
    return expected;
}
function corrections(){
    return [...plan()].filter(([i,goal])=>tiles[i]!==goal.need&&!occupied.has(i));
}
function solved(){return corrections().length===0}
// Purchased assists are snapshotted at reset. Never alter ranked, practice
// or Tourist play, occupied blocks, or a switch reserved for another train.
// Act just before physical entry so optional detour choices remain available.
function workshopUndoable(){
    const turn=runWorkshop.lastTurn;
    return !!turn&&tiles[turn.i]===turn.after&&!occupied.has(turn.i)&&(runWorkshop.tileEntries.get(turn.i)||0)===turn.entries;
}
function workshopConsume(id){
    runWorkshop.used[id]=(runWorkshop.used[id]||0)+1;
}
// A connected branch at an optional detour or key-loop endpoint is a
// player's routing decision, not an alignment error. The canonical plan
// describes one successful exit, not every possible lap of a loop.
function workshopRouteChoice(f,i,from){
    const detour=l.detour,gate=l.gate;
    const endpoint=(detour?.train===f.id&&(i===detour.left||i===detour.right))||
        (gate?.loop&&gate.from===f.id&&(i===gate.left||i===gate.right));
    return !!endpoint&&!!l.sw?.[i]?.includes(tiles[i])&&trackConnects(i,from);
}
function workshopAutoAlign(f,i,from){
    if(!workshopActive()||(!workshopRemaining('undo')&&!workshopRemaining('switchman'))||mode!=='run'||paused||finished||i<0||i===l.gate?.bridge||occupied.has(i)||plannedRoute(f).path[f.cursor]!==i)return false;
    if(workshopRouteChoice(f,i,from))return false;
    const goal=plan().get(i);
    const connects=t=>from===t%4||from===(t%4+(t>=4?2:1))%4;
    if(!goal||goal.owner!==f.id||goal.need===tiles[i]||!connects(goal.need))return false;
    const turn=runWorkshop.lastTurn;
    if(workshopRemaining('undo')&&workshopUndoable()&&turn.i===i&&turn.before===goal.need){
        rotate(i,1,turn.before,true);workshopConsume('undo');
        showMessage(tr('Cofnięto ostatni obrót toru.'),1800);return true;
    }
    if(workshopRemaining('switchman')&&l.sw?.[i]?.includes(goal.need)){
        rotate(i,1,goal.need,true);workshopConsume('switchman');
        showMessage(tr('Nastawniczy ustawił rozjazd dla pociągu ')+f.letter,1800);return true;
    }
    return false;
}
function workshopAutoWarning(f){
    if(!workshopRemaining('warning')||f.exiting||f.arrived||f.edge-f.pos>1.5)return;
    const route=plannedRoute(f);
    if(route.path[f.cursor]!==f.next.i)return;
    const expected=plan(),cells=[];
    for(let j=f.cursor;j<Math.min(route.path.length,f.cursor+2*workshopRank('warning'));j++){
        const i=route.path[j],goal=expected.get(i);
        const from=j===f.cursor?f.next.from:[-l.w,1,l.w,-1].indexOf(route.path[j-1]-i);
        if(tiles[i]!==Number(route.turns[j])&&goal?.owner===f.id&&!occupied.has(i)&&i!==l.gate?.bridge&&!workshopRouteChoice(f,i,from))cells.push(i);
    }
    if(!cells.length)return;
    runWorkshop.warning={cells,until:stageT+4};workshopConsume('warning');
    showMessage(tr('Sprawdź podświetlony tor pociągu ')+f.letter,1800);
}
function workshopAutoBrake(f,i,from){
    if(!workshopRemaining('brake')||i<0||tiles[i]<0||tiles[i]===undefined||i===l.gate?.bridge)return false;
    const collision=occupied.has(i),gap=!trackConnects(i,from);
    if(!collision&&(!gap||workshopRemaining('shield')))return false;
    // One charge per encounter: a still-blocked tile after three seconds
    // must be repaired or clear naturally, not burn all remaining charges.
    if(f.brakeEncounter===f.edge)return false;
    f.brakeEncounter=f.edge;f.pos=f.edge-.001;f.brakeUntil=elapsed+3;
    workshopConsume('brake');
    showMessage(tr('Hamulec awaryjny zatrzymał pociąg ')+f.letter,2600);return true;
}
let workshopControlsSignature='';
function syncWorkshopControls(){
    const toggle=$('#workshopToggle'),panel=$('#workshopPanel');
    const active=!!fleet&&workshopActive()&&!paused&&!finished&&!homeVisible()&&['ready','count','run'].includes(mode)&&Object.keys(runWorkshop.owned).length>0;
    toggle.hidden=!active;toggle.disabled=!active;
    if(!active)panel.hidden=true;
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    if(!active||panel.hidden)return;
    const available=workshopUpgrades.filter(u=>hasWorkshop(u.id));
    const signature=available.map(u=>u.id+':'+workshopRemaining(u.id)).join(';');
    if(signature===workshopControlsSignature&&$('#workshopActions').children.length)return;
    workshopControlsSignature=signature;
    $('#workshopActions').innerHTML=available.map(u=>{
        const limited=workshopLimited.includes(u.id),left=workshopRemaining(u.id);
        return '<div class="workshop-auto-status" data-workshop-status="'+u.id+'"><strong>'+tr(u.name)+'</strong><small>'+tr(limited?'Pozostało: ':'Automatycznie')+(limited?left+'/'+workshopCharges(u.id):'')+'</small></div>';
    }).join('');
    $('#workshopNote').textContent=tr('Ulepszenia uruchamiają się same. Tu sprawdzisz tylko pozostałe użycia. Gra nie jest wstrzymana.');
}
function currencyBalanceLabel(){return tr('Żetony kolejowe')+' · '+formatGameCurrency(workshopBalance(campaignProgress));}
function currencyHelpText(){
    return tr('Żetony kolejowe zdobywasz za grę: od {min} do {max} za trasę, zależnie od wyniku bez premii warsztatu i poziomu trasy. Nowa gwiazdka: {star}. Powtórka daje tylko różnicę do lepszego wyniku. Każdy kraj ma osobne saldo ({currency}).')
        .replace('{min}',formatGameCurrency(15)).replace('{max}',formatGameCurrency(25)).replace('{star}',formatGameCurrency(5)).replace('{currency}',countryCurrency[gameCountry]);
}
function updateWorkshopHome(){
    $('#homeGold').textContent=formatGameCurrency(workshopBalance(campaignProgress))+' · '+tr('Żetony kolejowe');
    $('#homeWorkshop').disabled=onlineActive();
}
function workshopLoadout(data,skin){
    const ranks=workshopRanks(data,skin);
    return Object.fromEntries(workshopEquipment(data,skin).map(id=>[id,ranks[id]]));
}
function workshopEquipmentLabels(data,skin){
    const loadout=workshopLoadout(data,skin);
    const entries=Object.entries(loadout);
    return entries.length?'<div class="workshop-fitted"><strong>'+tr('Aktywne ulepszenia')+'</strong><ul>'+entries.map(([id,rank])=>{
        const u=workshopUpgrades.find(v=>v.id===id);
        return '<li><span class="workshop-module" style="--module-color:'+workshopModuleArt[id].color+'" aria-hidden="true">◆</span>'+tr(u.name)+' · '+rank+'/3</li>';
    }).join('')+'</ul></div>':'<p class="workshop-empty">'+tr('Brak aktywnych ulepszeń')+'</p>';
}
function workshopPurchaseFeedback(notice){
    if(!notice)return '';
    if(notice.error)return '<p class="workshop-purchase-error" role="alert" tabindex="-1">'+tr(notice.error)+'</p>';
    const u=workshopUpgrades.find(v=>v.id===notice.id);
    return '<div class="workshop-purchase-success" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">'+
        '<strong>✓ '+tr('Ulepszenie kupione!')+'</strong><span>'+tr(u.name)+' · '+tr('Poziom')+' '+notice.rank+'/3</span>'+
        '<div class="workshop-transaction"><b>−'+formatGameCurrency(notice.cost)+'</b><span>'+tr('Saldo: ')+formatGameCurrency(notice.before)+' → '+formatGameCurrency(notice.after)+'</span></div>'+
        '<small>'+tr('Aktywne na wszystkich lokomotywach w kraju.')+'</small></div>';
}
// The workshop browses unlocked locomotives only. Browsing is intentionally
// separate from selecting a locomotive for play or buying its equipment.
function workshopCarousel(models,skin){
    const i=models.findIndex(m=>m.id===skin),current=models[i],active=skin===campaignProgress.skin;
    const adjacent=(model,direction)=>'<div class="workshop-adjacent '+direction+'" aria-hidden="true">'+
        (model?'<canvas data-train="'+model.id+'"></canvas>':'')+'</div>';
    const arrow=(direction,label,disabled,glyph)=>'<button type="button" class="key workshop-arrow" id="workshop-'+direction+
        '" aria-describedby="workshop-current" aria-label="'+tr(label)+'" '+(disabled?'disabled':'')+'>'+glyph+'</button>';
    return '<section class="workshop-carousel" aria-label="'+tr('Przegląd lokomotyw')+'">'+
        '<h3>'+tr('Przegląd lokomotyw')+'</h3>'+
        '<div class="workshop-carousel-frame">'+arrow('prev','Poprzednia lokomotywa',i===0,'‹')+
        '<div id="workshop-track" tabindex="0" role="group" aria-describedby="workshop-current workshop-swipe-hint" aria-label="'+tr('Przeglądaj lokomotywy')+'">'+
        '<div class="workshop-carousel-strip">'+adjacent(models[i-1],'previous')+
        '<div class="workshop-model"><canvas data-train="'+skin+'" aria-hidden="true"></canvas></div>'+adjacent(models[i+1],'next')+'</div></div>'+
        arrow('next','Następna lokomotywa',i===models.length-1,'›')+'</div>'+
        '<div class="workshop-carousel-caption" id="workshop-current" data-model="'+skin+'" role="status" aria-live="polite" aria-atomic="true">'+
        '<strong>'+tr(current.name)+'</strong><span class="workshop-carousel-count">'+(i+1)+' / '+models.length+'</span>'+
        (active?'<span class="workshop-carousel-active">✓ '+tr('Wybrana do gry')+'</span>':'')+'</div>'+
        (models.length>1?'<p id="workshop-swipe-hint">'+tr('Przesuń palcem w lewo lub prawo albo użyj strzałek.')+'</p>':
            '<p id="workshop-swipe-hint">'+tr('Odblokuj kolejne lokomotywy w kampanii.')+'</p>')+'</section>';
}
function bindWorkshopCarousel(models,skin,back){
    const index=models.findIndex(m=>m.id===skin),track=$('#workshop-track'),strip=track.querySelector('.workshop-carousel-strip');
    const go=(target,focus)=>{
        if(target<0||target>=models.length||target===index)return;
        const scroll=modal.scrollTop;
        workshopPicker(back,models[target].id);
        // Keep browsing in place, rather than jumping to the workshop title
        // or auto-selecting the equipped engine each time a model changes.
        modal.scrollTop=scroll;
        const next=focus&&$('#'+focus);
        if(next&&!next.disabled)next.focus({preventScroll:true});
        else $('#workshop-track').focus({preventScroll:true});
    };
    $('#workshop-prev').onclick=()=>go(index-1,'workshop-prev');
    $('#workshop-next').onclick=()=>go(index+1,'workshop-next');
    track.parentElement.addEventListener('keydown',e=>{
        let target;
        if(e.key==='ArrowLeft')target=index-1;
        else if(e.key==='ArrowRight')target=index+1;
        else if(e.key==='Home')target=0;
        else if(e.key==='End')target=models.length-1;
        else return;
        e.preventDefault();go(target,e.target.id||'workshop-track');
    });
    let gesture=null;
    track.addEventListener('pointerdown',e=>{
        if(!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0)||models.length<2)return;
        gesture={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};
        track.setPointerCapture(e.pointerId);
    });
    track.addEventListener('pointermove',e=>{
        if(gesture?.id!==e.pointerId)return;
        const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
        if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.25)gesture.horizontal=true;
        if(!gesture.horizontal)return;
        track.classList.add('dragging');
        const boundary=(dx<0&&index===models.length-1)||(dx>0&&index===0);
        const offset=Math.max(-140,Math.min(140,dx*(boundary ? .25 : 1)));
        strip.style.transform='translateX('+offset+'px)';
    });
    const cancel=()=>{
        gesture=null;track.classList.remove('dragging');strip.style.transform='';
    };
    track.addEventListener('pointerup',e=>{
        if(gesture?.id!==e.pointerId)return;
        const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
        cancel();
        if(Math.abs(dx)>=38&&Math.abs(dx)>Math.abs(dy)*1.25)go(index+(dx<0?1:-1),'workshop-track');
    });
    track.addEventListener('pointercancel',cancel);
    track.addEventListener('lostpointercapture',cancel);
}
function workshopPicker(back=showHome,skin=campaignProgress.skin,notice=null){
    if(onlineActive())return;
    // Retired generic liveries stay readable in old saves, but only the
    // currently selected legacy engine (if any) remains visible to its owner.
    const models=campaignSkins.filter(s=>s.unlocked(campaignProgress)&&(locomotiveById(s.id)||s.id===campaignProgress.skin));
    if(!models.some(m=>m.id===skin))skin=campaignProgress.skin;
    const balance=workshopBalance(campaignProgress),ranks=workshopRanks(campaignProgress,skin),equipped=workshopEquipment(campaignProgress,skin);
    show(tr('Warsztat'),'<div class="workshop-balance"><strong>'+formatGameCurrency(balance)+'</strong></div><p>'+currencyHelpText()+'</p>'+
        workshopCarousel(models,skin)+
        workshopEquipmentLabels(campaignProgress,skin)+'<p class="workshop-shared-note">'+tr('Ulepszenia kupujesz raz dla całego kraju. Wszystkie działają automatycznie na każdej lokomotywie.')+'</p>'+
        '<p>'+tr('Wyposażenie: ')+equipped.length+'/'+workshopUpgrades.length+'</p><div class="workshop-list">'+workshopUpgrades.map(u=>{
            const rank=ranks[u.id]||0,active=equipped.includes(u.id),cost=u.costs[rank];
            return '<article class="'+(active?'fitted':'')+'"><strong>'+tr(u.name)+' · '+rank+'/3</strong>'+(active?'<span class="workshop-fitted-tag">✓ '+tr('Aktywne')+'</span>':'')+ '<p>'+tr(u.description)+'</p>'+workshopPurchaseFeedback(notice?.id===u.id?notice:null)+'<button class="key '+(rank<3&&balance>=cost?'gold':'')+'" data-buy-upgrade="'+u.id+'" '+(rank===3||balance<cost?'disabled':'')+'>'+ (rank===3?'✓ '+tr('Maksymalny poziom'):formatGameCurrency(cost)+' · '+tr('Ulepsz'))+'</button>'+
            (rank<3&&balance<cost?'<small class="workshop-price-gap">'+tr('Brakuje: ')+formatGameCurrency(cost-balance)+'</small>':'')+'</article>';
        }).join('')+'</div><p>'+tr('Ulepszenia działają automatycznie od następnej próby w kampanii i swobodnej grze. Online, trening i tryb Turysta pozostają bez bonusów. Żetony kolejowe to wyłącznie nagrody w grze: nie są pieniędzmi, nie można ich kupić, wypłacić ani wymieniać między krajami.')+'</p>'+
        (skin!==campaignProgress.skin?choice('workshop-equip',tr('Wybierz do gry')):'')+choice('workshop-back',tr('Wróć'),false),back);
    drawCollectionArt();
    if(notice){
        // Re-anchor the actual purchased control, not the old scroll offset:
        // the freshly updated equipment list and feedback can change the
        // height of earlier rows. Only move as far as needed to show feedback.
        const button=modal.querySelector('[data-buy-upgrade="'+notice.id+'"]');
        const feedback=modal.querySelector('.workshop-purchase-success,.workshop-purchase-error');
        if(button&&feedback){
            modal.scrollTop+=button.getBoundingClientRect().top-notice.buttonTop;
            const top=modal.querySelector('.modal-heading').getBoundingClientRect().bottom+8;
            const bottom=modal.getBoundingClientRect().bottom-8;
            if(button.getBoundingClientRect().bottom>bottom)modal.scrollTop+=button.getBoundingClientRect().bottom-bottom;
            if(feedback.getBoundingClientRect().top<top)modal.scrollTop-=top-feedback.getBoundingClientRect().top;
            feedback.focus({preventScroll:true});
        }
    }
    bindWorkshopCarousel(models,skin,back);
    $('#workshop-back').onclick=back;
    if($('#workshop-equip'))$('#workshop-equip').onclick=()=>{selectLocomotive(skin);workshopPicker(back,skin)};
    modal.querySelectorAll('[data-buy-upgrade]').forEach(button=>button.onclick=()=>{
        // Recalculate from durable balance immediately before purchase.
        // Never display success until the single-country save commits.
        const current=loadCampaignProgress();
        const id=button.dataset.buyUpgrade,before=workshopBalance(current),buttonTop=button.getBoundingClientRect().top;
        const purchased=workshopPurchase(current,skin,id);
        if(!purchased||!saveCampaignProgress(purchased)){
            workshopPicker(back,skin,{id,buttonTop,error:'Nie udało się zapisać zakupu. Spróbuj ponownie.'});return;
        }
        campaignProgress=purchased;
        const rank=workshopRanks(purchased,skin)[id],after=workshopBalance(purchased);
        updateWorkshopHome();paintHomeTrain();workshopPicker(back,skin,{id,rank,before,after,cost:before-after,buttonTop});
    });
}
function hint(){
    if(onlineActive()||paused||finished||hints<=0)return;
    const fix=corrections()[0];
    if(!fix){
        showMessage(fleet.length>1?tr('Tory gotowe. Zmieniaj migające rozjazdy po przejeździe.'):tr('Tory są już połączone.'),1900);
        return;
    }
    const [i,{need}]=fix;
    rotate(i,1,need);
    tone(750,.2,.04,'sine',.06,955);
}
function depart(){
    if(onboarding){if(onboarding.step!==4||!solved())return;onboarding.step=5;}
    if(zoomed)setZoom(false);
    departureRemaining=(touristMode()||onboarding)?0:Math.max(0,Math.min(originalPlanningLimit,remaining-(limit-originalPlanningLimit)));
    remaining=0;mode='run';if(masteryRun?.eligible&&masteryRun.fastPreset)playbackRate=4;whistle();action();defaultTip();timer();updateQueue();
    if(onlineActive())window.SwitchyardOnline?.racePulse();
}
function drive(){
    if(paused)return;
    if(onboarding&&mode==='run')return;
    if(mode==='run')pauseGame();else if(mode==='count'||mode==='ready'){if(onlineActive())window.SwitchyardOnline?.depart();depart()}
}
function incident(f,reason){
    issue=reason;
    culprit=f.id;
    f.pos=f.edge;
    endGame(false);
}
function trackConnects(i,from){
    const t=tiles[i];
    if(!Number.isInteger(i)||i<0||t===undefined||t<0)return false;
    const a=t%4,b=(a+(t>=4?2:1))%4;
    return from===a||from===b;
}
function protectWithShield(f,i,from){
    // Only a real, rotatable, currently unoccupied tile can be corrected
    // while stopped. Never teleport back from a board edge or station.
    if(!hasWorkshop('shield')||!workshopRemaining('shield')||i<0||tiles[i]<0||tiles[i]===undefined||i===l.gate?.bridge||occupied.has(i)||trackConnects(i,from))return false;
    const connects=t=>from===t%4||from===(t%4+(t>=4?2:1))%4;
    if(l.sw?.[i]&&!l.sw[i].some(connects))return false;
    runWorkshop.used.shield=(runWorkshop.used.shield||0)+1;
    f.pos=f.edge-.001;
    f.shieldStopped=true;
    showMessage(tr('Tarcza zatrzymała pociąg ')+f.letter+tr('. Popraw oznaczony tor.'),3000);
    tone(360,.2,.05,'triangle',0,200);
    return true;
}
// Campaign operation state is transient; achievements still use the existing
// best score and capped currency. The board remains fixed across retries.
const cargoText=(pl,en)=>gameLanguage==='en'?en:pl;
const cargoColors=['#be503b','#418bb0','#d3a33c','#4f9e77','#8f66a3','#e07e45','#8597bb','#a16e51'];
function cargoCrateArt(g,x,y,w,h,id){
    const color=cargoColors[(id-1)%cargoColors.length];
    bevel(g,x,y,w,h,color,'#fff0c1','#513c35',ink,2);
    for(let a=x+5;a<x+w-3;a+=4){box(g,'#28233766',a,y+4,1,h-8);box(g,'#fff3cc55',a+1,y+4,1,h-8);}
    box(g,ink,x+2,y+h-5,w-4,2);box(g,'#ddd1a9',x+3,y+3,3,3);box(g,'#ddd1a9',x+w-6,y+3,3,3);
}
function openCargoLoading(op){
    if(op!==operation||op.kind!=='cargo'||op.phase!=='waiting')return;
    if(!op.loading)op.loading={layout:cargoLayout(l,campaignId,campaignStage),placed:[],held:null,turn:0,crane:{zone:'yard',id:null},last:null,error:''};
    const state=op.loading;
    // One world scale for every crate in this terminal, regardless of its shape.
    const cargoUnit=Math.min(20,Math.floor(42/Math.max(...state.layout.pieces.map(p=>Math.max(p.w,p.h)))));
    op.phase='working';
    let observer=null,drag=null;
    const disconnect=()=>{observer?.disconnect();observer=null;};
    const closeCargo=()=>{disconnect();if(operation===op){op.phase=cargoComplete(state.layout,state.placed)?'ready':'waiting';}dismiss();updateMission();updateQueue();syncOperation();};
    show(cargoText('Terminal kontenerowy','Container terminal'),
        '<section class="cargo-loading" id="cargoLoading">'+
        '<p class="cargo-instructions">'+cargoText('Przesuń suwnicę palcem lub dotknij celu. Chwyć kontener na placu, przesuń go nad wagon, obróć w razie potrzeby i opuść.','Drag the crane or tap a target. Grab a container in the yard, move it above the wagon, rotate if needed and lower it.')+'</p>'+
        '<div id="cargoBody"></div></section>',closeCargo);
    function atTarget(){const c=state.crane;return c.zone==='yard'?$('#cargoBody')?.querySelector('[data-cargo-piece="'+c.id+'"]'):$('#cargoBody')?.querySelector('[data-cargo-slot="'+(c.y*state.layout.w+c.x)+'"]');}
    function renderCrane(){
        const scene=$('#cargoScene'),gantry=$('#cargoGantry'),status=$('#cargoStatus'),action=$('#cargoGrab');
        if(!scene||!gantry||!status||!action)return;
        const {layout,placed,crane,held}=state,complete=cargoComplete(layout,placed),target=atTarget();
        const pick=crane.zone==='yard'&&layout.pieces.find(p=>p.id===crane.id&&!placed.some(q=>q.id===p.id));
        const turn=state.turn,dim=held?cargoDimensions(layout,held,turn):null;
        const attempt=held&&crane.zone==='deck'?cargoTryPlace(layout,placed,held,crane.x,crane.y,turn):null;
        scene.querySelectorAll('.crane-target,.crane-fit,.crane-blocked').forEach(e=>e.classList.remove('crane-target','crane-fit','crane-blocked'));
        target?.classList.add('crane-target');
        if(dim&&crane.zone==='deck')for(let dy=0;dy<dim.h;dy++)for(let dx=0;dx<dim.w;dx++){
            const x=crane.x+dx,y=crane.y+dy;if(x>=layout.w||y>=layout.h)continue;
            scene.querySelector('[data-cargo-slot="'+(y*layout.w+x)+'"]')?.classList.add(attempt?'crane-fit':'crane-blocked');
        }
        const sr=scene.getBoundingClientRect(),r=target?.getBoundingClientRect();
        gantry.style.setProperty('--crane-x',Math.round(r?r.left+r.width/2-sr.left:sr.width/2)+'px');
        gantry.style.setProperty('--crane-y',Math.max(28,Math.round(r?r.top+r.height/2-sr.top:28))+'px');
        gantry.classList.toggle('carrying',!!held);gantry.classList.toggle('can-lower',!!attempt);
        const art=$('#cargoHeld');art.hidden=!held;
        if(held&&dim){art.width=dim.w*25;art.height=dim.h*25;cargoCrateArt(ctx(art),1,1,art.width-2,art.height-2,held);art.style.width=dim.w*cargoUnit+'px';art.style.height=dim.h*cargoUnit+'px';}
        action.disabled=complete||(!held&&!pick)||(held&&crane.zone==='yard'&&crane.id!==held);
        action.textContent=held?(crane.zone==='yard'?cargoText('Odłóż na plac','Return to yard'):cargoText('Opuść na wagon','Lower onto wagon')):cargoText('Chwyć kontener','Grab container');
        $('#cargoRotate').disabled=!held||complete||layout.pieces.find(p=>p.id===held).w===layout.pieces.find(p=>p.id===held).h;
        status.textContent=state.error||(complete?cargoText('Ładunek gotowy! Wszystkie kontenery na wagonie.','Cargo secured! All containers are on the wagon.'):
            held?(crane.zone==='deck'?(attempt?cargoText('Zielone pola: opuść kontener na wagon.','Green cells: lower the container onto the wagon.'):cargoText('Czerwone pola: kontener nie mieści się tutaj.','Red cells: container does not fit here.')):cargoText('Kontener na haku. Przesuń go nad wagon.','Container on the hook. Move it above the wagon.')):
            pick?cargoText('Hak nad kontenerem ','Hook above container ')+pick.id+' · '+pick.w+'×'+pick.h:cargoText('Przesuń hak nad kontener na placu.','Move the hook above a container in the yard.'));
    }
    function moveTo(target){
        if(!target||cargoComplete(state.layout,state.placed))return;
        const piece=target.dataset.cargoPiece,slot=target.dataset.cargoSlot;
        if(piece!==undefined)state.crane={zone:'yard',id:Number(piece)};
        else if(slot!==undefined){const i=Number(slot);state.crane={zone:'deck',x:i%state.layout.w,y:Math.floor(i/state.layout.w)};}
        else return;
        state.error='';renderCrane();
    }
    const update=(focus=null)=>{
        if(operation!==op||!$('#cargoBody'))return;
        disconnect();
        const {layout,placed}=state,complete=cargoComplete(layout,placed);
        op.phase=complete?'ready':'working';
        const filled=placed.reduce((sum,p)=>{const d=cargoDimensions(layout,p.id,p.turn);return sum+d.w*d.h},0);
        const busy=Array.from({length:layout.w*layout.h},(_,i)=>{
            const x=i%layout.w,y=Math.floor(i/layout.w),p=placed.find(p=>{const d=cargoDimensions(layout,p.id,p.turn);return x>=p.x&&x<p.x+d.w&&y>=p.y&&y<p.y+d.h;});
            return '<button type="button" class="cargo-slot '+(p?'occupied':'')+'" data-cargo-slot="'+i+'" style="grid-column:'+(x+1)+';grid-row:'+(y+1)+'" aria-label="'+cargoText('Przesuń hak: wiersz ','Move hook: row ')+(y+1)+cargoText(', kolumna ',', column ')+(x+1)+(p?cargoText(', zajęte',', occupied'):'')+'" '+(complete?'disabled':'')+'></button>';
        }).join('');
        const crates=placed.map(p=>{const d=cargoDimensions(layout,p.id,p.turn);return '<canvas data-cargo-placed="'+p.id+'" class="cargo-crate '+(p.id===state.last?.id?'cargo-recent':'')+'" width="'+d.w*24+'" height="'+d.h*24+'" style="grid-column:'+(p.x+1)+' / span '+d.w+';grid-row:'+(p.y+1)+' / span '+d.h+'" aria-hidden="true"></canvas>'}).join('');
        const pieces=layout.pieces.map(p=>{const gone=placed.some(q=>q.id===p.id)||state.held===p.id;return '<button type="button" class="cargo-piece '+(gone?'vacant':'')+'" data-cargo-piece="'+p.id+'" aria-label="'+cargoText('Przesuń hak: kontener ','Move hook: container ')+p.id+' · '+p.w+' × '+p.h+'" '+(complete?'disabled':'')+'><canvas width="64" height="48" data-cargo-art="'+p.id+'" aria-hidden="true" '+(gone?'hidden':'')+'></canvas><span>'+p.id+' · '+p.w+'×'+p.h+(state.held===p.id?' · ↑':gone?' · ✓':'')+'</span></button>';}).join('');
        $('#cargoBody').innerHTML='<div class="cargo-progress"><strong>'+cargoText('Załadowano ','Loaded ')+placed.length+' / '+layout.pieces.length+'</strong><span>'+filled+' / '+layout.w*layout.h+' '+cargoText('pól','cells')+'</span></div>'+
            '<div class="cargo-scene" id="cargoScene"><div class="cargo-rail" aria-hidden="true"></div><div class="cargo-zone-label">'+cargoText('PLAC KONTENEROWY','CONTAINER YARD')+'</div><div class="cargo-yard" role="group" aria-label="'+cargoText('Kontenery na placu','Containers in yard')+'">'+pieces+'</div>'+
            '<div class="cargo-zone-label">'+cargoText('WAGON TOWAROWY','FREIGHT WAGON')+'</div><div class="cargo-deck" style="--cargo-cols:'+layout.w+';--cargo-rows:'+layout.h+'" role="group" aria-label="'+cargoText('Wagon, siatka ','Wagon deck, grid ')+layout.w+' × '+layout.h+'">'+busy+crates+'</div>'+
            '<div class="cargo-gantry" id="cargoGantry" aria-hidden="true"><div class="cargo-trolley"></div><div class="cargo-cables"></div><div class="cargo-hook"></div><canvas id="cargoHeld" hidden></canvas></div></div>'+
            '<div class="cargo-status" id="cargoStatus" role="status"></div>'+
            '<button type="button" class="key gold cargo-grab" id="cargoGrab"></button>'+
            '<div class="cargo-actions"><button type="button" class="key" id="cargoRotate">'+cargoText('Obróć ↻','Rotate ↻')+'</button><button type="button" class="key" id="cargoUndo" '+(!placed.length&&!state.held?'disabled':'')+'>'+cargoText('Cofnij','Undo')+'</button><button type="button" class="key" id="cargoReset" '+(!placed.length&&!state.held?'disabled':'')+'>'+cargoText('Od nowa','Reset')+'</button></div>'+
            '<button type="button" id="cargoDispatch" class="key gold" '+(!complete?'disabled':'')+'>'+cargoText('Wypuść skład','Dispatch train')+'</button>';
        for(const c of $('#cargoBody').querySelectorAll('[data-cargo-art]:not([hidden])')){const p=layout.pieces.find(p=>p.id===Number(c.dataset.cargoArt));const w=p.w*cargoUnit,h=p.h*cargoUnit;cargoCrateArt(ctx(c),Math.round((64-w)/2),Math.round((48-h)/2),w,h,p.id);}
        for(const c of $('#cargoBody').querySelectorAll('[data-cargo-placed]'))cargoCrateArt(ctx(c),1,1,c.width-2,c.height-2,Number(c.dataset.cargoPlaced));
        const scene=$('#cargoScene'),findTarget=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-cargo-piece],[data-cargo-slot]');
        scene.addEventListener('pointerdown',e=>{if(complete||e.button!==0)return;const t=findTarget(e.clientX,e.clientY);if(!t||!scene.contains(t))return;drag=e.pointerId;scene.setPointerCapture?.(e.pointerId);moveTo(t);});
        scene.addEventListener('pointermove',e=>{if(drag!==e.pointerId)return;const t=findTarget(e.clientX,e.clientY);if(t&&scene.contains(t))moveTo(t);});
        for(const event of ['pointerup','pointercancel','lostpointercapture'])scene.addEventListener(event,e=>{if(drag===e.pointerId)drag=null;});
        // Tap/keyboard activation is a movement command, never a pickup or drop.
        for(const b of scene.querySelectorAll('[data-cargo-piece],[data-cargo-slot]'))b.onclick=()=>moveTo(b);
        $('#cargoGrab').onclick=()=>{
            const c=state.crane;
            if(!state.held){if(c.zone!=='yard'||!layout.pieces.some(p=>p.id===c.id)||state.placed.some(p=>p.id===c.id))return;state.held=c.id;state.turn=0;}
            else if(c.zone==='yard'){if(c.id!==state.held)return;state.held=null;state.turn=0;}
            else {const next=cargoTryPlace(layout,state.placed,state.held,c.x,c.y,state.turn);if(!next){if(masteryRun)masteryRun.cargoMistakes++;state.error=cargoText('Nie mieści się tutaj lub pole jest zajęte. Obróć kontener albo przesuń suwnicę.','It does not fit here or overlaps another container. Rotate it or move the crane.');renderCrane();return;}state.placed=next;state.last=next.at(-1);state.held=null;state.turn=0;}
            state.error='';update('#cargoGrab');
        };
        $('#cargoRotate').onclick=()=>{if(!state.held)return;state.turn=1-state.turn;state.error='';renderCrane();};
        $('#cargoUndo').onclick=()=>{const id=state.held||state.placed.pop()?.id;if(!id)return;if(masteryRun)masteryRun.cargoMistakes++;state.held=null;state.crane={zone:'yard',id};state.turn=0;state.last=null;state.error='';update();};
        $('#cargoReset').onclick=()=>{if(masteryRun)masteryRun.cargoMistakes++;state.placed=[];state.held=null;state.crane={zone:'yard',id:null};state.turn=0;state.last=null;state.error='';update();};
        $('#cargoDispatch').onclick=()=>{if(operation!==op||!cargoComplete(layout,state.placed))return;disconnect();op.phase='ready';dismiss();operationAction();};
        renderCrane();requestAnimationFrame(()=>{if(scene.isConnected)renderCrane();});
        if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>{if(scene.isConnected)renderCrane();else disconnect();});observer.observe(scene);}
        if(focus)$('#cargoBody').querySelector(focus)?.focus({preventScroll:true});
    };
    update();
}
function operationName(){return operation?tr(operation.kind==='crossing'?'Rogatki':operation.kind==='station'?'Przystanek pasażerski':'Załadunek kontenerów'):''}
function operationInstructions(){
    return operation.kind==='crossing'?tr('Zamknij rogatki, gdy pociąg zbliży się do oznaczonego przejazdu. Zbyt wczesne lub zbyt późne zamknięcie odbiera premię; otwórz rogatki zaraz po zwolnieniu przejazdu.'):
        operation.kind==='station'?tr(touristMode()?'Na przystanku otwórz drzwi, poczekaj na pasażerów i zamknij je przed odjazdem. W trybie Turysta nie ma okien czasowych.':'Na przystanku poczekaj na zielony sygnał, otwórz drzwi, zaczekaj na zakończenie wsiadania i zamknij je w kolejnym zielonym oknie. Za zbyt wczesne lub późne działania tracisz 100 pkt premii, ale możesz bezpiecznie dokończyć trasę.'):
        operation.branchRequired?tr('Terminal jest na bocznym torze. Wybierz objazd albo pętlę powrotną. Załaduj kontenery i wypuść skład do stacji.'):
        cargoText('Skład zatrzyma się przy terminalu. Ułóż wszystkie kontenery na wagonie, a potem wyślij skład do stacji.','The train stops at the terminal. Fit all containers on the wagon, then dispatch it to the station.');
}
function operationDistance(){
    if(!operation||!fleet)return Infinity;
    const f=fleet[operation.train];if(!f.launched||f.arrived||f.exiting)return Infinity;
    if(f.next.i===operation.tile)return Math.max(0,f.edge-f.pos);
    const route=plannedRoute(f),index=route.path.indexOf(operation.tile,f.cursor);
    if(index<0)return Infinity;
    let distance=Math.max(0,f.edge-f.pos);
    for(let i=f.cursor;i<index;i++)distance+=Number(route.turns[i])>=4?1:PI/4;
    return distance;
}
function operationHolds(f){return !!operation&&f?.id===operation.train&&['waiting','working','ready'].includes(operation.phase)}
function operationUrgent(){return signalUrgent()||!!operation&&mode==='run'&&operation.phase!=='done'&&(['blocked','clear','waiting','working','ready','stopping','passing'].includes(operation.phase)||operationDistance()<=7);}
// Passenger stops use game time, not wall time. The train is physically
// secured throughout the stop; early/late actions lose only the task bonus,
// never release moving passengers or force the player into an unwinnable run.
const passengerWindowSeconds=()=>({easy:6,normal:5,hard:4}[difficulty]||5);
const passengerIssueText={
    'early-open':'Drzwi otwierano za wcześnie',
    'late-open':'Minęło okno otwarcia drzwi',
    'early-close':'Próbowano zamknąć drzwi za wcześnie',
    'late-close':'Minęło okno zamknięcia drzwi'
};
function passengerPenalty(reason){
    if(touristMode())return;
    operation.passengerIssues??=[];
    if(!operation.passengerIssues.includes(reason))operation.passengerIssues.push(reason);
    operation.penalty=true;
}
function passengerArrival(){
    operation.openFrom=elapsed+(touristMode()?0:1);
    operation.openUntil=operation.openFrom+passengerWindowSeconds();
}
function passengerClock(){
    const t=elapsed+1e-8;
    if(operation.phase==='waiting'&&elapsed>operation.openUntil+1e-8&&!touristMode())passengerPenalty('late-open');
    if(operation.phase==='working'&&t>=operation.deadline)operation.phase='ready';
    if(operation.phase==='ready'&&elapsed>operation.closeUntil+1e-8&&!touristMode())passengerPenalty('late-close');
}
function passengerAction(){
    passengerClock();
    const t=elapsed+1e-8;
    if(operation.phase==='waiting'){
        if(!touristMode()&&t<operation.openFrom){passengerPenalty('early-open');return false;}
        operation.phase='working';
        operation.deadline=elapsed+operation.dwell;
        operation.closeUntil=operation.deadline+passengerWindowSeconds();
        return true;
    }
    if(operation.phase==='working'){
        // Doors cannot close until transfer completes, even after an early tap.
        passengerPenalty('early-close');return false;
    }
    if(operation.phase==='ready'){
        operation.phase='done';return true;
    }
    return false;
}
function passengerFeedback(){
    const t=elapsed,seconds=end=>Math.max(0,Math.ceil(end-t-1e-8));
    let label=tr('Otwórz drzwi'),status='',enabled=false,window='wait';
    const free=touristMode();
    if(operation.phase==='approach'||operation.phase==='stopping'){
        status=tr('Skład jedzie do oznaczonego miejsca');
    }else if(operation.phase==='waiting'){
        enabled=true;
        if(!free&&t+1e-8<operation.openFrom)status=tr('Poczekaj na sygnał otwarcia: ')+seconds(operation.openFrom)+' s';
        else if(!free&&t>operation.openUntil){window='late';status=tr('Otwórz drzwi — po czasie');}
        else {window='now';status=tr('Otwórz teraz')+(free?'':' · '+seconds(operation.openUntil)+' s');}
    }else if(operation.phase==='working'){
        label=tr('Zamknij drzwi');
        status=tr('Drzwi otwarte • pasażerowie: ')+seconds(operation.deadline)+' s';
        enabled=!free;window='boarding';
    }else if(operation.phase==='ready'){
        label=tr('Zamknij drzwi i odjedź');enabled=true;
        if(!free&&t>operation.closeUntil){window='late';status=tr('Zamknij drzwi — po czasie');}
        else {window='now';status=tr('Wszyscy wsiedli — zamknij teraz')+(free?'':' · '+seconds(operation.closeUntil)+' s');}
    }else if(operation.phase==='done'){window='complete';}
    const issue=operation.passengerIssues?.at(-1);
    if(issue)status+=(status?' · ':'')+tr(passengerIssueText[issue])+' · '+tr('bez premii');
    // Visual meter: fill while settling/boarding; count down only inside a
    // regular green action window. The same information is in the live text.
    let progress=0;
    if(operation.phase==='waiting')progress=window==='wait'?1-(operation.openFrom-t):free?1:(operation.openUntil-t)/passengerWindowSeconds();
    else if(operation.phase==='working')progress=1-(operation.deadline-t)/operation.dwell;
    else if(operation.phase==='ready')progress=free?1:(operation.closeUntil-t)/passengerWindowSeconds();
    else if(operation.phase==='done')progress=1;
    return {label,status,enabled,window,progress:Math.max(0,Math.min(1,progress))};

}
function operationClock(){
    if(!operation||mode!=='run')return;
    if(operation.kind==='crossing'){
        if(!touristMode()&&['closed','passing'].includes(operation.phase)&&elapsed>operation.deadline)operation.penalty=true;
        if(operation.phase==='passing'&&!occupied.has(operation.tile)){operation.phase='clear';operation.deadline=elapsed+5;}
        if(!touristMode()&&operation.phase==='clear'&&elapsed>operation.deadline)operation.penalty=true;
    }else if(operation.kind==='station'){passengerClock();}
}
function operationAction(){
    if(!operation||mode!=='run'||paused||homeVisible())return false;
    if(operation.kind==='crossing'){
        if(operation.phase==='open'||operation.phase==='blocked'){
            const distance=operationDistance();if(distance<operation.window.near||distance>operation.window.far||operation.phase==='blocked')operation.penalty=true;
            operation.phase='closed';operation.deadline=elapsed+Math.max(12,(Number.isFinite(distance)?distance:6)/speed+6);
        }else if(operation.phase==='clear'){operation.phase='done';if(fleet.every(f=>f.arrived))endGame(true);}
        else return false;
    }else if(operation.kind==='station'){
        const changed=passengerAction();
        syncPlayback();updateMission();updateQueue();return changed;
    }else if(operation.kind==='cargo'&&operation.phase==='waiting'){
        openCargoLoading(operation);return true;
    }else if(operation.phase==='waiting'){
        operation.phase='working';operation.deadline=elapsed+operation.dwell;
    }else if(operation.phase==='ready'){
        if(operation.kind==='cargo'&&(!operation.loading||!cargoComplete(operation.loading.layout,operation.loading.placed)))return false;
        operation.phase='done';if(operation.kind==='cargo')fleet[operation.train].missionCargo=true;
    }else return false;
    syncPlayback();updateMission();updateQueue();return true;
}
function syncOperation(){
    const panel=$('#operationBar'),button=$('#operationAction');panel.hidden=!operation;if(!operation||operation.kind!=='station')delete panel.dataset.doorWindow;if(!operation){button.disabled=true;return;}
    const f=fleet?.[operation.train];if(!f)return;
    let label='',status='',enabled=false;
    if(operation.kind==='crossing'){
        const distance=operationDistance(),ready=distance>=operation.window.near&&distance<=operation.window.far;
        if(operation.phase==='open'){label=tr('Zamknij rogatki');status=ready?tr('Pociąg blisko — teraz!'):distance<operation.window.near?tr('Pociąg tuż przed przejazdem!'):tr('Zaczekaj na pociąg');enabled=true;}
        else if(operation.phase==='blocked'){label=tr('Zamknij rogatki');status=tr('Pociąg czeka przed przejazdem');enabled=true;}
        else if(operation.phase==='closed'||operation.phase==='passing'){label=tr('Rogatki zamknięte');status=operation.penalty?tr('Poza oknem czasu — bez premii'):tr('Czekaj aż skład przejedzie');}
        else if(operation.phase==='clear'){label=tr('Otwórz rogatki');status=operation.penalty?tr('Otwórz przejazd — bez premii'):tr('Przejazd wolny — otwórz!');enabled=true;}
    }else if(operation.kind==='station'){
        const feedback=passengerFeedback();({label,status,enabled}=feedback);panel.dataset.doorWindow=feedback.window;panel.style.setProperty('--door-progress',100*feedback.progress+'%');
    }else{
        label=operation.kind==='cargo'?tr('Załaduj kontenery'):tr('Otwórz drzwi');
        if(operation.phase==='approach'||operation.phase==='stopping')status=tr('Skład jedzie do oznaczonego miejsca');
        else if(operation.phase==='waiting'){status=operation.kind==='cargo'?tr('Terminal gotowy do załadunku'):tr('Pasażerowie czekają');enabled=true;}
        else if(operation.phase==='working'){status=operation.kind==='cargo'?cargoText('Układanie kontenerów','Packing containers'):tr('Wsiadanie: ')+Math.max(0,Math.ceil(operation.deadline-elapsed))+' s';}
        else if(operation.phase==='ready'){label=tr('Wypuść skład');status=tr('Gotowe — odjazd!');enabled=true;}
    }
    if(operation.phase==='done'){label='✓';status=operation.penalty?tr('Zakończono bez premii'):tr('Zadanie wykonane');}
    const name=operationName()+' · '+f.letter;
    if($('#operationName').textContent!==name)$('#operationName').textContent=name;
    if($('#operationState').textContent!==status)$('#operationState').textContent=status;
    if(button.textContent!==label)button.textContent=label;
    button.disabled=!(enabled&&mode==='run'&&!paused&&!homeVisible());
    panel.dataset.state=operation.phase==='done'?'done':operationUrgent()?'urgent':'waiting';
    panel.setAttribute('aria-label',tr('Zadanie kolejowe'));
}
function crossingGatesClosed(){return operation?.kind==='crossing'&&['closed','passing','clear'].includes(operation.phase);}
function operationTerrain(g,x,y){
    g.save();g.translate(x+24,y+24);if(operation.track===4)g.rotate(PI/2);g.translate(-24,-24);
    if(operation.kind==='crossing'){
        // Continuous road already sits beneath this railway. Only add the
        // level-crossing deck, so there is no isolated road fragment.
        box(g,'#aa8d68',11,11,26,26);box(g,'#bea580',13,13,22,22);
        for(const x of [13,20,27,34])box(g,'#886e53',x,13,1,22);
    }else{
        box(g,'#775f4c',1,1,46,12);box(g,'#c7b5a0',2,2,44,10);box(g,'#fff0aa',2,11,44,2);
    }
    g.restore();
}
function drawOperation(g,x,y){
    g.save();g.translate(x,y);const done=operation.phase==='done';
    g.strokeStyle=done?'#65f4c7':'#6ce1ff';g.lineWidth=2;g.strokeRect(2,2,44,44);
    g.translate(24,24);if(operation.track===4)g.rotate(PI/2);g.translate(-24,-24);
    if(operation.kind==='crossing'){
        const closed=crossingGatesClosed();
        // Both approaches have a barrier and a signal; the road is drawn
        // perpendicular to the intended straight, beneath the rails.
        for(const [a,b,dir] of [[13,11,1],[35,37,-1]]){
            box(g,ink,a-3,b-3,6,6);box(g,'#bdc9cb',a-2,b-2,4,4);
            g.save();g.translate(a,b);g.rotate(closed?0:-PI/2);const arm=closed?22:9;line(g,ink,0,0,dir*arm,0,4);line(g,cream,0,0,dir*arm,0,2);
            for(let j=3;j<arm;j+=6)box(g,'#ed4b3b',dir*j-(dir<0?2:0),-1,2,2);g.restore();
            oval(g,ink,a+dir*2,b-dir*5,3);oval(g,closed?'#ff4334':'#78f58b',a+dir*2,b-dir*5,2);
        }

    }else if(operation.kind==='cargo'){
        for(const [a,c] of [[5,'#c36f40'],[17,'#e2af45'],[29,'#548dbb']]){bevel(g,a,3,11,8,c,'#eee0a1','#61412d',ink,1);line(g,'#5e3a34',a+4,4,a+4,9,1);}
        if(['working','ready','done'].includes(operation.phase)){line(g,ink,40,1,40,13,3);line(g,'#f3c55f',40,1,40,10,2);line(g,'#f3c55f',32,2,40,2,2);}
    }else{
        for(let a=6;a<43;a+=10){box(g,ink,a,5,4,6);box(g,'#285d7d',a,7,4,4);box(g,'#f3c6a1',a+1,3,2,3);}
        box(g,'#27718b',34,1,12,10);box(g,cream,36,3,8,6);box(g,'#1c5271',37,4,2,4);box(g,'#1c5271',41,4,2,4);
        const window=$('#operationBar').dataset.doorWindow;
        oval(g,ink,42,16,5);oval(g,window==='now'||window==='complete'?'#65f4c7':window==='late'?'#ff7851':window==='boarding'?'#6ce1ff':'#ffce48',42,16,3);
    }
    g.restore();
}
function progress(dt){
    if(masteryRun?.eligible){masteryRun.travelled=true;if(playbackRate!==4)masteryRun.fast=false;}
    elapsed+=dt;
    operationClock();
    for(const f of fleet){
        if(f.arrived||elapsed<f.release)continue;
        if(!f.launched){
            if(portDispatchMode())continue;
            f.launched=true;
            tone(620,.29,.04,'triangle',0,710);
        }
        if(f.touristStopped||operationHolds(f)||hasWorkshop('brake')&&elapsed<f.brakeUntil)continue;
        if(f.shieldStopped){
            // The previous blocks are still held by the stopped train. It
            // resumes only when the exact upcoming tile is safe to enter.
            if(!trackConnects(f.next.i,f.next.from)||occupied.has(f.next.i))continue;
            f.shieldStopped=false;
        }
        f.pos+=dt*speed*(.58+Math.min(elapsed-f.release,.84)*.5);
        if(operation?.train===f.id&&operation.phase==='stopping'&&f.pos>=operation.stopAt){f.pos=operation.stopAt;operation.phase='waiting';if(operation.kind==='station')passengerArrival();syncOperation();continue;}
        for(const [i,block] of occupied){
            if(block.train!==f.id||f.pos<block.clearAt)continue;
            occupied.delete(i);
            nameCell(i);
            if(l.sw?.[i]){
                const next=plan().get(i);
                if(next&&tiles[i]!==next.need){
                    tone(865,.15,.046,'sine',0,1010);
                    showMessage(tr('Przełącz rozjazd dla pociągu ')+letters[next.owner]+'!',2100);
                }
            }
        }
        workshopAutoWarning(f);
        while(f.pos>=f.edge&&!f.exiting){
            const {i,from}=f.next;
            if(l.signals&&!f.signalPassed&&i===l.signals[f.id].tile&&!f.signalGreen){
                f.signalWaiting=true;f.pos=f.edge-.001;break;
            }
            if(i===-2){
                incident(f,fleet.some(other=>other.route.end===f.next.wrong&&other.exiting)?'collision':'station');return;
            }
            if(operation?.kind==='crossing'&&operation.train===f.id&&i===operation.tile&&['open','blocked'].includes(operation.phase)){operation.phase='blocked';operation.penalty=true;f.pos=f.edge-.001;syncOperation();break;}
            if(i===l.gate?.bridge&&!bridgeOpen){
                incident(f,'bridge');return;
            }
            if(!occupied.has(i))workshopAutoAlign(f,i,from);
            if(workshopAutoBrake(f,i,from))break;
            const t=tiles[i],a=t%4,b=(a+(t>=4?2:1))%4;
            if(occupied.has(i)){
                incident(f,'collision');return;
            }
            if(t<0||t===undefined||(from!==a&&from!==b)){
                if(protectWithShield(f,i,from))break;
                incident(f,'gap');return;
            }
            const out=a===from?b:a;
            const length=t>=4?1:PI/4;
            if(l.signals&&!f.signalPassed&&i===l.signals[f.id].tile){f.signalPassed=true;f.signalWaiting=false;f.signalGreen=false;}
            f.log.push({i,from,out,start:f.edge,t,length});
            if(workshopActive())runWorkshop.tileEntries.set(i,(runWorkshop.tileEntries.get(i)||0)+1);
            f.edge+=length;
            if(f.route.alternative&&i===l.detour.left&&!f.chosen&&f.detourEntry===null){
                if(f.route.loopAlternative){
                    const via=f.route.alternative;
                    f.detourEntry=t===5;
                    if(!f.detourEntry){f.chosen=via;f.total=routeLength(via);}
                }else{f.chosen=routeFor(f);f.total=routeLength(f.chosen);}
            }
            if(f.route.loopAlternative&&i===l.optionalLoop.right&&!f.chosen&&f.detourEntry===true){
                f.chosen=t===l.optionalLoop.exit?f.route.loopAlternative:f.route;
                f.total=routeLength(f.chosen);
            }
            const route=routeFor(f);
            const correct=route.path[f.cursor]===i&&Number(route.turns[f.cursor])===t;
            if(route.path[f.cursor]===i)f.cursor++;
            visit(f,i,correct);
            if(operation?.tile===i&&operation.train===f.id){
                if(operation.kind==='crossing'&&operation.phase==='closed')operation.phase='passing';
                else if(operation.kind!=='crossing'&&operation.phase==='approach'){operation.phase='stopping';operation.stopAt=f.edge-length*.5;}
            }
            occupied.set(i,{train:f.id,clearAt:f.edge+.99});
            nameCell(i);
            tone(113,.09,.028,'triangle',0,75);
            tone(93,.078,.024,'triangle',.1,60);
            const x=i%l.w+dx[out],y=floor(i/l.w)+dy[out];
            if(x===l.w&&y===f.route.end){
                if(operation?.train===f.id&&['open','approach'].includes(operation.phase)){incident(f,'operation-missed');return;}
                if(mountainMission()&&f.id===l.detour.train&&!mountainDetourDone()){
                    incident(f,'mountain-detour');return;
                }
                f.exiting=true;
            }else if(x===l.w&&fleet.some(other=>other.route.end===y)){
                f.next={i:-2,from:3,wrong:y};
            }else{
                f.next={i:x<0||y<0||x>=l.w||y>=l.h?-1:y*l.w+x,from:flip(out)};
            }
            if(!f.exiting&&f.chosen===f.route.loopAlternative&&f.chosen&&i===l.optionalLoop.right&&f.next.i!==i+1){
                // Additional laps are permitted, but unique fields still score only once.
                f.cursor=f.chosen.path.indexOf(i)+1;
            }
            if(!f.exiting&&l.gate?.loop&&f.id===l.gate.from&&i===l.gate.right&&f.next.i!==i+1){
                // If the player keeps circling, guide them to the exit on the next lap.
                f.cursor=route.path.indexOf(i)+1;
            }
            if(f.exiting&&fleet.every(t=>t.exiting)){
                finished=true;$('#hint').disabled=true;
            }
        }
        if(f.exiting&&f.pos>=f.edge+1.27){
            f.arrived=true;
            f.pos=f.edge+1.27;
            if(f.cargo){updateMission();showMessage(tr('Dostarczono ładunek pociągu ')+f.letter,1800);}
            tone(770+f.id*80,.22,.034);
            if(fleet.every(t=>t.arrived)&&(!operation||operation.phase==='done')){endGame(true);return}
        }
    }
    operationClock();syncOperation();
    if((operation||l.signals)&&mode==='run'&&!paused&&$('#fastForward').disabled!==operationUrgent())syncPlayback();
    updateQueue();timer();
}
function updateQueue(){
    syncPortDispatch();syncWorkshopControls();syncTouristControls();syncSignals();
    if(fleet.length<2)return;
    for(const f of fleet){
        const e=$('#car'+f.id);
        const braking=f.signalWaiting||f.touristStopped||f.shieldStopped||operationHolds(f)||hasWorkshop('brake')&&elapsed<f.brakeUntil;
        const status=f.arrived?'done':!f.launched?'waiting':braking?'braking':'active';
        const station=currentRouteInfo()?.destinations[f.id]?.name;
        const manual=portDispatchMode()&&!f.launched,dispatch=manual?portDispatchStatus(f):null;
        const label=f.arrived?'✓':braking?'Ⅱ':manual?(dispatch.ready?'▶':dispatch.state==='spacing'?dispatch.wait+'s':'·'):!f.launched?Math.ceil(f.release-elapsed)+'s':'';
        if(e.dataset.state===status+label)continue;
        e.className='car '+status;
        e.dataset.state=status+label;
        e.innerHTML=f.letter+(f.cargo||f.missionCargo?' ▣':'')+(label?'<small>'+label+'</small>':'');
        e.setAttribute('aria-label',tr('Pociąg ')+f.letter+(station?' · '+station:'')+(f.cargo||f.missionCargo?tr(' z ładunkiem'):'')+(f.arrived?tr(' na stacji'):braking?tr(' zatrzymany'):f.launched?tr(' w trasie'):manual?(dispatch.ready?tr(' gotowy do ręcznego odjazdu'):tr(' czeka na ręczny odjazd')):tr(' odjazd po ')+label));
    }
}
function advance(dt){
    if(paused)return;
    stageT+=dt;
    if(mode!=='run'&&streetTraffic)advanceStreetTraffic(streetTraffic,dt,crossingGatesClosed());
    if(mode==='count'&&!touristMode()){
        let prev=Math.ceil(remaining);
        remaining=Math.max(0,remaining-dt);
        if(remaining<=5&&prev>Math.ceil(remaining))tone(688,.09,.028,'sine');
        if(!remaining)depart();
        timer();
    }else if(mode==='run'){
        // Keep block release and station arrival deterministic after a slow frame.
        while(dt>0&&mode==='run'){
            const slice=Math.min(.025,dt);
            progress(slice);
            if(streetTraffic)advanceStreetTraffic(streetTraffic,slice,crossingGatesClosed());
            dt-=slice;
        }
    }else if((mode==='won'||mode==='lost')&&stageT-effect>.96)result();
}
function locate(f,d){
    const edge=f.edge,path=f.log;
    if(d<0)return {x:d*S,y:((f.route.start??l.start)+.5)*S,angle:0};
    if(f.exiting&&d>=edge)return {x:(l.w+d-edge)*S,y:(f.route.end+.5)*S,angle:0};
    let seg=path.find(s=>s.start+s.length>=d);
    if(!seg){
        if(!path.length)return {x:0,y:((f.route.start??l.start)+.5)*S,angle:0};
        seg=path[path.length-1];d=seg.start+seg.length;
    }
    let {i,from,out,start,t}=seg,x=(i%l.w+.5)*S,y=(floor(i/l.w)+.5)*S;
    let z=d-start,angle=(flip(from)-1)*PI/2;
    if(t>=4)return {x:x+dx[from]*(.5-z)*S,y:y+dy[from]*(.5-z)*S,angle};
    let sign=(out-flip(from)+4)%4===1?1:-1;
    const a=angle+sign*z*2;
    return {x:x+half*(dx[from]+dx[out]+sign*sin(a)),y:y+half*(dy[from]+dy[out]-sign*cos(a)),angle:a};
}

function endGame(win){
    mode=win?'won':'lost';effect=stageT;
    if(onboarding){
        if(win){onboarding.step=6;rememberTutorial();}
        else onboarding.failed=true;
        paused=true;syncTutorialStep(true);paint();return;
    }
    if(developerRun){
        updateMission();updateQueue();defaultTip();action();timer();$('#hint').disabled=true;return;
    }
    if(win){
        [392,494,587,784].forEach((f,i)=>tone(f,.38,.07,'triangle',i*.107));
        if(onlineActive()){
            window.SwitchyardOnline?.finish();
        }else if(touristMode()&&!practice){
            const score=basePoints();
            newRecord=awardTourist(touristProgress,campaignId||'classic',stageIndex(),rating(),score.total)?.newRecord||false;
            saveTouristProgress(touristProgress);
        }else if(campaignId){
            const beforeGold=workshopEarned(campaignProgress);
            const masteryBefore=masteryRun?.eligible?readMastery(campaignProgress):null;
            const masteryPointsBefore=masteryBefore?masteryPoints(campaignProgress,masteryBefore):0;
            const masteryMedalsBefore=masteryBefore?masteryMedals(campaignProgress,masteryBefore):[];
            // Initialize seen state before granting new rewards, including on the first run.
            collectionUnread();
            const beforeRewards=new Set(earnedRewardKeys());
            const beforeRegions=new Set(campaignList.filter(c=>playAvailable(c.id)).map(c=>c.id));
            const score=points();
            // The score uses actual countdown seconds; conversion to currency
            // uses the same fraction of the normal planning budget on every
            // difficulty and ignores point multipliers from owned upgrades.
            const economyScore=score.fields*fieldPoints+score.station+score.bridge+score.efficiency+
                (originalPlanningLimit>0?4*Math.floor(score.seconds*timetable(level,'normal').limit/originalPlanningLimit):0);
            const result=awardCampaign(campaignProgress,campaignId,campaignStage,rating(),score.total,economyScore);
            runWorkshop.routeGain=result?.routeGain||0;runWorkshop.starGain=result?.starGain||0;
            runWorkshop.goldGain=workshopEarned(campaignProgress)-beforeGold;
            newRecord=result?.newRecord||false;
            const saved=saveCampaignProgress(campaignProgress);
            if(saved&&result&&masteryBefore&&masteryRun?.eligible)recordMasteryVictory(masteryBefore,masteryPointsBefore,masteryMedalsBefore);
            // Rewards are already owned; revealing a card never grants or consumes anything.
            newRewards=earnedRewardKeys().filter(key=>!beforeRewards.has(key));
            newRegions=campaignList.filter(c=>playAvailable(c.id)&&!beforeRegions.has(c.id)).map(c=>c.id);
            updateCollectionNotice();
        }else if(!practice){
            stamps[level]=Math.max(stamps[level]||0,rating());
            newRecord=points().total>(records[level]||0);
            if(newRecord)records[level]=points().total;
            campaignProgress.last={id:'classic',stage:Math.min(stamps.length,levels.length-1)};
            saveCampaignProgress(campaignProgress);
            save();
        }
    }else{
        if(onlineActive())window.SwitchyardOnline?.finish(false);
        tone(155,.48,.06,'sawtooth',0,49);
        tone(80,.4,.1,'triangle',.12,35);
    }
    updateMission();updateQueue();defaultTip();action();timer();
    $('#hint').disabled=true;
    if(onlineActive())window.dispatchEvent(new CustomEvent('switchyard:result',{detail:{...challengeConfig,won:win,points:points().total,stars:win?rating():0,moves,hints:3-hints,elapsed}}));
}
function badge(g,x,y,id,done=false){
    g.save();
    g.translate(round(x),round(y));
    if(portrait)g.rotate(-PI/2);
    const p=fleetColors[id];
    bevel(g,-10,-11,21,21,done?'#10764a':p[1],done?'#8eee95':p[2],done?'#19573d':p[0],ink,2);
    if(done){
        line(g,cream,-5,-1,-2,2,2);
        line(g,cream,-2,2,4,-4,2);
    }else{
        const rows=glyphs[letters[id]].split('/');
        rows.forEach((v,j)=>[...v].forEach((a,i)=>{if(a==='1')box(g,'#fffce1',i*2-5,j*2-7,2,2)}));
    }
    g.restore();
}
function drawPoint(g,x,y,i,t,attention){
    const choices=l.sw[i];
    const others=choices.filter(v=>v!==t),other=others[0];
    const locked=occupied.has(i);
    const blink=attention&&!locked&&(!quiet&&sin(stageT*10)>0);
    const keyRoute=i===l.gate?.left||i===l.gate?.right;
    const col=locked?'#a8a6a4':blink?'#fbf8be':keyRoute?'#10d2d3':'#ffb318';
    box(g,keyRoute?'#073954':'#834020',x,y,S,S);
    box(g,col,x+1,y+1,S-2,S-2);
    box(g,locked?'#d1b582':keyRoute?'#94f4e4':'#ffe099',x+3,y+3,S-6,S-6);
    if(operation?.road?.underpasses.includes(i))streetTunnelPortal(g,x,y,operation.road,i,l.w);
    g.globalAlpha=.32;
    for(const option of others)g.drawImage(track(option),x,y);
    g.globalAlpha=1;
    g.drawImage(track(t,true),x,y);
    const exits=v=>[v%4,(v%4+(v>=4?2:1))%4];
    const sides=exits(t),arms=exits(other);
    let common=sides.find(d=>arms.includes(d));
    const arm=sides.find(d=>d!==common);
    for(let d of sides){
        const u=x+24+dx[d]*17,v=y+24+dy[d]*17;
        box(g,'#122c38',u-3,v-3,6,6);
        box(g,'#1cf9d5',u-2,v-2,4,4);
    }
    const empty=[0,1,2,3].find(d=>!sides.includes(d)&&!arms.includes(d));
    const a=x+24+14*dx[empty]+12*dx[common],b=y+24+14*dy[empty]+12*dy[common];
    oval(g,ink,a,b,6);
    oval(g,locked?'#898992':'#e57816',a,b,4);
    if(locked){
        box(g,cream,a-3,b-1,7,2);
    }else{
        line(g,ink,a-1,b-1,a-1+dx[arm]*6,b-1+dy[arm]*6,3);
        oval(g,ink,a+dx[arm]*6,b+dy[arm]*6,4);
        oval(g,'#ffb81b',a+dx[arm]*6,b+dy[arm]*6,3);
        box(g,'#fff8cb',a+dx[arm]*6-1,b+dy[arm]*6-2,2);
    }
    if(choices.length===3){
        box(g,ink,x+35,y+2,11,11);box(g,locked?'#a8a6a4':'#ffb318',x+36,y+3,9,9);
        for(const [j,row] of glyphs['3'].split('/').entries())for(const [k,v] of [...row].entries())if(v==='1')box(g,ink,x+37+k,y+4+j,1,1);
    }
    if(attention&&!locked){
        g.strokeStyle=blink?'#fff':'#ff5426';g.lineWidth=3;
        g.strokeRect(x+2,y+2,44,44);
    }
}
const depots=[0,1,2].map(n=>station(n));
const engineSkinCache=new Map();
function engineArt(id,frame){
    const skin=runWorkshop.skin;
    const key=skin+':'+id+':'+frame;
    if(!engineSkinCache.has(key))engineSkinCache.set(key,trainSprite(frame*PI/9,id,skin));
    return engineSkinCache.get(key);
}
// Pixel markers sit on the platform side of the rails. Keep the signs
// upright when the board is turned for a portrait screen.
function landmark(g,x,y,key,done){
    // The destination is gate.to, not the train collecting it (gate.from).
    // Keep that station's palette and letter visible even after pickup.
    const palette=key?fleetColors[l.gate.to]:null;
    const trim=key?palette[2]:done?'#5cefab':'#ffce38';
    const wall=key?palette[1]:done?'#137358':'#c2511e';
    g.save();
    g.translate(x+24,y+24);
    g.strokeStyle=ink;g.lineWidth=4;g.strokeRect(-22,-22,44,44);
    g.strokeStyle=trim;g.lineWidth=2;g.strokeRect(-22,-22,44,44);
    // Station platform, windows and canopy.
    box(g,ink,-16,-23,32,12);
    box(g,wall,-14,-21,28,8);
    for(const a of [-12,8])box(g,cream,a,-20,4,5);
    box(g,ink,-19,-23,38,5);
    box(g,trim,-17,-23,34,3);
    box(g,ink,-18,14,36,6);
    box(g,trim,-16,15,32,3);
    // The wider key + letter badge stays within its own 48px tile.
    g.translate(0,key?-5:-12);
    if(portrait)g.rotate(-PI/2);
    if(key){
        bevel(g,-18,-12,36,24,wall,trim,palette[0],ink,2);
        if(done){
            line(g,cream,-14,-1,-10,4,3);line(g,cream,-10,4,-3,-5,3);
        }else{
            oval(g,trim,-10,-3,5);box(g,wall,-12,-5,4,4);
            line(g,trim,-7,0,-1,6,3);box(g,trim,-1,1,3,5);
        }
        const rows=glyphs[letters[l.gate.to]].split('/');
        rows.forEach((v,j)=>[...v].forEach((a,i)=>{if(a==='1')box(g,cream,5+i*2,-7+j*2,2,2)}));
    }else if(done){
        bevel(g,-12,-12,24,24,wall,trim,ink,ink,2);
        line(g,cream,-7,-1,-2,4,3);
        line(g,cream,-2,4,5,-5,3);
    }else{
        bevel(g,-12,-12,24,24,wall,trim,ink,ink,2);
        poly(g,'#ffec64',0,-9,3,-3,10,-3,5,2,6,9,0,5,-6,9,-5,2,-10,-3,-3,-3);
        box(g,cream,-2,-3,4,4);
    }
    g.restore();
}
function drawBridge(g,x,y){
    g.save();g.translate(x,y);
    box(g,'#115685',0,0,S,S);
    box(g,'#269bd3',3,0,42,S);
    for(let i=0;i<6;i++){
        const a=6+(i*17+floor(quiet?0:stageT*5))%27;
        box(g,'#8de6ed',a,i*8+2,9,2);
        box(g,'#8de6ed',a+8,i*8,3,2);
    }
    if(bridgeOpen){
        trestle(g,0,24,48);
        for(const y of [6,39]){
            box(g,ink,0,y,48,5);
            box(g,'#78efb6',1,y,46,3);
        }
    }else{
        for(const a of [0,37]){
            box(g,ink,a,8,11,32);
            box(g,'#975032',a+1,10,9,28);
            for(const b of [14,31])box(g,cream,a,b,11,3);
        }
        g.translate(24,24);
        if(portrait)g.rotate(-PI/2);
        bevel(g,-14,-14,28,28,'#db3a27','#ff886b','#90212b',ink,2);
        box(g,cream,-6,-8,12,10);
        box(g,'#b6282e',-3,-5,6,6);
        box(g,cream,-8,-1,16,10);
        box(g,ink,-1,1,3,5);
    }
    g.restore();
}
function paintStationNames(g,w,ay){
    const info=currentRouteInfo();if(!info)return;
    function plate(x,y,text,color){
        g.save();g.translate(round(x),round(y));if(portrait)g.rotate(-PI/2);
        g.font='bold 11px sans-serif';g.textAlign='center';g.textBaseline='middle';
        const max=portrait?92:80;let name=text;
        while(name.length>2&&g.measureText(name).width>max-8)name=name.slice(0,name.endsWith('…')?-2:-1)+'…';
        const width=Math.ceil(g.measureText(name).width)+8;
        box(g,ink,-width/2,-7,width,14);box(g,color,-width/2+1,-6,width-2,12);
        g.fillStyle='#fff4d8';g.fillText(name,0,.5);g.restore();
    }
    const short=station=>station.name.replace(/^(Warszawa|Kraków|Wrocław|Poznań|Szczecin|Gdynia|London|Chicago|Denver|Seattle|Portland|Liverpool) /,'').replace(/ International$| Station$| \(Wirral Line\)$/,'');
    // In portrait, place the departure plate beside the starting engine, not
    // behind it; the terminal plates sit above the controller-safe margin.
    if(l.signals){
        for(const f of fleet){const sy=(f.route.start+.5)*S;
            plate(portrait?-48:-41,portrait?sy:sy-29,f.letter+' · '+short(info.origins[f.id]),fleetColors[f.id][1]);}
    }else plate(portrait?-50:-42,portrait?ay+(ay>l.h*S/2?-58:58):ay-30,short(info.origin),'#2d4258');
    for(const f of fleet){const station=info.destinations[f.id];if(!station)continue;
        const by=(f.route.end+.5)*S,group=fleet.filter(t=>t.route.end===f.route.end);
        if(l.signals&&group[0]!==f)continue;
        plate(portrait?w+55:w+44,portrait?by:by+13,(fleet.length>1?group.map(t=>t.letter).join('/')+' · ':'')+short(station),group.length>1?'#2d4258':fleetColors[f.id][1]);
    }
}
function paint(){
    const g=ctx(game),w=l.w*S,h=l.h*S;
    const ay=(l.start+.5)*S;
    g.clearRect(0,0,game.width,game.height);
    g.save();
    if(portrait){g.translate(h+83,87);g.rotate(PI/2)}
    else g.translate(87,83);
    g.drawImage(terrain,-10,-10);
    if(streetArt){g.drawImage(streetArt,-streetMargin,-streetMargin);streetCars(g,l,operation.road,streetTraffic,true);}
    const expected=plan();
    for(let i=0;i<tiles.length;i++){
        const t=tiles[i];if(t<0)continue;
        const x=i%l.w*S,y=floor(i/l.w)*S;
        if(i===operation?.tile)operationTerrain(g,x,y);
        const underpass=operation?.road?.underpasses.includes(i);
        if(underpass&&!l.sw?.[i])streetTunnelPortal(g,x,y,operation.road,i,l.w);
        let motion=rotated.get(i),time=motion?stageT-motion.time:10;
        if(l.sw?.[i]){
            const alert=mode==='run'&&fleet.some(f=>f.passed.has(i))&&expected.has(i)&&expected.get(i).need!==t;
            drawPoint(g,x,y,i,t,alert);
        }else if(motion&&time<.12&&!quiet){
            g.save();g.translate(x+half,y+half);
            g.rotate(-motion.sign*(1-time/.12)**2*PI/2);
            if(underpass)g.drawImage(streetRailDeck(t),-half,-half);
            g.drawImage(track(t),-half,-half);g.restore();
        }else{
            if(underpass)g.drawImage(streetRailDeck(t),x,y);
            g.drawImage(track(t,occupied.has(i)),x,y);
        }
        if(mountainMission()&&i===l.detour.marker)landmark(g,x,y,false,mountainDetourDone());
        else if(i===l.bonus)landmark(g,x,y,false,stationVisited);
        if(i===l.gate?.key)landmark(g,x,y,true,bridgeOpen);
        if(i===l.gate?.bridge)drawBridge(g,x,y);
        if(i===operation?.tile)drawOperation(g,x,y);
        const railSignal=l.signals?.find(s=>s.tile===i);
        if(railSignal){
            const f=fleet[railSignal.train];signal(g,x+37,y+25,f.signalGreen&&!f.signalPassed);
            badge(g,x+10,y+9,f.id,f.signalPassed);
        }
        if(fleet.some(f=>f.shieldStopped&&f.next.i===i)||hasWorkshop('warning')&&runWorkshop.warning?.cells.includes(i)&&stageT<runWorkshop.warning.until){
            g.strokeStyle='#ff594e';g.lineWidth=4;g.strokeRect(x+3,y+3,S-6,S-6);
        }
        if(time>=1.25&&motion)rotated.delete(i);
        if(time<(motion?.help?1.25:.25)){
            g.strokeStyle=motion.help?'#42be9c':'#fff6b8';g.lineWidth=2;
            g.strokeRect(x+1,y+1,S-2,S-2);
        }
    }
    if(streetTraffic)streetCars(g,l,operation.road,streetTraffic,false);
    if(l.signals){for(const f of fleet){const sy=(f.route.start+.5)*S;trestle(g,-73,sy,73);badge(g,-57,sy+19,f.id,false);if(!f.launched)drawTrain(g,f);}}
    else trestle(g,-73,ay,73);
    const route=currentRouteInfo();
    for(const f of fleet){
        const by=(f.route.end+.5)*S,group=fleet.filter(t=>t.route.end===f.route.end);
        if(l.signals&&group[0]!==f)continue;
        trestle(g,w,by,72);
        g.save();
        const stationId=route?.destinations?.[f.id]?.id;
        const depot=stationId&&Object.hasOwn(stationArchitecture,stationId)?stationSprite(stationId,f.id):depots[f.id];
        if(portrait){
            g.translate(w+50,by);
            g.rotate(-PI/2);g.drawImage(depot,-35,-49,66,63);
        }else g.drawImage(depot,w+5,by-65);
        g.restore();
        if(fleet.length>1||onboarding){
            for(const [j,t] of group.entries()){
                if(portrait)badge(g,w+40,by-21+j*19,t.id,t.arrived);
                else badge(g,w+(l.signals?20+j*20:40),by-48,t.id,t.arrived);
            }
        }
    }
    if(!l.signals)signal(g,-14,ay-12,mode==='run'||mode==='won'||solved());
    for(const f of fleet)if(f.launched)drawTrain(g,f);
    paintStationNames(g,w,ay);
    g.restore();
}
function drawTrain(g,f){
    const lost=mode==='lost'&&culprit===f.id,win=mode==='won';
    const elapsedFx=stageT-effect;
    const position=f.pos;
    const train=locate(f,position-.447),s=quiet?0:stageT;
    g.save();
    g.translate(round(train.x),round(train.y));
    g.rotate(train.angle+(lost?-.27*Math.min(1,elapsedFx*5):0));
    if(lost&&!quiet)g.translate(0,-sin(Math.min(1,elapsedFx*3)*PI)*6);
    oval(g,'#301d3266',0,6,24,7);
    const moving=mode==='run'&&!quiet&&!f.arrived&&!f.touristStopped&&!f.shieldStopped&&!operationHolds(f)&&!(hasWorkshop('brake')&&elapsed<f.brakeUntil);
    const frame=moving?(round(position*16)+18)%18:0;
    const spriteY=-23+(moving?sin(s*23)>.65?1:0:0);
    g.drawImage(engineArt(f.id,frame),-25,spriteY,51,34);
    if(f.missionCargo){bevel(g,-19,-25,19,10,'#bb6132','#f5b25c','#82442a',ink,1);line(g,'#81422c',-13,-23,-13,-17,1);line(g,'#81422c',-7,-23,-7,-17,1);}
    if(Object.keys(runWorkshop.owned).length){g.save();g.translate(-25,spriteY);g.scale(51/60,34/40);drawFittedUpgrades(g,runWorkshop.owned);g.restore()}
    g.restore();
    if(!lost&&!f.arrived){
        if(engineHasSteam(runWorkshop.skin))for(let i=0;i<6;i++){
            const t=(s*(moving?1.45:.61)+i/6)%1;
            let v=locate(f,position-.447-(moving?t*speed*.67:0));
            let x=v.x+12*cos(v.angle)+19*sin(v.angle)-t*(moving?5:27)+sin(t*12)*2;
            let y=v.y+12*sin(v.angle)-19*cos(v.angle)-t*33;
            g.globalAlpha=1-t*t;
            oval(g,'#d7e4ea',x,y,2+t*5,2+t*5);
            oval(g,'#fffde8',x+1,y-1,1+t*5,1+t*4);
        }
        g.globalAlpha=1;
        if((fleet.length>1||onboarding)&&!f.exiting)badge(g,train.x-12*cos(train.angle),train.y-12*sin(train.angle),f.id);
    }
    if(lost||win){
        const q=locate(f,position);
        if(!quiet&&!onboarding)for(let k=0;k<28;k++){
            const angle=k*2.39,t=elapsedFx*1.9;
            const u=t*(10+k%8*6);
            const y=sin(angle)*u+21*t*t-26*t;
            box(g,[yellow,'#ffee83',win?'#60f5cf':'#f3502e','#fffdea'][k%4],q.x+cos(angle)*u,q.y+y,2,3);
        }
        if(lost){
            g.translate(round(q.x),round(q.y));if(portrait)g.rotate(-PI/2);
            oval(g,ink,0,0,10);
            oval(g,'#d8392e',0,0,8);
            box(g,cream,-1,-6,3,7);box(g,cream,-1,3,3,3);
        }
    }
}

function dismiss(){
    modal.close();paused=homeVisible();last=performance.now();onlineAccumulator=0;syncPlayback();
}
// The X, Escape, backdrop and Android system back share the same exit.
let modalCloseAction=null;
function requestModalClose(){
    if(!modal.open||!modalCloseAction)return false;
    modalCloseAction();return true;
}
function show(title,html,onClose=dismiss){
    paused=true;syncPlayback();
    modalCloseAction=onClose===false?null:typeof onClose==='function'?onClose:dismiss;
    $('#close').hidden=!modalCloseAction;
    $('#modalName').textContent=title;
    $('#content').innerHTML=html;
    modal.showModal();
    modal.scrollTop=0;
    $('#content').querySelectorAll('canvas[data-icon]').forEach(c=>icon(c));
    const first=$('#content button[aria-pressed="true"]')||$('#content button:not(:disabled)');
    if(first)first.focus({preventScroll:true});
    else if(modalCloseAction)$('#close').focus({preventScroll:true});
}
function choice(id,title,gold=true){
    return '<button class="key '+(gold?'gold':'')+'" id="'+id+'">'+title+'</button>';
}
function chooseDifficulty(back=dismiss){
    if(onlineActive())return;
    const running=mode==='count'||mode==='run'||(touristMode()&&mode==='ready'&&moves>0);
    const options=Object.entries(offlineDifficulties).map(([id,settings])=>{
        const {limit}=playTimetable(level,id);
        const rate=settings.speed.toLocaleString(tr('pl-PL'),{minimumFractionDigits:2,maximumFractionDigits:2});
        const paceText=tr(id==='tourist'?'Bez pośpiechu':id==='easy'?'25% wolniej':id==='hard'?'35% szybciej':'Tempo bazowe');
        const selected=id===difficulty;
        return '<button class="key pace '+(selected?'gold':'')+'" data-pace="'+id+'" aria-pressed="'+selected+'">'+
            '<span>'+tr(settings.name)+'</span><span>'+(id==='tourist'?tr('Ręczny'):limit+' s')+'</span><strong>×'+rate+'<small>'+paceText+'</small></strong></button>';
    }).join('');
    show(tr('Poziom trudności'),tr('<p>Odjazd i prędkość na poziomie ')+(level+1)+'</p>'+
        '<div class="pace-note">'+tr('Mnożnik × oznacza prędkość pociągów względem poziomu Normalnego. ×1,00 to prędkość bazowa (100%).')+'</div>'+
        '<div class="pace-head" aria-hidden="true"><span>'+tr('Trudność')+'</span><span>'+tr('Do odjazdu')+'</span><span>'+tr('Prędkość')+'</span></div>'+options+
        '<p>'+tr('Turysta: pociągi ruszają tylko na Twoje polecenie. Dowolnie zatrzymuj i wznawiaj każdy skład. Bez premii za czas i ulepszeń warsztatu; zadania i bezpieczeństwo torów pozostają ważne.')+'</p>'+
        '<p>'+tr('Tryb Turysta zapisuje tylko lokalne postępy zwiedzania. Nie przyznaje żetonów, lokomotyw ani odznak.')+'</p>'+
        '<p>'+(running?tr('Zmiana trudności rozpocznie tę samą planszę od początku.'):tr('Poza trybem Turysta zegar ruszy po pierwszym obrocie toru.'))+'</p>'+
        choice('back',tr('Wróć do gry'),false),back);
    function applyMode(id){
        const fromHome=homeVisible(),wasTourist=touristMode(),oldPractice=practice;
        difficulty=id;save();
        if(wasTourist!==touristMode()&&!oldPractice)prepareModeRoute();else retry();
        if(fromHome){showHome();back()}
    }
    for(const button of modal.querySelectorAll('[data-pace]')){
        button.onclick=()=>{
            const id=button.dataset.pace;
            if(difficulty===id){back();return}
            if(running&&(difficulty==='tourist'||id==='tourist')){
                const again=()=>chooseDifficulty(back);
                show(tr('Zmienić tryb gry?'),'<p>'+tr('Zmiana trybu rozpocznie trasę od nowa i przełączy osobne postępy. Dotychczasowe zapisane wyniki pozostaną.')+'</p>'+choice('switch-mode',tr('Zmień tryb'))+choice('cancel-mode',tr('Wróć'),false),again);
                $('#switch-mode').onclick=()=>applyMode(id);$('#cancel-mode').onclick=again;
            }else applyMode(id);
        };
    }
    $('#back').onclick=back;
}
function newBoard(){
    if(onlineActive()||campaignId)return;
    if(mode==='ready'||mode==='lost'||mode==='won'){
        reset();
        return;
    }
    show(tr('Nowa trasa?'), tr('<p>Wylosujesz nowy układ na tym samym poziomie. Bieżąca próba się zakończy.</p>')+
        choice('roll',tr('Losuj trasę'))+choice('back',tr('Wróć do gry'),false));
    $('#roll').onclick=()=>reset();
    $('#back').onclick=dismiss;
}
function pauseGame(){
    if(paused||mode==='lost'||mode==='won')return;
    pausePanel();
}
function pausePanel(){
    show(tr('Pauza'),tally()+'<p>'+stageName()+' '+(stageIndex()+1)+' / '+stageCount()+' · '+tr(offlineDifficulties[difficulty].name)+'</p>'+choice('continue',tr('Wznów grę'))+choice('again',tr('Od początku'),false)+choice('browse',tr('Wybierz poziom'),false)+choice('pause-home',tr('Menu główne'),false));
    $('#continue').onclick=dismiss;$('#again').onclick=retry;$('#browse').onclick=()=>picker(pausePanel);$('#pause-home').onclick=showHome;
}
function exitPicker(){if(homeVisible())dismiss();else if(mode==='won'||mode==='lost')result();else dismiss()}
// Exact geographic anchors, with compact pins and separate accessible region cards.
function campaignRegionDetail(id){return gameCountry==='pl'?polishRegionDetails[id]:gameCountry==='gb'?britishRegionDetails[id]:null}
function campaignMapNode(c){
    const routes=playRoutes(c.id),place=internationalCountryMaps[gameCountry].places[campaignList.indexOf(c)];
    const available=playAvailable(c.id),complete=routes.length===c.tiers.length;
    const state=complete?'complete':available?'available':'locked';
    const prerequisite=campaignList.slice(0,campaignList.indexOf(c)).find(previous=>playRoutes(previous.id).length!==previous.tiers.length);
    const region=campaignRegionDetail(c.id)?.region||c.name;
    const aria=tr(place.city)+' · '+tr(region)+' · '+routes.length+'/'+c.tiers.length+' '+tr('tras')+
        (!available&&prerequisite?'. '+tr('Najpierw ukończ: ')+tr(prerequisite.name):available&&!playPrerequisites(c.id)?'. '+tr('Dostępne ukończone trasy'):'. '+tr(complete?'Ukończona':'Odblokowana'));
    return '<button class="map-node map-'+c.id+' map-'+state+'" data-campaign="'+c.id+'" data-map-state="'+state+'" data-label-position="'+(place.labelPosition||'')+'" style="--map-x:'+(place.pinX??place.x)/3.6+'%;--map-y:'+(place.pinY??place.y)/3.3+'%" aria-label="'+aria+'" '+(available?'':'disabled')+'>'+
        '<span class="map-node-pin" aria-hidden="true">'+(complete?'✓':available||gameCountry==='pl'||gameCountry==='gb'?place.number:'<svg viewBox="0 0 20 20" width="17" height="17"><path d="M5 8V5a5 5 0 0 1 10 0v3M4 8h12v10H4z" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/><circle cx="10" cy="12" r="1.5" fill="currentColor"/></svg>')+'</span>'+
        '<span class="map-node-label"><strong>'+tr(place.city)+'</strong><span>'+tr(region)+' · '+routes.length+'/'+c.tiers.length+'</span></span></button>';
}
function campaignRegionCard(c,i){
    const detail=campaignRegionDetail(c.id),routes=playRoutes(c.id);
    const available=playAvailable(c.id),complete=routes.length===c.tiers.length;
    return '<button class="region-card '+(complete?'region-complete':available?'region-open':'region-locked')+'" data-region="'+c.id+'" '+(available?'':'disabled')+'><span class="region-number" aria-hidden="true">'+(complete?'✓':i+1)+'</span><span class="region-info"><strong>'+tr(detail?.region||c.name)+'</strong><small>'+routeEscape(campaignRailwaySummary(gameCountry,c.id))+'</small></span><span class="region-count">'+routes.length+'/'+c.tiers.length+' '+(available?'':'🔒')+'</span></button>';
}
function campaignMap(){
    const pl=gameCountry==='pl',map=internationalCountryMaps[gameCountry];
    const open=pl||gameCountry==='gb'?campaignList.map(c=>playAvailable(c.id)):[playPrerequisites('mountain'),playPrerequisites('port')];
    const art=renderInternationalMap(gameCountry,campaignList.map(campaignMapNode).join(''),open,tr);
    const legend='<p class="map-note">'+tr(touristMode()?'Turysta: wszystkie regiony są otwarte. Trasy w każdym regionie odblokowują się po kolei.':'Ukończ 8 tras, aby odblokować kolejny region.')+'<br><span class="map-key map-key-open"></span> '+tr('Odblokowana')+' &nbsp; <span class="map-key map-key-locked"></span> '+tr('Zablokowana')+'</p>';
    if(!pl)return art+legend+'<p class="map-note">'+routeDisclaimer()+'</p><div class="region-list">'+campaignList.map(campaignRegionCard).join('')+'</div>';
    // The thin Hel peninsula is accurately present in the full country outline;
    // an enlarged inset shows its geography even on the smallest phones.
    const inset='<div class="hel-inset"><svg viewBox="150 13 29 27" aria-hidden="true"><rect x="150" y="13" width="29" height="27" fill="#26475e"/><path d="'+map.outline+'" fill="#557c61" stroke="#d1c990" stroke-width=".2"/><path d="'+map.tracks[2]+'" fill="none" stroke="#ffcf61" stroke-width=".35"/><circle cx="'+map.hel[0]+'" cy="'+map.hel[1]+'" r=".45" fill="#ffefb9"/></svg><div><strong>'+tr('Półwysep Helski')+'</strong><small>Gdynia → Hel</small></div></div>';
    return art+inset+legend+'<p class="map-note">'+tr('Korytarze kolejowe i krajobrazy są inspirowane rzeczywistymi miejscami. Plansze gry są fikcyjne.')+'<br>'+tr('Natural Earth 1:10m · schemat edukacyjny')+'</p>'+
        '<h3 class="region-heading">'+tr('Odkrywaj Polskę')+'</h3><div class="region-list">'+campaignList.map(campaignRegionCard).join('')+'</div>';
}
const practiceHtml=()=>tr('<div class="practice"><strong>Trening bez zapisu</strong><div><button data-try="4">Objazd</button><button data-try="6">Premia</button><button data-try="7">2 pociągi</button><button data-try="13">Most</button><button data-try="16">Pętla</button><button data-try="19">Finał</button></div></div>');
function bindPractice(){
    $('.practice').onclick=e=>{
        const el=e.target.closest('button');
        if(el)startTraining(Number(el.dataset.try));
    };
}
function picker(back=exitPicker){
    if(developerRun){developerRegions(back);return;}
    const reopen=()=>picker(back);
    const total=playTotals();
    show(tr('Kampanie i trening'),
        '<button class="key country-select" id="mapMode" '+(onlineActive()?'disabled':'')+'>'+tr('Tryb gry')+': '+tr(offlineDifficulties[difficulty].name)+' ▾</button><button class="key country-select" id="mapCountry" '+(onlineActive()?'disabled':'')+'>'+countryById(gameCountry).flag+' '+tr(countryById(gameCountry).name)+' ▾</button><div class="campaign-summary"><span><strong>'+total.completed+'/'+total.total+'</strong>'+tr('Trasy')+'</span>'+
        '<span><strong>★ '+total.stars+'/'+(total.total*3)+'</strong>'+tr('Gwiazdki')+'</span>'+
        '<span><strong>'+total.points+'</strong>'+tr('Punkty')+'</span></div>'+
        (touristMode()?'<p class="tourist-note">'+tr('Tryb Turysta zapisuje tylko lokalne postępy zwiedzania. Nie przyznaje żetonów, lokomotyw ani odznak.')+'</p>':'<p class="currency-balance">'+currencyBalanceLabel()+'</p>')+campaignMap()+
        (window.SwitchyardOnline?.open?'<button class="campaign-card campaign-online" id="online"><span class="campaign-mark" aria-hidden="true">◎</span><span class="campaign-info"><strong>'+tr('Graj online')+'</strong><span>'+tr(window.SwitchyardPlayGamesPilot===true&&location.origin==='https://appassets.androidplatform.net'?'Wyzwanie dnia i gra ze znajomymi':'Wyzwanie dnia, ranking i pojedynki ze znajomymi')+'</span></span><span aria-hidden="true">❯</span></button>':'')+
        choice('profile',tr('Kolekcja lokomotyw'),false)+choice('classic',tr('Klasyczne 20 poziomów'),false)+
        practiceHtml()+choice('back',tr(homeVisible()?'Wróć do menu':'Wróć do gry'),false),
        back);
    $('#mapCountry').onclick=()=>countryPicker(reopen);
    $('#mapMode').onclick=()=>chooseDifficulty(reopen);
    modal.querySelectorAll('[data-campaign]:enabled, [data-region]:enabled').forEach(button=>button.onclick=()=>campaignPicker(button.dataset.campaign||button.dataset.region,reopen));
    if($('#online'))$('#online').onclick=challengePanel;
    $('#classic').onclick=()=>classicPicker(reopen);
    $('#profile').onclick=()=>profilePicker(reopen);
    $('#back').onclick=exitPicker;
    bindPractice();
}
// Local presentation state only: synced progress can unlock a region but never triggers a celebration.
// The v1 list has no mode provenance: leave it untouched, but do not import
// ambiguous views into either mode. Completed routes already suppress intros.
const regionPostcardKey='zwrotnica:postcards-seen:v2';
function postcardLabel(pl,en){return gameLanguage==='pl'?pl:en}
function regionPostcardsSeen(){
    try{const saved=JSON.parse(localStorage.getItem(regionPostcardKey)||'[]');
        return new Set(Array.isArray(saved)?saved.filter(key=>typeof key==='string'):[]);}
    catch{return new Set()}
}
let seenPostcards=regionPostcardsSeen();
const postcardViewKey=id=>gameCountry+':'+(touristMode()?'tourist':'campaign')+':'+id;
function postcardSeen(id){return seenPostcards.has(postcardViewKey(id))}
function markPostcardSeen(id){
    seenPostcards.add(postcardViewKey(id));
    try{localStorage.setItem(regionPostcardKey,JSON.stringify([...seenPostcards]));}catch{}
}
function postcardCanvas(scene){return '<canvas data-postcard-scene="'+scene+'" aria-hidden="true"></canvas>'}
function paintPostcards(){modal.querySelectorAll('canvas[data-postcard-scene]').forEach(canvas=>postcardArt(canvas,canvas.dataset.postcardScene))}
function postcardPreview(id,celebrate=false){
    const data=postcardFor(gameCountry,id),lang=gameLanguage==='pl'?0:1;
    if(!data)return '';
    return '<button class="postcard-preview'+(celebrate?' postcard-new':'')+'" id="'+(celebrate?'discover-new-region':'region-postcard')+'">'+
        postcardCanvas(data.places[0][0])+'<span><small>'+postcardLabel(celebrate?'NOWY REGION ODBLOKOWANY!':'POCZTÓWKA Z PODRÓŻY',celebrate?'NEW REGION UNLOCKED!':'TRAVEL POSTCARD')+'</small><strong>'+postcardText(data.name[lang])+'</strong><span>'+postcardLabel('Poznaj region','Discover the region')+' ›</span></span></button>';
}
function showRegionPostcard(id,{celebrate=false,play=()=>campaignPicker(id),back=()=>campaignPicker(id),refresh=true}={}){
    const data=postcardFor(gameCountry,id);
    if(!data||!playAvailable(id))return;
    const lang=gameLanguage==='pl'?0:1;
    markPostcardSeen(id);
    show(data.name[lang],'<div class="postcard-intro"><span class="postcard-stamp">'+countryById(gameCountry).flag+' '+postcardLabel(celebrate?'ODŁÓŻ BILET, CZAS ODKRYWAĆ!':'PRZYSTANEK W PODRÓŻY',celebrate?'TICKET IN HAND, TIME TO EXPLORE!':'A STOP ALONG THE JOURNEY')+'</span><p>'+postcardText(data.intro[lang])+'</p></div>'+
        '<div class="postcard-figures">'+data.places.map(place=>'<figure>'+postcardCanvas(place[0])+'<figcaption><strong>'+postcardText(place[1+lang])+'</strong><p>'+postcardText(place[3+lang])+'</p></figcaption></figure>').join('')+'</div>'+
        '<p class="postcard-note">'+postcardLabel('Ilustracje pixel art inspirowane rzeczywistymi miejscami.','Pixel-art illustrations inspired by real places.')+'</p>'+
        choice('postcard-play',postcardLabel(celebrate?'Rozpocznij kampanię':'Wybierz trasę',celebrate?'Start campaign':'Choose a route'))+
        choice('postcard-back',postcardLabel('Wróć','Back'),false),back);
    paintPostcards();$('#postcard-play').onclick=play;$('#postcard-back').onclick=back;
    if(refresh){
        const view=modal.querySelector('.postcard-intro'),country=gameCountry;
        maybeRefreshPostcards().then(()=>{
            if(!modal.open||country!==gameCountry||modal.querySelector('.postcard-intro')!==view||postcardFor(country,id)===data)return;
            const scroll=modal.scrollTop,focus=document.activeElement?.id;
            showRegionPostcard(id,{celebrate,play,back,refresh:false});
            if(focus&&['postcard-play','postcard-back','close'].includes(focus))$('#'+focus)?.focus({preventScroll:true});
            modal.scrollTop=scroll;
        });
    }
}
// Named route facts are local presentation only, never achievements or sync.
const routeFactsKey='zwrotnica:real-route-facts:v1';
function seenRouteFacts(){try{const value=JSON.parse(localStorage.getItem(routeFactsKey)||'[]');return new Set(Array.isArray(value)?value.filter(k=>typeof k==='string'):[]);}catch{return new Set()}}
function routeFactSeen(id,stage){return seenRouteFacts().has(gameCountry+':'+id+':'+stage);}
function rememberRouteFact(id,stage){try{const seen=seenRouteFacts();seen.add(gameCountry+':'+id+':'+stage);localStorage.setItem(routeFactsKey,JSON.stringify([...seen].slice(-200)));}catch{}}
const routeLanguage=()=>gameLanguage==='pl'?0:1;
function routeEscape(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);}
const routeDisclaimer=()=>tr('Prawdziwe stacje i połączenia kolejowe. Układ torów, zadania i pociągi na planszy są fikcyjne. To nie jest rozkład jazdy ani gwarancja bezpośredniego połączenia.');
function currentRouteInfo(){
    if(!campaignId||practice||onlineActive())return null;
    const info=campaignRouteInfo(gameCountry,campaignId,campaignStage);
    return l?.signals?junctionRouteInfo(info,l,gameCountry,campaignId):info;
}
function routeManifest(info){return '<div class="route-manifest">'+(info.origins?info.origins.map((origin,i)=>'<div class="route-origin"><span>'+tr('Początek trasy')+' '+letters[i]+'</span><strong>'+routeEscape(origin.name)+'</strong></div>').join(''):'<div class="route-origin"><span>'+tr('Początek trasy')+'</span><strong>'+routeEscape(info.origin.name)+'</strong></div>')+info.destinations.map((station,i)=>'<div class="route-destination"><span class="route-train-letter" data-train-letter="'+letters[i]+'">'+letters[i]+'</span><strong>'+routeEscape(station.name)+'</strong></div>').join('')+'</div>';}
function routeSources(info){
    const allow=location.hostname!=='appassets.androidplatform.net'&&window.SwitchyardOnline?.externalAllowed?.();
    return '<details class="route-sources"><summary>'+tr('Źródła kolejowe')+' ('+info.sources.length+')</summary>'+info.sources.map(([label,url])=>'<p>'+(allow?'<a href="'+routeEscape(url)+'" target="_blank" rel="noopener noreferrer">'+routeEscape(label)+'</a>':routeEscape(label))+'<small>'+routeEscape(new URL(url).hostname)+'</small></p>').join('')+'</details>';
}
function routeFact(info,{play=null,back=dismiss}={}){
    const historical=info.illustration&&typeof drawStationPortrait==='function'?drawStationPortrait(info.illustration.id):null;
    const withPortrait=historical?{art:historical,caption:info.illustration.caption[routeLanguage()]}:typeof drawStationPortrait==='function'?[...info.destinations,info.origin].map(station=>({caption:station.name+' · '+tr('Ilustracja inspirowana dworcem'),art:drawStationPortrait(station.id)})).find(x=>x.art):null;
    const stationCards=typeof drawStationPortrait==='function'?(info.stationCards||[]).map(station=>({art:drawStationPortrait(station.id),caption:station.name+' · '+tr('Ilustracja inspirowana dworcem'),fact:station.fact[routeLanguage()]})).filter(x=>x.art):[];
    const portraits=stationCards.length?stationCards:withPortrait?[withPortrait]:[];
    const portraitId=i=>i?'routePortrait'+i:'routePortrait';
    const portraitMarkup=(x,i)=>'<figure class="route-portrait"><canvas id="'+portraitId(i)+'" aria-hidden="true"></canvas><figcaption>'+routeEscape(x.caption)+'</figcaption></figure>'+(x.fact?'<p class="route-fact-text route-station-fact">'+routeEscape(x.fact)+'</p>':'');
    show(info.name,'<div class="real-route-fact"><div class="route-line">'+routeEscape(info.line[routeLanguage()])+'</div>'+
        (portraits.length?portraitMarkup(portraits[0],0):'')+
        routeManifest(info)+'<p class="route-fact-text">'+routeEscape(info.fact[routeLanguage()])+'</p>'+
        portraits.slice(1).map((x,i)=>portraitMarkup(x,i+1)).join('')+'<p class="route-disclaimer">'+routeDisclaimer()+'</p>'+routeSources(info)+'</div>'+
        (play?choice('route-play',tr('Ruszaj na trasę')):'')+choice('route-back',tr('Wróć'),false),back);
    portraits.forEach((p,i)=>{const canvas=$('#'+portraitId(i));canvas.width=p.art.width;canvas.height=p.art.height;ctx(canvas).drawImage(p.art,0,0)});
    if(play)$('#route-play').onclick=play;
    $('#route-back').onclick=back;
}
// The first deliberate departure into an unvisited region shows its postcard,
// regardless of the path taken to get there (including Tourist mode and a
// restored session). Local seen state prevents repeats; no progress is granted.
function shouldIntroduceRegion(id,stage){
    return stage===0&&id!==campaignList[0]?.id&&playAvailable(id)&&
        !playRoutes(id).length&&!postcardSeen(id)&&!!postcardFor(gameCountry,id);
}
function routeInfoForPlay(id,stage){
    const info=campaignRouteInfo(gameCountry,id,stage);if(!info)return null;
    const data=touristMode()?touristProgress.layout||campaignProgress:campaignProgress;
    if(data?.geometryVersion!==3)return info;
    const b=campaignBoard(id,stage,data).board;
    return b.signals?junctionRouteInfo(info,b,gameCountry,id):info;
}
function openCampaignRoute(id,stage,back=()=>campaignPicker(id)){
    if(!playAvailable(id)||stage>playUnlocked(id))return;
    const info=routeInfoForPlay(id,stage);
    if(!info)return;
    if(shouldIntroduceRegion(id,stage)){
        showRegionPostcard(id,{celebrate:!touristMode(),play:()=>openCampaignRoute(id,stage,back),back});
        return;
    }
    if(info.card&&!routeFactSeen(id,stage))routeFact(info,{play:()=>{rememberRouteFact(id,stage);startCampaign(id,stage);},back});
    else startCampaign(id,stage);
}
function updateNamedRoute(){
    const info=currentRouteInfo(),button=$('#namedRoute');
    button.hidden=!info;$('#hud').classList.toggle('has-named-route',!!info);
    if(!info)return;
    button.querySelector('span').textContent=info.name+(info.destinations.length>1&&!info.origins?' · +'+(info.destinations.length-1):'');
    const description=tr('Początek trasy')+': '+(info.origins?info.origins.map((station,i)=>letters[i]+': '+station.name).join(' · '):info.origin.name)+'. '+info.destinations.map((destination,i)=>letters[i]+': '+destination.name).join(' · ');
    button.title=description;button.setAttribute('aria-label',description+' · '+tr('Informacje o trasie'));
    button.onclick=()=>routeFact(info);
}

function campaignPicker(id,back=picker){
    if(!playAvailable(id))return;
    const c=campaignById(id);
    const routes=playRoutes(id);
    const unlocked=playUnlocked(id);
    const buttons=c.tiers.map((tier,stage)=>{
        const enabled=stage<=unlocked,result=routes[stage],selected=campaignId===id&&campaignStage===stage,info=enabled?routeInfoForPlay(id,stage):campaignRouteInfo(gameCountry,id,stage);
        return '<button class="key '+(selected?'gold':result?'passed':'')+'" data-stage="'+stage+'" '+(enabled?'':'disabled')+
            ' aria-label="'+tr('Poziom ') +(stage+1)+(result?tr('. Gwiazdki: ')+result.stars:'')+' · '+routeEscape(info.name)+'">'+
            (enabled?pad(stage+1)+(result?'<span class="stars">'+'★'.repeat(result.stars)+'</span>':''):'<canvas data-icon="lock"></canvas>')+
            '<strong class="route-card-name">'+routeEscape(info.name)+'</strong>'+(info.origins?'<span class="size">🚦 '+tr('Węzeł kolejowy')+'</span>':'')+'<span class="size">'+levels[tier].w+'×'+levels[tier].h+(info.destinations.length>1?' · '+info.destinations.length+' '+tr('pociągi'):'')+'</span>'+(result?'<span class="record">'+result.points+tr(' pkt</span>'):'')+'</button>';
    }).join('');
    const detail=campaignRegionDetail(id),railway=campaignRailwayHeading(gameCountry,id);
    show(tr(campaignCity(id))+' · '+tr(detail?.region||c.name),'<div class="campaign-hero campaign-'+id+'"><span aria-hidden="true">'+c.icon+'</span><p>'+tr(c.description)+'</p></div>'+'<div class="region-fact"><strong>'+routeEscape(railway[routeLanguage()])+'</strong><p>'+routeEscape(campaignRailwaySummary(gameCountry,id))+'</p>'+(detail?'<p>'+tr(detail.fact)+'</p>':'')+'<p class="route-disclaimer">'+routeDisclaimer()+'</p></div>'+
        postcardPreview(id)+'<div id="pick" class="campaign-pick">'+buttons+'</div><p>'+tr('Ukończone trasy: ') +routes.length+'/'+c.tiers.length+'</p>'+
        '<p>'+tr(playPrerequisites(id)?'Każda plansza odblokowuje następną. Powtórz ją, żeby zdobyć więcej gwiazdek lub punktów.':'Dostępne ukończone trasy. Wróć po ukończeniu poprzednich kampanii, aby odblokować kolejne.')+'</p>'+
        choice('resume-stage',routes.length===c.tiers.length||!playPrerequisites(id)?tr('Powtórz ostatnią trasę'):tr('Graj dalej'))+
        choice('go-map',tr('Mapa kampanii'),false),back);
    modal.querySelectorAll('[data-stage]').forEach(button=>button.onclick=()=>openCampaignRoute(id,Number(button.dataset.stage),()=>campaignPicker(id,back)));
    paintPostcards();if($('#region-postcard'))$('#region-postcard').onclick=()=>{const reopen=()=>campaignPicker(id,back);showRegionPostcard(id,{play:reopen,back:reopen});};
    $('#resume-stage').onclick=()=>openCampaignRoute(id,unlocked,()=>campaignPicker(id,back));
    $('#go-map').onclick=back;
}
function recordMasteryVictory(before,beforePoints,beforeMedals){
    const reference=scoreReference,score=basePoints(),stars=rating();
    const noActiveHelp=hints===3&&!Object.values(runWorkshop.used).some(n=>n>0);
    const noRescue=!(runWorkshop.used.brake||runWorkshop.used.shield);
    const fast=masteryRun.fast&&masteryRun.travelled&&!operation&&!l.signals?.length;
    // Use the original timer, not bonus preparation seconds from the workshop.
    const early=Math.max(0,Math.floor(departureRemaining+1e-7));
    const facts={fast,early,hard:difficulty==='hard',perfect:stars===3,
        combo:fast&&early>=10&&stars===3,
        precision:!!reference&&moves<=reference.moves&&noActiveHelp,
        explore:!!reference&&!!l.detour&&fleet[l.detour.train].passed.has(l.detour.marker)&&score.fields>=reference.fields,
        dispatch:fleet.length===3&&noRescue,
        cargo:operation?.kind==='cargo'&&operation.phase==='done'&&!operation.penalty&&masteryRun.cargoMistakes===0,
        manual:Object.keys(runWorkshop.owned).length===0&&hints===3,
        triple:fleet.length===3&&early>=10&&noRescue};
    const next=masteryRecord(campaignProgress,before,campaignId,campaignStage,facts);
    const oldMedals=new Set(beforeMedals.map(m=>m.id+':'+m.tier));
    const medals=masteryMedals(campaignProgress,next).filter(m=>!oldMedals.has(m.id+':'+m.tier));
    const prior=before.routes[masteryRouteId(campaignId,campaignStage)]||{};
    const newly=masterySpecs.filter(spec=>spec.id!=='stars'&&spec.targets.some((_,tier)=>masteryMatches(facts,spec.id,tier)&&!masteryMatches(prior,spec.id,tier)));
    const weekly=next.weeklyClaims.filter(claim=>!before.weeklyClaims.includes(claim));
    const gained=masteryPoints(campaignProgress,next)-beforePoints;
    if(!saveMastery(campaignProgress,next)){masteryNotice={error:true};return;}
    if(newly.length||gained||weekly.length)masteryNotice={gain:gained,medals,newly,weekly};
}
const masteryMetal=tier=>masteryText(['Brąz','Srebro','Złoto'][tier],['Bronze','Silver','Gold'][tier]);
function masteryVictoryMarkup(){
    const notice=masteryNotice;
    if(notice.error)return '<div class="mastery-result"><strong>'+masteryText('Nie udało się zapisać wyzwań.','Could not save challenges.')+'</strong></div>';
    return '<div class="mastery-result"><strong>'+masteryText('Wyzwania maszynisty','Driver challenges')+(notice.gain?' · +'+notice.gain+' '+masteryText('pkt mistrzostwa','mastery pts'):'')+'</strong>'+
        notice.medals.map(m=>'<span class="mastery-earned">✓ '+masteryLabel(masterySpecs.find(s=>s.id===m.id).title)+' · '+masteryMetal(m.tier)+'</span>').join('')+
        (notice.weekly.length?'<span class="mastery-earned">✓ '+masteryText('Kontrakt tygodnia ukończony','Weekly contract complete')+'</span>':'')+
        (notice.newly.length?'<small>'+masteryText('Postęp na tej trasie: ','Progress on this route: ')+notice.newly.map(s=>masteryLabel(s.title)).join(' · ')+'</small>':'')+
        choice('result-mastery',masteryText('Zobacz wyzwania','View challenges'),false)+'</div>';
}
function masteryPicker(back=showHome,tab='permanent'){
    if(onlineActive()||touristMode()||developerRun)return;
    const ledger=readMastery(campaignProgress),points=masteryPoints(campaignProgress,ledger);
    const medalCount=masteryMedals(campaignProgress,ledger).length;
    const title=masteryText('Wyzwania maszynisty','Driver challenges');
    const currentWeek=masteryWeek(Date.now());
    const contractsDone=masteryWeeklySpecs(ledger.week).filter(x=>ledger.weeklyClaims.includes(ledger.week+':'+x.id)).length;
    const week=masteryWeeklySpecs(ledger.week).map(spec=>{
        const done=ledger.weeklyClaims.includes(ledger.week+':'+spec.id),progress=Math.min(spec.target,masteryWeeklyValue(ledger,spec.id));
        return '<article class="mastery-card mastery-weekly"><div class="mastery-heading"><span class="mastery-icon">'+(done?'✓':'▤')+'</span><div><h3>'+masteryLabel(spec.title)+'</h3><small>'+masteryLabel(spec.desc)+'</small></div><b>'+progress+'/'+spec.target+'</b></div><progress max="'+spec.target+'" value="'+progress+'"></progress><div class="mastery-footer"><span>+'+75+' '+masteryText('pkt mistrzostwa','mastery pts')+'</span><button class="key" data-mastery-week="'+spec.id+'" '+(done||currentWeek!==ledger.week?'disabled':'')+'>'+masteryText(done?'Ukończono':'Wybierz trasę',done?'Completed':'Choose route')+'</button></div></article>';
    }).join('');
    const cards=masterySpecs.map(spec=>{
        const tiers=masteryTargets(spec).map((target,tier)=>{const value=Math.min(target,masteryValue(campaignProgress,ledger,spec,tier));return {target,tier,value,done:value>=target};});
        const focus=tiers.find(t=>!t.done)||tiers.at(-1),complete=tiers.every(t=>t.done);
        return '<article class="mastery-card"><div class="mastery-heading"><span class="mastery-icon">'+spec.icon+'</span><div><h3>'+masteryLabel(spec.title)+'</h3><small>'+masteryLabel(spec.desc)+'</small></div><b>'+focus.value+'/'+focus.target+'</b></div><progress max="'+focus.target+'" value="'+focus.value+'"></progress><div class="mastery-medals">'+tiers.map(t=>'<span class="mastery-medal mastery-tier-'+t.tier+(t.done?' earned':'')+'"><b>'+(t.done?'✓ ':'')+masteryMetal(t.tier)+'</b><small>'+t.value+'/'+t.target+(spec.id==='early'?' · '+[5,10,15][t.tier]+' s':'')+' · '+masteryRewards[t.tier]+' '+masteryText('pkt','pts')+'</small></span>').join('')+'</div><div class="mastery-footer"><span>'+masteryText(spec.regional?'Regiony':'Różne trasy',spec.regional?'Regions':'Distinct routes')+'</span><button class="key" data-mastery-type="'+spec.id+'" data-mastery-tier="'+focus.tier+'" '+(complete?'disabled':'')+'>'+masteryText(complete?'Ukończono':'Wybierz trasę',complete?'Completed':'Choose route')+'</button></div></article>';
    }).join('');
    show(title,'<div class="mastery-banner"><span>'+countryById(gameCountry).flag+' '+tr(countryById(gameCountry).name)+'</span><strong>'+points+' '+masteryText('pkt mistrzostwa','mastery pts')+'</strong><span>'+medalCount+'/'+(masterySpecs.length*3)+' '+masteryText('medali','medals')+'</span></div><p>'+masteryText('Punkty mistrzostwa są zapisywane lokalnie, osobno dla każdego kraju i niezależnie od żetonów warsztatu oraz rankingów. Każda trasa liczy się tylko raz do danego progu.','Mastery points are stored on this device, separately for each country and independently of workshop tokens and leaderboards. Each route counts once per target.')+'</p><div class="mastery-tabs" role="group" aria-label="'+title+'"><button id="mastery-tab-permanent" class="key" aria-pressed="'+(tab==='permanent')+'">'+masteryText('Mistrzostwo','Mastery')+'</button><button id="mastery-tab-weekly" class="key" aria-pressed="'+(tab==='weekly')+'">'+masteryText('Kontrakty','Contracts')+' '+contractsDone+'/2</button></div><section id="mastery-permanent" '+(tab==='permanent'?'':'hidden')+'><h3 class="mastery-section">'+masteryText('Kolejowe mistrzostwo','Railway mastery')+'</h3>'+cards+'</section><section id="mastery-weekly" '+(tab==='weekly'?'':'hidden')+'><h3 class="mastery-section">'+masteryText('Kontrakty tygodnia','Weekly contracts')+'</h3><p class="mastery-subtitle">'+masteryText('Dwie zmienne misje. Bez kary za pominięcie tygodnia.','Two rotating missions. No penalty for skipping a week.')+'</p>'+week+'</section>'+choice('mastery-back',masteryText('Wróć','Back'),false),back);
    for(const name of ['permanent','weekly'])$('#mastery-tab-'+name).onclick=()=>{
        for(const target of ['permanent','weekly']){$('#mastery-'+target).hidden=target!==name;$('#mastery-tab-'+target).setAttribute('aria-pressed',String(target===name));}
    };
    $('#mastery-back').onclick=back;
    modal.querySelectorAll('[data-mastery-type]').forEach(b=>b.onclick=()=>masteryRoutes(b.dataset.masteryType,Number(b.dataset.masteryTier),false,()=>masteryPicker(back,'permanent')));
    modal.querySelectorAll('[data-mastery-week]').forEach(b=>b.onclick=()=>masteryRoutes(b.dataset.masteryWeek,0,true,()=>masteryPicker(back,'weekly')));
}
function masteryRoutes(type,tier,weekly,back){
    if(touristMode()||onlineActive()||developerRun)return;
    const ledger=readMastery(campaignProgress);
    const spec=weekly?masteryWeeklyPool.find(s=>s.id===type):masterySpecs.find(s=>s.id===type);
    if(!spec)return;
    const facts=weekly?ledger.weekly:ledger.routes;
    const routes=[];
    for(const c of campaignList){
        const unlocked=campaignUnlocked(campaignProgress,c.id);
        for(let stage=0;stage<=unlocked;stage++){
            const key=masteryRouteId(c.id,stage),record=campaignRoutes(campaignProgress,c.id)[stage];
            // Avoid offering a route which already satisfies this target.
            if(type==='stars'?record?.stars===3:masteryMatches(facts[key],type,tier))continue;
            const board=campaignLoopBoard(campaignBoard(c.id,stage,campaignProgress).board);
            if(!masteryBoardEligible(board,c.id,stage,type))continue;
            if(type==='early'||type==='combo'||type==='triple'){
                const needed=type==='early'?[5,10,15][tier]:10;
                if(timetable(c.tiers[stage],difficulty).limit<needed)continue;
            }
            const name=campaignRouteInfo(gameCountry,c.id,stage)?.name||c.name;
            routes.push({id:c.id,stage,name,region:tr(campaignRegionDetail(c.id)?.region||c.name),record});
        }
    }
    const preset=type==='fast'||type==='combo'?masteryText('Odjazd od razu w tempie 4×.','Depart at 4× straight away.'):type==='manual'?masteryText('Kupione ulepszenia pozostaną Twoje; wyłączymy je tylko na tę próbę.','Your purchased upgrades remain yours; disabled only for this run.'):type==='hard'?masteryText('Ta próba ustawi trudność Trudny.','This run sets Hard difficulty.'):'';
    show(masteryLabel(spec.title),'<p>'+masteryLabel(spec.desc)+'</p>'+(preset?'<p class="mastery-preset">'+preset+'</p>':'')+(routes.length?'<div class="mastery-route-list">'+routes.map(r=>'<button class="key mastery-route" data-mastery-route="'+r.id+'" data-stage="'+r.stage+'"><span><b>'+routeEscape(r.name)+'</b><small>'+routeEscape(r.region)+' · '+masteryText('Trasa','Route')+' '+(r.stage+1)+(r.record?' · '+'★'.repeat(r.record.stars):'')+'</small></span><b>›</b></button>').join('')+'</div>':'<p class="mastery-preset">'+masteryText('Brak dostępnej trasy do tego wyzwania. Odblokuj kolejne trasy w kampanii.','No eligible route is unlocked for this challenge. Unlock more campaign routes.')+'</p>')+choice('mastery-routes-back',masteryText('Wróć do wyzwań','Back to challenges'),false),back);
    $('#mastery-routes-back').onclick=back;
    modal.querySelectorAll('[data-mastery-route]').forEach(b=>b.onclick=()=>{
        const id=b.dataset.masteryRoute,stage=Number(b.dataset.stage);
        masteryLaunch={country:gameCountry,id,stage,type,tier,weekly,fast:type==='fast'||type==='combo',manual:type==='manual'};
        if(type==='hard'){difficulty='hard';save();}
        openCampaignRoute(id,stage,()=>{masteryLaunch=null;masteryRoutes(type,tier,weekly,back);});
    });
}

function collectionType(model){return tr({steam:'Parowóz',diesel:'Spalinowóz',electric:'Elektrowóz',hybrid:'Spalinowo-elektryczna dwutrakcyjna'}[model.type])}
function collectionGoal(model){
    const p=locomotiveProgress(model,campaignProgress);
    return tr('Ukończ trasy: ')+p.value+'/'+p.target;
}
function drawCollectionArt(scope=modal){
    scope.querySelectorAll('canvas[data-train]').forEach(canvas=>{
        canvas.width=60;canvas.height=40;const g=ctx(canvas),skin=canvas.dataset.train;g.drawImage(trainSprite(0,0,skin),0,0);drawFittedUpgrades(g,workshopLoadout(campaignProgress,skin));
    });
}
function selectLocomotive(id){
    const skin=campaignSkins.find(s=>s.id===id);
    if(!skin?.unlocked(campaignProgress)||(!locomotiveById(id)&&id!==campaignProgress.skin))return;
    campaignProgress.skin=id;
    if(mode==='ready'||onlineActive())runWorkshop.skin=id;
    saveCampaignProgress(campaignProgress);
    paintHomeTrain();
    if(!homeVisible())paint();
}
function modelSpecs(model){
    const specs=locomotiveSpecs[model.id]||{};
    const fmt=n=>n.toLocaleString(gameLanguage==='pl'?'pl-PL':'en-US',{maximumFractionDigits:2});
    const row=(label,value,note='')=>'<div><small>'+tr(label)+'</small><strong>'+value+'</strong>'+(note?'<span class="spec-note">'+tr(note)+'</span>':'')+'</div>';
    const sources=specs.sources||[];
    return '<h3 class="spec-heading">'+tr('Dane techniczne')+'</h3><div class="technical-specs">'+
        row('Prędkość',specs.speed!=null?fmt(specs.speed)+' km/h':tr('Brak potwierdzonej wartości'),specs.speed!=null?(specs.speedType||'Maksymalna'):'')+
        row('Siła pociągowa',specs.effort!=null?fmt(specs.effort)+' kN':tr('Brak potwierdzonej wartości'),specs.effortType)+
        row('Masa ciągniętego składu',specs.haul?.[gameLanguage]||tr('Zależy od trasy i obciążenia'))+
        row('Przyspieszenie',specs.acceleration!=null?fmt(specs.acceleration)+' m/s²':tr('Zależy od masy składu'),specs.accelerationNote||'Brak danych dla porównywalnych warunków')+
        '</div><p class="collection-source">'+tr('Siła pociągowa nie jest jednoznaczna z maksymalną masą składu.')+'</p>'+
        (sources.length?'<p class="collection-source">'+tr('Źródła techniczne: ')+((location.hostname==='appassets.androidplatform.net'||!window.SwitchyardOnline?.externalAllowed?.())?sources.map(url=>new URL(url).hostname).join(' · '):sources.map((url,i)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+(i+1)+' · '+new URL(url).hostname+'</a>').join(' · '))+'</p>':'');
}
const collectionSeenKey='zwrotnica:collection-seen:v1';
let collectionSeen={};
try{const saved=JSON.parse(localStorage.getItem(collectionSeenKey));if(saved&&typeof saved==='object'&&!Array.isArray(saved))collectionSeen=saved}catch{}
function badgeList(){
    const total=campaignTotals(campaignProgress);
    return [
        ['first','Pierwszy odjazd','Ukończ pierwszą trasę w kampanii',total.completed>=1],
        ['perfect','Mistrz manewrów','Zdobądź 3 gwiazdki na jednej trasie',total.perfect>=1],
        ['stars','Dyspozytor','Zdobądź 12 gwiazdek w kampaniach',total.stars>=12],
        ['campaign','Ostatnia stacja','Ukończ wszystkie trasy dowolnej kampanii',total.campaigns>=1],
        ['all','Kolejowy globtroter','Ukończ wszystkie trzy kampanie',campaignList.slice(0,3).every(c=>campaignRoutes(campaignProgress,c.id).length===c.tiers.length)],
        ...(gameCountry==='pl'?[['all-polish','Wszystkie regiony Polski','Ukończ wszystkie regiony Polski',campaignList.every(c=>campaignRoutes(campaignProgress,c.id).length===c.tiers.length)]]:gameCountry==='gb'?[['all-british','Wszystkie regiony Wielkiej Brytanii','Ukończ wszystkie regiony Wielkiej Brytanii',campaignList.every(c=>campaignRoutes(campaignProgress,c.id).length===c.tiers.length)]]:[])
    ];
}
function earnedCollectionKeys(){
    return [
        ...locomotiveCollection.filter(m=>locomotiveProgress(m,campaignProgress).unlocked).map(m=>'model:'+m.id),
        ...badgeList().filter(b=>b[3]).map(b=>'badge:'+b[0])
    ];
}
function saveCollectionSeen(){try{localStorage.setItem(collectionSeenKey,JSON.stringify(collectionSeen))}catch{}}
function collectionUnread(){
    const earned=earnedCollectionKeys();
    if(!Array.isArray(collectionSeen[gameCountry])){
        // On the first visit after upgrading, pre-existing rewards are not
        // retroactively labelled new. Later unlocks stay new until inspected.
        collectionSeen[gameCountry]=earned;
        saveCollectionSeen();
    }
    return earned.filter(id=>!collectionSeen[gameCountry].includes(id));
}
function updateCollectionNotice(){
    const count=collectionUnread().length,button=$('#homeProfile'),badge=$('#collectionUnread');
    button.classList.toggle('has-unread',count>0);badge.hidden=!count;badge.textContent=String(count);
    button.setAttribute('aria-label',tr('Kolekcja')+(count?' · '+tr('Nowe nagrody: ')+count:''));
}
function seeCollection(ids){
    collectionUnread();
    const earned=new Set(earnedCollectionKeys()),seen=new Set(collectionSeen[gameCountry]);
    ids.filter(id=>earned.has(id)).forEach(id=>seen.add(id));collectionSeen[gameCountry]=[...seen];
    saveCollectionSeen();updateCollectionNotice();
}
function modelDetail(id,back=profilePicker){
    const model=locomotiveById(id);if(!model)return;
    const earned=locomotiveProgress(model,campaignProgress),selected=campaignProgress.skin===id;
    if(earned.unlocked)seeCollection(['model:'+id]);
    const source=model.source.name;
    const researchLink=(location.hostname==='appassets.androidplatform.net'||!window.SwitchyardOnline?.externalAllowed?.())?source:'<a href="'+model.source.url+'" target="_blank" rel="noopener noreferrer">'+source+'</a>';
    show(model.name,'<div class="collection-detail '+(!earned.unlocked?'locked':'')+'"><canvas data-train="'+id+'" aria-hidden="true"></canvas></div>'+
        '<div class="collection-facts"><div><small>'+tr('Trakcja')+'</small><strong>'+collectionType(model)+'</strong></div><div><small>'+tr('Data historyczna')+'</small><strong>'+model.year+'</strong></div><div><small>'+tr('Pochodzenie')+'</small><strong>'+model.origin[gameLanguage]+'</strong></div></div>'+
        (earned.unlocked?workshopEquipmentLabels(campaignProgress,id)+'<p class="collection-story">'+model[gameLanguage]+'</p>'+modelSpecs(model)+'<p class="collection-source">'+tr('Źródło: ')+researchLink+'<br>'+tr('Sylwetka pixel art jest interpretacją modelu.')+'</p>'+choice('equip-model',tr(selected?'Wybrana':'Wybierz do gry'))+choice('detail-workshop',tr('Otwórz warsztat'),false):
        '<p>'+tr('Odblokuj ten model podczas kampanii, by móc nim jeździć i poznać jego historię.')+'</p><p class="collection-goal">'+collectionGoal(model)+'</p><div class="collection-meter"><span style="width:'+(100*earned.value/earned.target)+'%"></span></div>')+
        choice('back-collection',tr('Wróć do kolekcji'),false),back);
    drawCollectionArt();
    if($('#equip-model'))$('#equip-model').onclick=()=>{selectLocomotive(id);back();};
    if($('#detail-workshop'))$('#detail-workshop').onclick=()=>workshopPicker(()=>modelDetail(id,back),id);
    $('#back-collection').onclick=back;
}
function profilePicker(back=exitPicker){
    const reopen=()=>profilePicker(back);
    const badges=badgeList(),unread=collectionUnread();
    const cards=locomotiveCollection.map(model=>{
        const p=locomotiveProgress(model,campaignProgress),selected=campaignProgress.skin===model.id,fresh=unread.includes('model:'+model.id),fitted=p.unlocked?workshopEquipment(campaignProgress,model.id).length:0;
        return '<button class="collection-card '+(p.unlocked?'unlocked':'locked')+(selected?' selected':'')+(fresh?' unseen':'')+'" data-model="'+model.id+'" aria-label="'+model.name+', '+tr(p.unlocked?'Odblokowana':'Zablokowana')+(fitted?', '+tr('Wyposażenie: ')+fitted+'/'+workshopUpgrades.length:'')+'"><div class="collection-art"><canvas data-train="'+model.id+'" aria-hidden="true"></canvas><span class="collection-state" aria-hidden="true">'+(selected?'✓':p.unlocked?'★':'🔒')+'</span>'+(fresh?'<span class="collection-new">'+tr('Nowe')+'</span>':'')+'</div><strong>'+model.name+'</strong><small>'+collectionType(model)+' · '+model.year+'</small>'+(fitted?'<span class="collection-fitted">◆ '+tr('Wyposażenie: ')+fitted+'/'+workshopUpgrades.length+'</span>':'')+'<span class="collection-goal-mini">'+(selected?tr('Wybrana'):p.unlocked?tr('Zobacz model'):collectionGoal(model))+'</span></button>';
    }).join('');
    show(tr('Kolekcja lokomotyw'),'<div class="collection-banner"><span>'+tr('Zebrane modele')+'</span><strong>'+collectionCount(campaignProgress)+' / '+locomotiveCollection.length+'</strong><span>'+tr('Prawdziwe lokomotywy za postępy w grze')+'</span><span class="currency-balance">'+currencyBalanceLabel()+'</span></div><div class="collection-grid">'+cards+'</div><p class="collection-note">'+tr('Każdy odblokowany model możesz wybrać do jazdy i ulepszyć w warsztacie.')+'</p><details class="collection-extras" data-extra="badge"><summary>'+tr('Odznaki')+(unread.some(id=>id.startsWith('badge:'))?' <span class="extra-new">'+tr('Nowe')+'</span>':'')+'</summary><div class="badge-list">'+badges.map(([key,name,desc,earned])=>
        '<div class="achievement '+(earned?'earned':'')+'"><span class="achievement-icon">'+(earned?'★':'☆')+'</span><span><strong>'+tr(name)+'</strong><small>'+tr(desc)+'</small></span></div>').join('')+'</div></details>'+
        choice('collection-workshop',tr('Otwórz warsztat'),false)+choice('go-map',tr('Mapa kampanii'),false),back);
    drawCollectionArt();
    modal.querySelectorAll('[data-model]').forEach(button=>button.onclick=()=>modelDetail(button.dataset.model,reopen));
    modal.querySelectorAll('[data-extra]').forEach(details=>details.addEventListener('toggle',()=>{
        if(!details.open||!details.isConnected)return;
        seeCollection(collectionUnread().filter(id=>id.startsWith(details.dataset.extra+':')));
        details.querySelector('.extra-new')?.remove();
    }));
    $('#collection-workshop').onclick=()=>workshopPicker(reopen);
    $('#go-map').onclick=()=>picker();
}
function classicPicker(back=picker){
    const stamps=playClassicStars(),records=playClassicPoints();
    let buttons='';
    for(let i=0;i<levels.length;i++){
        const unlocked=i<=stamps.length;
        const size='<span class="size">'+levels[i].w+'×'+levels[i].h+'</span>'+(records[i]?'<span class="record">'+records[i]+tr(' pkt</span>'):'');
        buttons+='<button class="key '+(level===i?'gold':(stamps[i]?'passed':''))+tr('" aria-label="Poziom ')+(i+1)+(stamps[i]?tr('. Gwiazdki: ')+stamps[i]:'')+'" data-level="'+i+'" '+(unlocked?'':'disabled')+'>'+(unlocked?pad(i+1)+(stamps[i]?'<span class="stars">'+'★'.repeat(stamps[i])+'</span>':''):'<canvas data-icon="lock"></canvas>')+size+'</button>';
    }
    const extras=tr('<div class="practice"><strong>Trening bez zapisu</strong><div><button data-try="4">Objazd</button><button data-try="6">Premia</button><button data-try="7">2 pociągi</button><button data-try="13">Most</button><button data-try="16">Pętla</button><button data-try="19">Finał</button></div></div>');
    show(tr('Wybierz poziom'),'<div id="pick">'+buttons+tr('</div><p>Ukończono ')+stamps.length+tr(' z 20 tras · ')+records.reduce((a,b)=>a+b,0)+tr(' pkt</p>')+extras+choice('go-map',tr('Kampanie i trening'),false),back);
    $('.practice').onclick=e=>{
        const el=e.target.closest('button');
        if(el)startTraining(Number(el.dataset.try));
    };
    $('#pick').onclick=e=>{
        const el=e.target.closest('button');
        if(el&&!el.disabled)startClassic(Number(el.dataset.level));
    };
    $('#go-map').onclick=back;
}
// Reward cards show fixed, earned unlocks, not chance-based prizes. The same
// underlying progress also drives the gallery, so skipping a card is harmless.
function earnedRewardKeys(){
    return [...earnedCollectionKeys(),...driverUniforms.filter(u=>u.country===gameCountry&&driverUniformProgress(u).unlocked).map(u=>'outfit:'+u.id)];
}
function rewardCard(key){
    const [type,id]=key.split(':');
    if(type==='model')return {title:tr('Lokomotywa'),name:locomotiveById(id).name,art:'<canvas data-train="'+id+'" aria-hidden="true"></canvas>'};
    if(type==='badge')return {title:tr('Odznaka'),name:tr(badgeList().find(b=>b[0]===id)[1]),art:'<span class="reward-medal" aria-hidden="true">★</span>'};
    const u=driverUniforms.find(uniform=>uniform.id===id);
    return {title:tr('Strój'),name:countryById(u.country).flag+' '+tr(u.name),art:'<canvas data-reward-outfit="'+id+'" width="64" height="64" aria-hidden="true"></canvas>'};
}
function rewardCardInner(key){
    const card=rewardCard(key),opened=revealedRewards.has(key);
    return '<span class="reward-kind">'+card.title+'</span>'+(opened?'<span class="reward-art">'+card.art+'</span><strong>'+card.name+'</strong><small>✓ '+tr('Zdobyto')+'</small>':'<span class="reward-packet" aria-hidden="true"><i></i></span><strong>'+tr('Otwórz kartę')+'</strong><small>'+tr('Już zdobyta')+'</small>');
}
function rewardSelection(key){
    const [type,id]=key.split(':');
    if(type==='model')return {selected:campaignProgress.skin===id,action:tr('Wybierz do gry'),active:tr('Wybrana do gry')};
    if(type==='outfit')return {selected:driverProfile.uniform===id,action:tr('Załóż strój'),active:tr('Założony')};
    return null;
}
function rewardCardsMarkup(){
    const count=revealedRewards.size;
    return '<div class="reward reward-cards"><h3>'+tr('Zdobyte nagrody')+'</h3><p>'+tr('Nagrody są już Twoje. Otwórz karty, by je zobaczyć.')+'</p><div class="reward-grid">'+newRewards.map((key,i)=>{
        const card=rewardCard(key),opened=revealedRewards.has(key);
        const selection=rewardSelection(key);
        return '<div class="reward-slot"><button type="button" class="reward-card'+(opened?' revealed':'')+'" data-reward-key="'+key+'" aria-disabled="'+opened+'" aria-label="'+(opened?card.name+' · '+tr('Zdobyto'):tr('Otwórz kartę')+' '+(i+1)+' · '+card.title)+'">'+rewardCardInner(key)+'</button>'+
            (selection?'<button type="button" class="reward-equip" data-reward-equip="'+key+'" '+(opened?'':'hidden')+'></button>':'')+'</div>';
    }).join('')+'</div><p class="reward-progress" role="status">'+count+' / '+newRewards.length+' '+tr('odkrytych kart')+'</p><button class="key reward-open-all" id="reward-open-all" '+(count===newRewards.length?'disabled':'')+'>'+tr('Otwórz wszystkie')+'</button>'+
        (newRewards.some(key=>!key.startsWith('outfit:'))?choice('reward-collection',tr('Otwórz kolekcję'),false):'')+
        (newRewards.some(key=>key.startsWith('outfit:'))?choice('reward-driver',tr('Otwórz garderobę'),false):'')+'</div>';
}
function bindRewardCards(){
    const panel=$('.reward-cards');if(!panel)return;
    const cards=[...panel.querySelectorAll('[data-reward-key]')];
    const revealArt=scope=>{
        drawCollectionArt(scope);
        scope.querySelectorAll('canvas[data-reward-outfit]').forEach(c=>ctx(c).drawImage(driverAvatarSprite({...driverProfile,uniform:c.dataset.rewardOutfit}),0,0));
    };
    function updateRewardSelection(){
        panel.querySelectorAll('[data-reward-equip]').forEach(button=>{
            const key=button.dataset.rewardEquip,selection=rewardSelection(key);
            button.hidden=!revealedRewards.has(key);
            button.setAttribute('aria-pressed',String(selection.selected));
            button.textContent=(selection.selected?'✓ ':'')+(selection.selected?selection.active:selection.action);
            button.setAttribute('aria-label',(selection.selected?selection.active:selection.action)+' · '+rewardCard(key).name);
        });
    }
    function equip(button){
        const key=button.dataset.rewardEquip,[type,id]=key.split(':');
        if(!newRewards.includes(key)||!revealedRewards.has(key)||!earnedRewardKeys().includes(key)||rewardSelection(key)?.selected)return;
        if(type==='model')selectLocomotive(id);
        else if(type==='outfit'){driverProfile=saveDriver({...driverProfile,uniform:id});paintDriverHome();}
        if(rewardSelection(key)?.selected)panel.querySelector('.reward-progress').textContent=rewardCard(key).name+' · '+rewardSelection(key).active+' · '+revealedRewards.size+' / '+newRewards.length;
        updateRewardSelection();
    }
    function reveal(button){
        const key=button.dataset.rewardKey;if(revealedRewards.has(key))return false;
        const card=rewardCard(key);revealedRewards.add(key);
        button.innerHTML=rewardCardInner(key);button.classList.add('revealed','just-revealed');
        button.setAttribute('aria-disabled','true');button.setAttribute('aria-label',card.name+' · '+tr('Zdobyto'));
        revealArt(button);
        if(!key.startsWith('outfit:'))seeCollection([key]);
        panel.querySelector('.reward-progress').textContent=tr('Odkryto: ')+card.name+' · '+revealedRewards.size+' / '+newRewards.length;
        $('#reward-open-all').disabled=revealedRewards.size===newRewards.length;
        updateRewardSelection();
        return true;
    }
    cards.forEach(button=>button.onclick=()=>reveal(button));
    panel.querySelectorAll('[data-reward-equip]').forEach(button=>button.onclick=()=>equip(button));
    updateRewardSelection();
    $('#reward-open-all').onclick=()=>{
        const unopened=cards.filter(button=>!revealedRewards.has(button.dataset.rewardKey));
        unopened.forEach(reveal);
        panel.querySelector('.reward-progress').textContent=tr('Wszystkie nagrody odkryte')+' · '+newRewards.length+' / '+newRewards.length;
        unopened[0]?.focus({preventScroll:true});
    };
    if($('#reward-collection'))$('#reward-collection').onclick=()=>profilePicker(result);
    if($('#reward-driver'))$('#reward-driver').onclick=()=>driverPicker(result);
    revealArt(panel);
}
function rating(){return offlineScoreGrading()?campaignScoreGrade(basePoints().total,scoreReference.total):1+Number(hints===3)+Number(hints===3&&moves<=starLimit())}
function result(){
    if(developerRun){
        show(devText('Test trasy','Route test'),'<p>'+devText('Próba testowa. Nie zapisano żadnych postępów ani nagród.','Test attempt. No progress or rewards saved.')+'</p>'+tally()+choice('developer-again',tr('Powtórz trasę'))+choice('developer-more',devText('Wybierz trasę','Choose route'),false)+choice('developer-exit',tr('Menu główne'),false),showHome);
        $('#developer-again').onclick=retry;$('#developer-more').onclick=()=>developerRoutes(campaignId,result);$('#developer-exit').onclick=showHome;return;
    }
    if(onboarding){syncTutorialStep();return;}
    const win=mode==='won',final=win&&!practice&&!onlineActive()&&stageIndex()===stageCount()-1,ratingNow=rating();
    const nextAllowed=!campaignId||campaignStage+1<=playUnlocked(campaignId);
    const nextRegion=final&&campaignId?campaignList[campaignList.findIndex(c=>c.id===campaignId)+1]:null;
    const nextRegionAvailable=nextRegion&&playPrerequisites(nextRegion.id);
    const stars=[1,2,3].map(n=>'<canvas data-icon="star" class="'+(n>ratingNow?'off':'')+'"></canvas>').join('');
    const stats=tally()+scoreGradeSummary(true)+(newRecord?tr('<b class="doneText">Nowy rekord poziomu!</b>'):'')+tr('<p>Ruchy <strong>')+moves+tr('</strong> &nbsp; Podpowiedzi <strong>')+(3-hints)+'</strong></p>';
    let body=win?tr('<div class="starbox" aria-label="Gwiazdki: ')+ratingNow+tr(' z 3">')+stars+'</div>'+stats:'<canvas class="art" id="engine"></canvas><p>'+reasonText()+' '+(issue==='gap'?tr('Sprawdź połączenie przy wykrzykniku.'):tr('Przestaw rozjazd, gdy zwolni go poprzedni skład.'))+'</p>';
    if(win&&newRewards.length)body+=rewardCardsMarkup();
    if(win&&masteryNotice)body+=masteryVictoryMarkup();
    const newRegion=win&&newRegions.find(id=>!postcardSeen(id));
    if(newRegion)body+=postcardPreview(newRegion,true);
    if(issue==='mountain-detour')body='<canvas class="art" id="engine"></canvas><p>'+reasonText()+'</p><p>'+tr('Ustaw oba żółte rozjazdy na objazd.')+'</p>';
    if(issue==='bridge')body='<p>'+reasonText()+tr('</p><p>Kliknij pasek punktów, aby sprawdzić, jak otworzyć most.</p>');
    if(win&&operation?.kind==='station'&&operation.penalty)body+='<p>'+tr('Postój pasażerski bez premii 100 pkt.')+' '+(operation.passengerIssues||[]).map(issue=>tr(passengerIssueText[issue])).join(' · ')+'</p>';
    if(win&&operation?.kind==='crossing'&&operation.penalty)body+='<p>'+tr('Przejazd obsłużony poza wyznaczonym oknem czasu. Następnym razem zamknij rogatki, gdy pociąg jest blisko, i otwórz je po przejeździe.')+'</p>';
    if(win&&l.bonus!==null&&!stationVisited)body+=tr('<p>Przez stację z gwiazdą możesz zdobyć dodatkowe <strong>')+stationPoints+tr(' pkt</strong>.</p>');
    if(final){
        const earned=campaignId?playRoutes(campaignId).reduce((s,r)=>s+r.stars,0):playClassicStars().reduce((s,n)=>s+n,0);
        body+=tr('<p>Za Tobą wszystkie trasy!<br>Zdobyte gwiazdki <strong>')+earned+' / '+(stageCount()*3)+'</strong></p>';
    }
    if(win&&campaignId&&!onlineActive()&&!practice&&!touristMode()){
        const record=playRoutes(campaignId)[campaignStage];
        const maxed=campaignRouteReward(record)===25&&record?.stars===3;
        const message=runWorkshop.goldGain?'Nagroda za nowe postępy kampanii.':maxed?'Odebrano maksymalną nagrodę za tę trasę.':'Popraw swój wynik lub liczbę gwiazdek, aby zdobyć więcej żetonów.';
        body+='<div class="workshop-reward"><strong>+'+formatGameCurrency(runWorkshop.goldGain)+'</strong><small>'+tr(message)+'</small><small>'+tr('Trasa i wynik: ')+'+'+formatGameCurrency(runWorkshop.routeGain)+' · '+tr('Nowe gwiazdki: ')+'+'+formatGameCurrency(runWorkshop.starGain)+'</small><small>'+tr('Najlepsza nagroda za trasę: ')+formatGameCurrency(campaignRouteReward(record))+' / '+formatGameCurrency(25)+'</small><small>'+currencyBalanceLabel()+'</small>'+choice('reward-workshop',tr('Otwórz warsztat'),false)+'</div>';
    }
    if(onlineActive()&&challengeConfig.rules===3&&!(challengeConfig.family&&challengeConfig.kind==='daily'))body+='<p id="rankedResult"></p>';
    if(onlineActive())body+='<p>'+tr(win?'Wynik wyzwania jest rozliczany online.':'Powtórz tę samą trasę, aby poprawić wynik.')+'</p>';
    if(win&&ratingNow<3&&!offlineScoreGrading())body+=tr('<p>Zdobądź 3 gwiazdki w maksymalnie ')+starLimit()+tr(' ruchach bez podpowiedzi.</p>');
    if(touristMode()&&!practice)body+='<p class="tourist-note">'+tr('Tryb Turysta zapisuje tylko lokalne postępy zwiedzania. Nie przyznaje żetonów, lokomotyw ani odznak.')+'</p>';
    if(practice)body+=tr('<p>Trening nie zmienia wyniku kampanii.</p>');
    const failure=issue==='operation-missed'?tr('Pominięto zadanie kolejowe!'):issue==='mountain-detour'?tr('Pominięto obowiązkowy objazd!'):issue==='bridge'?tr('Most zamknięty!'):issue==='collision'?tr('Tor zajęty!'):issue==='station'?tr('Nie ta stacja!'):tr('Koniec toru!');
    show(final?tr('Kampania ukończona!'):win?(fleet.length===1?tr('Pociąg na stacji!'):tr('Wszystkie na miejscu!')):failure,body+
        (onlineActive()?choice('online-done',tr('Ranking i pojedynki')):win&&practice?choice('browse',tr('Wróć do kampanii')):nextRegionAvailable?choice('next-campaign',tr('Następna kampania: ')+tr(nextRegion.name)):final||win&&!nextAllowed?choice('browse',tr('Kampanie i trening')):win?choice('next',tr('Następny poziom')):choice('again',tr('Spróbuj ponownie')))+
        (win||onlineActive()?choice('again',tr('Powtórz trasę'),false):choice('browse',tr('Kampanie i trening'),false))+
        (onlineActive()?choice('browse',tr('Kampanie i trening'),false):campaignId?(win&&(!final&&nextAllowed||nextRegionAvailable)?choice('hub-end',tr('Mapa kampanii'),false):''):choice('roll',tr('Losuj nową trasę'),false)),showHome);
    if($('#rankedResult'))$('#rankedResult').textContent=window.SwitchyardOnline.status();
    if($('#reward-workshop'))$('#reward-workshop').onclick=()=>workshopPicker(result);
    if($('#result-mastery'))$('#result-mastery').onclick=()=>masteryPicker(result);
    bindRewardCards();
    if($('#roll'))$('#roll').onclick=newBoard;
    if($('#online-done'))$('#online-done').onclick=challengePanel;
    if($('#hub-end'))$('#hub-end').onclick=()=>picker(result);
    if(!win&&issue!=='bridge'){
        const c=$('#engine');c.width=60;c.height=40;ctx(c).drawImage(engineArt(culprit,0),0,0);
    }
    paintPostcards();
    const openNewRegion=id=>showRegionPostcard(id,{celebrate:true,play:()=>openCampaignRoute(id,playUnlocked(id),result),back:result});
    if($('#discover-new-region'))$('#discover-new-region').onclick=()=>openNewRegion(newRegion);
    if($('#next-campaign'))$('#next-campaign').onclick=()=>openCampaignRoute(nextRegion.id,playUnlocked(nextRegion.id),result);
    if($('#next'))$('#next').onclick=()=>campaignId?openCampaignRoute(campaignId,campaignStage+1,result):startClassic(level+1);
    if($('#browse'))$('#browse').onclick=()=>picker(result);
    if($('#again'))$('#again').onclick=retry;
    $('#content').insertAdjacentHTML('beforeend',choice('result-home',tr('Menu główne'),false));
    $('#result-home').onclick=showHome;
}
function help(back=dismiss){
    const row=(n,s)=>'<div class="row"><canvas data-icon="'+n+'"></canvas><p>'+s+'</p></div>';
    show(tr('Jak grać?'),row('flag',tr('Połącz tory od parowozu do stacji. Boczne tory mogą zostać niepołączone.'))+
        row('hand',tr(touchControls?'<strong>Krótkie dotknięcie</strong> obraca tor w prawo. <strong>Przytrzymanie</strong> obraca go w lewo.':'<strong>Lewy przycisk myszy</strong> obraca tor w prawo. <strong>Prawy przycisk myszy</strong> obraca go w lewo.'))+
        row('zoom',tr('Plansza rośnie co poziom. Na małych polach dostępna jest lupa. Po powiększeniu przesuwaj planszę palcem lub myszą. Przy odjeździe znów zobaczysz całą trasę.'))+
        row('clock',tr('Poza trybem Turysta pierwszy ruch włącza zegar. Po odliczaniu pociąg ruszy sam. Przycisk <strong>Odjazd</strong> uruchamia go wcześniej.'))+
        row('clock',tr('Turysta: pociągi ruszają tylko na Twoje polecenie. Dowolnie zatrzymuj i wznawiaj każdy skład. Bez premii za czas i ulepszeń warsztatu; zadania i bezpieczeństwo torów pozostają ważne.'))+
        row('turn',tr('Możesz obracać tory przed i za pociągiem. Poczekaj tylko, aż cały skład zjedzie z pola.'))+
        row('play',tr('Podczas jazdy poza rankingiem przycisk 1× pozwala przełączać tempo na 2×, 4× i z powrotem. Uważaj na rozjazdy!'))+
        row('restart',tr('Strzałka powtarza trasę. W kampanii układ jest stały; kostka losuje w trybie klasycznym i treningu. Przyciskiem z nazwą trudności zmienisz czas i prędkość.'))+
        row('flag',tr('W kampanii górskiej oznaczona stacja na objazdzie jest obowiązkowa dla wskazanego pociągu. W innych trybach objazd pozostaje opcjonalny.'))+
        row('flag',tr('<strong>Od poziomu 5</strong> przełączaj żółte rozjazdy. Dwie turkusowe kropki pokazują, którędy pojedzie pociąg.'))+
        row('clock',tr('<strong>Od poziomu 8</strong> jadą dwa składy, a od 14 trzy. Każdy ma własną stację z tą samą literą. Poczekaj, aż pociąg zjedzie z rozjazdu, i przestaw go dla następnego. Na zajęty tor nie wolno wjechać.'))+
        row('star',tr('Każde nowe pole daje 10 pkt za skład. Od poziomu 5 są dwie trasy, od 7 objazd przez stację z gwiazdą daje 150 pkt premii. Premia za ruchy uwzględnia dwa dodatkowe przełączenia na objeździe.'))+
        row('flag',tr('Od poziomu 14 klucz otwiera most. Ma kolor i literę stacji, do której otwiera dojazd. Na poziomach 17, 19 i 20 przejedź pętlę składem B i przestaw oba rozjazdy przed jego powrotem. Kliknij pasek punktów, aby zobaczyć cele trasy.'))+
        row('bulb',tr(onlineActive()?'W wyzwaniu rankingowym podpowiedzi są wyłączone.':'Żarówka ustawia pierwszy błędny tor. Masz 3 podpowiedzi na próbę.'))+
        row('star',tr('W grze offline ukończenie trasy daje jedną gwiazdkę, co najmniej 75% idealnego wyniku tras wzorcowych — dwie, a 90% — trzy. Premie warsztatu nie są liczone do progu gwiazdek. Trening nie zapisuje postępów. W wyzwaniach online pozostaje dotychczasowa ocena.'))+
        row('star',currencyHelpText())+
        (touchControls?'':tr('<p>Spacja - odjazd lub pauza<br>P - pauza &nbsp; R - od nowa &nbsp; H - podpowiedź</p>'))+
        (!onlineActive()?choice('helpMechanics',guideLang(lessonText('Instruktaże mechanik','Mechanic guides')),false):'')+choice('understood',tr('Gram!')),back);
    $('#understood').onclick=dismiss;
    if($('#helpMechanics'))$('#helpMechanics').onclick=()=>mechanicLibrary(undefined,()=>help(back));
    modal.scrollTop=0;
}
function soundState(){
    icon($('#sound canvas'),sound?'sound':'mute');
    $('#sound').title=(sound?tr('Wyłącz'):tr('Włącz'))+tr(' dźwięk');
    $('#sound').setAttribute('aria-label',$('#sound').title);
}
$('#sound').onclick=()=>{
    sound=!sound;enableAudio();soundState();save();tone(655,.14);
};
$('#help').onclick=()=>help();
$('#gameHome').onclick=showHome;
$('#homePlay').onclick=()=>hasProgress()?resumeCurrent():openTutorial(true);
$('#homeCampaigns').onclick=()=>picker();
$('#homeCountry').onclick=()=>countryPicker();
$('#homeDriver').onclick=()=>driverPicker();
$('#homeTourist').onclick=toggleHomeTourist;
$('#homeOnline').onclick=challengePanel;
$('#homeGoogle').onclick=()=>window.SwitchyardOnline?.openGoogle?.();
$('#homeTutorial').onclick=()=>openTutorial(false);
$('#tutorialMechanics').onclick=()=>mechanicLibrary(undefined,dismiss);
$('#tutorialSkip').onclick=()=>finishTutorial();
$('#tutorialStart').onclick=()=>onboarding?.failed?restartTutorial():finishTutorial();
$('#homeProfile').onclick=()=>profilePicker();
$('#homeWorkshop').onclick=()=>workshopPicker();
$('#homeMastery').onclick=()=>masteryPicker();
$('#workshopToggle').onclick=()=>{const panel=$('#workshopPanel');panel.hidden=!panel.hidden;syncWorkshopControls()};
function closeWorkshopPanel(){
    const panel=$('#workshopPanel');
    if(panel.hidden)return false;
    panel.hidden=true;syncWorkshopControls();$('#workshopToggle').focus({preventScroll:true});return true;
}
$('#workshopClose').onclick=closeWorkshopPanel;
document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&closeWorkshopPanel()){
        e.preventDefault();e.stopImmediatePropagation();
    }
},true);
$('#privacyLink').onclick=e=>{if(window.SwitchyardOnline?.openPrivacy){e.preventDefault();window.SwitchyardOnline.openPrivacy();}};
$('#homeSettings').onclick=homeSettings;
$('#homeRelease').onclick=()=>releaseShow();
$('#homeUpdate').onclick=()=>releaseShow(currentRelease.code-1);

$('#language').textContent=gameLanguage.toUpperCase();
$('#language').onclick=()=>languagePicker();
function languagePicker(back=dismiss){
    show(tr('Język'),'<p>'+tr('Zmiana języka kończy bieżącą próbę. Ukończone poziomy i wyniki pozostają zapisane.')+'</p>'+
        choice('lang-pl','Polski',gameLanguage==='pl')+choice('lang-en','English',gameLanguage==='en')+choice('back',tr('Wróć do gry'),false),back);
    $('#lang-pl').onclick=()=>chooseLanguage('pl');
    $('#lang-en').onclick=()=>chooseLanguage('en');
    $('#back').onclick=dismiss;
}
function chooseLanguage(next){
    if(next===gameLanguage){dismiss();return}
    try{localStorage.setItem('zwrotnica:language',next)}catch{}
    const url=new URL(location.href);
    url.searchParams.set('lang',next);
    location.replace(url.href);
}
$('#mission').onclick=missionDetails;
$('#levels').onclick=()=>picker();
$('#difficulty').onclick=()=>chooseDifficulty();
$('#shuffle').onclick=newBoard;
$('#go').onclick=drive;
$('#portDispatch').onclick=manualDispatch;
$('#touristControls').onclick=e=>{const b=e.target.closest('[data-tourist-train]');if(b&&!b.disabled)toggleTouristTrain(Number(b.dataset.touristTrain))};
$('#operationAction').onclick=operationAction;
$('#fastForward').onclick=changePlayback;
$('#retry').onclick=retry;
$('#hint').onclick=hint;
$('#close').onclick=requestModalClose;
modal.oncancel=e=>{e.preventDefault();requestModalClose()};
modal.addEventListener('click',e=>{
    if(e.target!==modal||!modalCloseAction)return;
    const rect=modal.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)requestModalClose();
});
$('#expand').hidden=location.hostname==='appassets.androidplatform.net'||!document.fullscreenEnabled;
$('#expand').onclick=async()=>{
    try{
        if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
        else await document.exitFullscreen();
    }catch{showMessage(tr('Pełny ekran jest niedostępny w tym oknie.'),2600)}
};
document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement;
    icon($('#expand canvas'),full?'shrink':'expand');
    $('#expand').title=full?tr('Zamknij pełny ekran'):tr('Pełny ekran');
    $('#expand').setAttribute('aria-label',$('#expand').title);
});
document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    enableAudio();
    if(onboarding&&e.code==='Escape'){e.preventDefault();finishTutorial(true);return;}
    if(paused){
        if((e.code==='KeyP'||e.code==='Space')&&$('#continue')){e.preventDefault();dismiss()}
        return;
    }
    if(e.shiftKey&&e.code==='Enter'&&e.target.matches('#grid button')){e.preventDefault();rotate(Number(e.target.dataset.i),-1);return;}
    if(onboarding){
        if(e.code==='Escape'){e.preventDefault();finishTutorial(true);return;}
        if(e.code==='KeyR'){e.preventDefault();restartTutorial();return;}
        if(e.code==='KeyP'||e.code==='KeyH'||e.code.startsWith('Arrow')){e.preventDefault();return;}
    }
    const a=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.code);
    if(a>=0){
        e.preventDefault();
        let d=(a-(portrait?1:0)+4)%4,v=focused;
        for(let k=0;k<Math.max(l.w,l.h);k++){
            const x=(v%l.w+dx[d]+l.w)%l.w,y=(floor(v/l.w)+dy[d]+l.h)%l.h;
            v=y*l.w+x;
            if(tiles[v]!==-1&&!occupied.has(v)&&v!==l.gate?.bridge){board.querySelector('[data-i="'+v+'"]').focus();break}
        }
        return;
    }
    if(e.code==='Space'&&(!e.target.matches('button:focus-visible')||e.target.id==='go')){e.preventDefault();drive()}
    if(e.code==='KeyP'||e.code==='Escape')pauseGame();
    if(e.code==='KeyR')retry();
    if(e.code==='KeyH')hint();
});
document.addEventListener('visibilitychange',()=>{
    if(onboarding){paused=document.hidden||mode==='won'||mode==='lost';last=performance.now();return;}
    if(document.hidden&&['count','run'].includes(mode))pauseGame();
    last=performance.now();
});
function resize(){landscape();if(!homeVisible()){layout();paint()}}
window.addEventListener('resize',resize);
// Only offline travel advances faster. Keep the existing bounded train
// physics substeps, timer and scoring; never accelerate the ranked replay.
function advanceOfflineFrame(dt){
    if(onlineActive())return;
    if(operationUrgent()&&playbackRate!==1){playbackRate=1;syncPlayback();}
    advance(mode==='run'?dt*playbackRate:dt);
}
function tick(now){
    const dt=Math.max(0,Math.min(.15,(now-last)/1000));
    if(dt>=(mode==='run'||rotated.size>0||effect>0?1/62:1/30)){
        last=now;
        if(!paused){
            if(onlineActive()){
                onlineAccumulator+=dt;
                while(onlineAccumulator>=.025&&!paused){
                    onlineAccumulator-=.025;
                    if(['count','run'].includes(mode))window.SwitchyardOnline?.tick();
                    advance(.025);
                }
            }else advanceOfflineFrame(dt);
            paint();
        }
    }
    requestAnimationFrame(tick);
}
$('.count').onclick=pauseGame;
drawIcons();soundState();landscape();
lettering($('#homeLogo'),gameLanguage==='pl'?'ZWROTNICA':'SWITCHYARD','#fff3d3',true);
const homeEngine=$('#homeTrain');homeEngine.width=60;homeEngine.height=40;ctx(homeEngine).drawImage(trainSprite(0,0,campaignProgress.skin),0,0);

// A local, replayable field guide. A lesson is introduced from actual board
// capabilities, not a fragile tier table. Nothing here changes the run, score,
// saved campaign state, or server protocol. Ranked and family games never
// get an automatic interruption.
const mechanicGuideKey='zwrotnica:mechanics:seen:v1';
const lessonText=(pl,en)=>({pl,en});
const guideLang=value=>gameLanguage==='pl'?value.pl:value.en;
const mechanicLessons=Object.freeze([
    {id:'switch',icon:'↔',title:lessonText('Rozjazdy i objazdy','Switches and detours'),intro:lessonText('Żółty rozjazd pozwala wybrać drogę. Turkusowe kropki wskazują aktualne połączenie.','A yellow switch lets you choose a route. The turquoise dots show its current connection.'),steps:[lessonText('Rozjazd ustawiony na skrót.','The switch is aligned for the shortcut.'),lessonText('Dotknij rozjazdu, aby połączyć boczny tor.','Tap the switch to connect the side track.'),lessonText('Ustaw drugi rozjazd i poprowadź skład do stacji.','Align the second switch and route the train to the station.')]},
    {id:'bonus',icon:'★',title:lessonText('Stacja premiowa','Bonus station'),intro:lessonText('Objazd z gwiazdą daje 150 pkt za odwiedzenie stacji przez odpowiedni skład, a nowe tory dają po 10 pkt.','The starred detour gives 150 points when the designated train visits it; each new tile earns 10 points.'),steps:[lessonText('Skrót pozwala wygrać bez tej premii.','The shortcut can win without the bonus.'),lessonText('Wybierz objazd przez złotą gwiazdę.','Choose the detour through the golden star.'),lessonText('Odbierz premię i dojedź do stacji docelowej.','Collect the bonus and reach the destination.')]},
    {id:'loop',icon:'↻',title:lessonText('Pętla powrotna','Return loop'),intro:lessonText('Rozjazdy z oznaczeniem 3 mają trzy pozycje. Pełna pętla daje więcej unikalnych torów; następne okrążenie nie nabija punktów.','Switches marked 3 have three positions. A full loop visits more unique tracks; repeated laps do not earn more points.'),steps:[lessonText('Pierwszy rozjazd prosto, drugi w stronę pętli.','Set the first switch straight and the second toward the loop.'),lessonText('Gdy pociąg zwolni pierwszy rozjazd, ustaw go na powrót.','After the train clears the first switch, align it for the return.'),lessonText('Po zwolnieniu drugiego przełącz go na wprost do stacji.','Once the second switch clears, set it straight for the station.')]},
    {id:'multi',icon:'AB',title:lessonText('Dwa pociągi','Two trains'),intro:lessonText('Każdy skład ma własną stację z tą samą literą i kolorem. Zajętego toru nie można obrócić.','Each train has a destination with the same letter and colour. Occupied tracks cannot be turned.'),steps:[lessonText('A rusza jako pierwszy; B czeka na odstęp.','A leaves first; B waits for its departure interval.'),lessonText('Gdy A zwolni rozjazd, przestaw go dla B.','Once A clears the switch, align it for B.'),lessonText('Doprowadź każdy skład do jego własnej stacji.','Guide each train to its own station.')]},
    {id:'three',icon:'ABC',title:lessonText('Trzy pociągi','Three trains'),intro:lessonText('Teraz zarządzasz trzema składami. Zaplanuj kolejność rozjazdów i pilnuj, który pociąg następny ich potrzebuje.','You are now managing three trains. Plan the switch sequence and watch which train needs each switch next.'),steps:[lessonText('Ustaw przejazd dla A.','Align the route for A.'),lessonText('Po zwolnieniu toru przełącz rozjazd dla B.','After the track clears, align the switch for B.'),lessonText('Przygotuj dalszy rozjazd dla C.','Prepare the next switch for C.')]},
    {id:'mountain',icon:'▲',title:lessonText('Obowiązkowy objazd','Mandatory detour'),intro:lessonText('W kampanii górskiej wskazany skład musi przejechać przez oznaczoną stację. Sam dojazd do końca skrótem nie wystarczy.','In the mountain campaign, the designated train must visit the marked stop. Taking the shortcut to the destination is not enough.'),steps:[lessonText('Złoty znacznik wyznacza obowiązkowy objazd.','The golden marker identifies the required detour.'),lessonText('Ustaw oba rozjazdy na boczny tor.','Set both switches toward the side track.'),lessonText('Odwiedź oznaczone miejsce i dopiero jedź do celu.','Visit the marked location, then continue to the destination.')]},
    {id:'bridge',icon:'▰',title:lessonText('Klucz i most','Key and bridge'),intro:lessonText('Klucz ma literę i kolor stacji, którą odblokowuje. Wskaźnik na planszy mówi, który skład ma go zebrać.','The key matches the letter and colour of the destination it unlocks. The board tells you which train must collect it.'),steps:[lessonText('Most C pozostaje zamknięty. Prowadź A po klucz C.','Bridge C is closed. Route A through key C.'),lessonText('Po zebraniu klucza most jest otwarty.','Collecting the key opens the bridge.'),lessonText('Dopiero teraz C może bezpiecznie przejechać.','Only now can C cross safely.')]},
    {id:'key-loop',icon:'↻',title:lessonText('Klucz w pętli','Key on a loop'),intro:lessonText('Tu pętla jest obowiązkowa: skład B musi zebrać klucz do własnego mostu i wrócić na główny tor.','Here the loop is mandatory: train B must collect the key to its own bridge and return to the main track.'),steps:[lessonText('B jedzie prosto przez pierwszy rozjazd, na drugim skręca do klucza.','B passes the first switch straight, then turns at the second toward the key.'),lessonText('Zbierz klucz i ustaw pierwszy zwolniony rozjazd na powrót.','Collect the key and align the first cleared switch for the return.'),lessonText('Ustaw drugi rozjazd na wprost; jedź przez otwarty most B.','Set the second switch straight and cross the opened bridge B.')]},
    {id:'dispatch',icon:'▶',title:lessonText('Dyspozytura portu','Port dispatch'),intro:lessonText('W porcie A rusza normalnie. B i C nie ruszą same: przyciskiem „Wyślij” wypuszczasz je po bezpiecznym odstępie.','In the port, A departs normally. B and C wait until you use Send after the safe interval.'),steps:[lessonText('Najpierw wypuść A i obserwuj jego trasę.','Send A first and watch its route.'),lessonText('Gdy tor wjazdowy jest wolny, ustaw rozjazdy dla B.','Once the entrance is clear, align the switches for B.'),lessonText('Naciśnij B ▶ Wyślij. Kolejny skład jedzie.','Press B ▶ Send. The next train departs.')]},
    {id:'crossing',icon:'▥',title:lessonText('Przejazd z rogatkami','Crossing gates'),intro:lessonText('Zamknij rogatki, gdy pociąg jest blisko. Zbyt wczesne, spóźnione lub zbyt długie zamknięcie odbiera premię. Otwórz po zwolnieniu przejazdu.','Close the gates as the train approaches. Closing too early, too late or for too long loses the bonus. Reopen when the crossing is clear.'),steps:[lessonText('Poczekaj, aż pojawi się informacja „Pociąg blisko — teraz!”.','Wait until “Train approaching — now!” appears.'),lessonText('Naciśnij Zamknij rogatki; skład bezpiecznie przejedzie.','Press Close gates; the train can pass safely.'),lessonText('Gdy tył składu zwolni przejazd, otwórz rogatki.','Once the rear of the train clears the crossing, open the gates.')]},
    {id:'station',icon:'▣',title:lessonText('Postój pasażerski','Passenger stop'),intro:lessonText('Wyznaczony skład sam zatrzyma się przy przystanku. Otwórz drzwi i zamknij je w zielonych oknach, aby zdobyć premię. W trybie Turysta nie ma limitów czasu.','The designated train stops at the platform. Open and close the doors in the green windows for a bonus. Tourist mode has no time limits.'),steps:[lessonText('Doprowadź skład do oznaczonego przystanku.','Guide the train to the marked platform.'),lessonText('Otwórz drzwi, gdy pojawi się zielony sygnał. Poczekaj na zakończenie wsiadania.','Open the doors when the green signal appears. Wait for boarding to finish.'),lessonText('Zamknij drzwi w zielonym oknie, by kontynuować trasę.','Close the doors in the green window to continue.')]},
    {id:'cargo',icon:'▤',title:lessonText('Załadunek kontenerów','Container loading'),intro:lessonText('Pociąg zatrzymuje się przy terminalu. Ułóż kontenery na wagonie i ręcznie wypuść go do stacji.','The train stops at the terminal. Fit the containers on its wagon, then dispatch it to the station.'),steps:[lessonText('Doprowadź wyznaczony pociąg do terminalu.','Route the designated train to the terminal.'),lessonText('Przesuń hak nad kontener, chwyć go, przesuń nad wagon i opuść. Obróć w razie potrzeby.','Move the hook over a container, grab it, move it above the wagon and lower it. Rotate if needed.'),lessonText('Po załadunku naciśnij Wypuść skład.','After loading, press Dispatch train.')]},
    {id:'cargo-branch',icon:'▤↻',title:lessonText('Terminal na bocznym torze','Side-track terminal'),intro:lessonText('Na tej trasie terminal znajduje się na objazdzie lub pętli. Skrót omija załadunek, więc nie kończy zadania.','On this route the terminal is on the detour or loop. The shortcut misses loading and cannot complete the operation.'),steps:[lessonText('Zaplanuj objazd albo pełną pętlę powrotną.','Plan a detour or a full return loop.'),lessonText('Zatrzymaj skład w terminalu, załaduj kontenery.','Stop at the terminal and load containers.'),lessonText('Po zakończeniu załadunku wyprowadź go do stacji.','Once loading finishes, route the train to its station.')]},
    {id:'signals',icon:'🚦',title:lessonText('Semafory i wspólny tor','Signals and shared track'),intro:lessonText('Dwa lub trzy składy ruszają z różnych stacji. Czerwone semafory zatrzymują je na osobnych dojazdach; zielone pozwalają jechać. Pilnuj zajętości wspólnego toru.','Two or three trains depart from separate stations. Red signals hold them on their approaches; green lets them proceed. Watch the shared track.'),steps:[lessonText('A i B ruszają; czerwone sygnały zatrzymują je przed zbiegiem torów.','A and B depart; red signals hold both before the junction.'),lessonText('Ustaw rozjazd dla A, daj mu zielone. B nadal czeka.','Align for A, give it green. B keeps waiting.'),lessonText('Gdy A zwolni wspólny tor, ustaw rozjazd dla B i daj mu zielone.','Once A clears the shared track, align for B and give it green.')]},
    {id:'workshop',icon:'⚒',title:lessonText('Automatyczne ulepszenia','Automatic upgrades'),intro:lessonText('Kupione wyposażenie samo reaguje na sytuację na trasie. Zabezpieczenia mają limity użyć, a premie działają bez klikania.','Purchased equipment responds automatically to events on the route. Protection has usage limits; bonuses need no taps.'),steps:[lessonText('Nastawniczy poprawi błędny wolny rozjazd, ale zostawi wybrane pętle i objazdy.','The signalman fixes a misaligned free switch but preserves chosen loops and detours.'),lessonText('Hamulec, sygnał i tarcza zadziałają w odpowiednich sytuacjach.','The brake, warning and shield trigger in appropriate situations.'),lessonText('Przycisk ⚒ pokazuje pozostałe użycia. Niczego nie trzeba aktywować.','The ⚒ button shows remaining uses. No activation is needed.')]},
    {id:'speed',icon:'4×',title:lessonText('Przyspieszenie jazdy','Faster travel'),intro:lessonText('Po odjeździe poza wyzwaniami online możesz przełączyć tempo na 1×, 2× lub 4×. Przy zadaniu wymagającym reakcji gra wróci do 1×.','After departure outside online challenges, choose 1×, 2× or 4× travel speed. The game returns to 1× near time-sensitive operations.'),steps:[lessonText('1× — normalna prędkość wybranej trudności.','1× — normal speed for the selected difficulty.'),lessonText('2× — szybsza jazda, jeśli tory są gotowe.','2× — faster travel when the tracks are ready.'),lessonText('4× — bardzo szybko; uważaj na rozjazdy i operacje.','4× — much faster; watch the switches and operations.')]}
]);
const mechanicLessonMap=new Map(mechanicLessons.map(x=>[x.id,x]));
function loadMechanicSeen(){try{const saved=JSON.parse(localStorage.getItem(mechanicGuideKey));return new Set(Array.isArray(saved)?saved.filter(id=>mechanicLessonMap.has(id)):[])}catch{return new Set()}}
let mechanicSeen=loadMechanicSeen(),mechanicGuideSuspended=0,mechanicGuideFrame=0;
function rememberMechanics(ids){if(developerRun)return;for(const id of ids)if(mechanicLessonMap.has(id))mechanicSeen.add(id);try{localStorage.setItem(mechanicGuideKey,JSON.stringify([...mechanicSeen]))}catch{}}
function withoutMechanicIntro(fn){mechanicGuideSuspended++;try{return fn()}finally{mechanicGuideSuspended--}}
function mechanicsForRun(){
    if(!l||!fleet)return [];
    const ids=[];
    if(l.sw)ids.push('switch');if(l.bonus!==null)ids.push('bonus');if(l.optionalLoop)ids.push('loop');
    if(l.signals)ids.push('signals');else{if(fleet.length>1)ids.push('multi');if(fleet.length>2)ids.push('three');}if(mountainMission())ids.push('mountain');
    if(l.gate)ids.push('bridge');if(l.gate?.loop)ids.push('key-loop');if(portDispatchMode())ids.push('dispatch');
    if(operation){ids.push(operation.kind);if(operation.branchRequired)ids.push('cargo-branch');}
    if(Object.keys(runWorkshop.owned||{}).length)ids.push('workshop');
    return ids;
}
function maybeMechanicIntro(){
    if(onboarding||mechanicGuideSuspended||onlineActive()||mode!=='ready'||homeVisible())return false;
    const ids=mechanicsForRun().filter(id=>!mechanicSeen.has(id));if(!ids.length)return false;
    openMechanicGuide(ids,{automatic:true,back:dismiss});return true;
}
function mechanicLibrary(ids=mechanicLessons.map(x=>x.id),back=dismiss){
    const lessons=ids.map(id=>mechanicLessonMap.get(id)).filter(Boolean);
    show(guideLang(lessonText('Instruktaże mechanik','Mechanic guides')),'<p>'+guideLang(lessonText('Wybierz mechanikę, aby obejrzeć krótkie demo. Możesz do niego wracać bez wpływu na wynik gry.','Choose a mechanic to watch a short demo. Replay it any time without changing your score.'))+'</p><div class="mechanic-library">'+lessons.map(lesson=>'<button type="button" class="key mechanic-card" data-mechanic-id="'+lesson.id+'"><span aria-hidden="true">'+lesson.icon+'</span><strong>'+guideLang(lesson.title)+'</strong><span aria-hidden="true">›</span></button>').join('')+'</div>'+choice('mechanicLibraryBack',tr('Wróć'),false),back);
    $('#mechanicLibraryBack').onclick=back;
    for(const button of modal.querySelectorAll('[data-mechanic-id]'))button.onclick=()=>openMechanicGuide([button.dataset.mechanicId],{automatic:false,back:()=>mechanicLibrary(ids,back)});
}
function openMechanicGuide(ids,{automatic=false,back=dismiss}={}){
    const lessons=ids.map(id=>mechanicLessonMap.get(id)).filter(Boolean);if(!lessons.length){back();return;}
    let index=0;
    function leave(all=false){cancelAnimationFrame(mechanicGuideFrame);rememberMechanics((all?lessons.slice(index):[lessons[index]]).map(x=>x.id));back();}
    function card(){
        cancelAnimationFrame(mechanicGuideFrame);const lesson=lessons[index];let step=0,running=!quiet,elapsedDemo=0,lastDemo=0,renderedStep=-1;
        const lText=guideLang;
        show(lText(lesson.title),'<div class="mechanic-intro-kicker"><span>'+lText(automatic?lessonText('NOWA MECHANIKA','NEW MECHANIC'):lessonText('INSTRUKTAŻ','GUIDE'))+'</span><span>'+(index+1)+' / '+lessons.length+'</span></div><p class="mechanic-intro">'+lText(lesson.intro)+'</p><canvas id="mechanicCanvas" class="mechanic-canvas" width="336" height="160" role="img" aria-label="'+lText(lesson.title)+'"></canvas><div class="mechanic-demo-controls"><button type="button" id="mechanicPrev" class="key" aria-label="'+lText(lessonText('Poprzedni krok','Previous step'))+'">‹</button><button type="button" id="mechanicPlay" class="key"></button><button type="button" id="mechanicNextStep" class="key" aria-label="'+lText(lessonText('Następny krok','Next step'))+'">›</button></div><ol class="mechanic-demo-steps">'+lesson.steps.map((value,i)=>'<li data-step="'+i+'"><span>'+(i+1)+'</span>'+lText(value)+'</li>').join('')+'</ol><div class="mechanic-cta">'+choice('mechanicContinue',index+1<lessons.length?lText(lessonText('Dalej','Next')):automatic?lText(lessonText('Do gry!','Play!')):tr('Wróć'),true)+(automatic?choice('mechanicSkip',lText(lessonText('Pomiń instruktaże','Skip guides')),false):'')+'</div>',()=>leave(automatic));
        const canvas=$('#mechanicCanvas'),play=$('#mechanicPlay'),steps=[...modal.querySelectorAll('[data-step]')];
        function render(progress){drawMechanicDemo(canvas,lesson.id,step,progress);if(renderedStep!==step){renderedStep=step;steps.forEach((node,i)=>{node.classList.toggle('active',i===step);if(i===step)node.setAttribute('aria-current','step');else node.removeAttribute('aria-current');});}const text=lText(running?lessonText('Ⅱ Pauza','Ⅱ Pause'):quiet?lessonText('Od początku','From start'):lessonText('▶ Odtwórz','▶ Play'));if(play.textContent!==text)play.textContent=text;}
        function animate(now){if(!canvas.isConnected||!modal.open||$('#mechanicCanvas')!==canvas)return;if(running&&!document.hidden){if(lastDemo)elapsedDemo+=Math.min(.1,(now-lastDemo)/1000);let n=Math.floor(elapsedDemo/3);if(n>=lesson.steps.length){elapsedDemo=0;n=0;}step=n;render(Math.min(.99,(elapsedDemo-step*3)/3));}lastDemo=now;if(running)mechanicGuideFrame=requestAnimationFrame(animate);}
        function selectStep(n){step=(n+lesson.steps.length)%lesson.steps.length;elapsedDemo=step*3;lastDemo=0;render(.65);}
        $('#mechanicPrev').onclick=()=>selectStep(step-1);$('#mechanicNextStep').onclick=()=>selectStep(step+1);
        play.onclick=()=>{if(quiet){selectStep(0);return;}running=!running;lastDemo=0;if(running)mechanicGuideFrame=requestAnimationFrame(animate);else cancelAnimationFrame(mechanicGuideFrame);render(running?elapsedDemo/3-step:.65);};
        $('#mechanicContinue').onclick=()=>{if(index+1<lessons.length){rememberMechanics([lesson.id]);index++;card();}else leave();};if(automatic)$('#mechanicSkip').onclick=()=>leave(true);
        render(quiet?.65:0);if(running)mechanicGuideFrame=requestAnimationFrame(animate);
    }
    card();
}

// Real game track sprites and an isolated schematic, animated independently
// from the game clock. Each frame sets physically connected track pieces to
// explain the exact action rather than simulate a different fake game.
const guideDirect=[[0,1],[1,1],[2,1],[3,1],[4,1],[5,1],[6,1]];
const guideVia=[[0,1],[1,1],[2,1],[2,2],[3,2],[4,2],[4,1],[5,1],[6,1]];
const guideLoop=[[0,1],[1,1],[2,1],[3,1],[4,1],[4,2],[3,2],[2,2],[2,1],[3,1],[4,1],[5,1],[6,1]];
const guideDown=[[0,1],[1,1],[2,1],[2,2],[3,2],[4,2],[5,2],[6,2]];
const guideUp=[[0,1],[1,1],[2,1],[3,1],[4,1],[4,0],[5,0],[6,0]];
const guideLower=[[0,2],[1,2],[2,2],[3,2],[4,2],[5,2],[6,2]];
const guideSprites=new Map(),guideStations=new Map();
function drawMechanicDemo(canvas,id,step,u){
    const g=ctx(canvas),size=42,ox=19,oy=12;g.imageSmoothingEnabled=false;
    const pt=([x,y])=>[ox+x*size+size/2,oy+y*size+size/2],key=p=>p.join(','),dir=(a,b)=>a[0]<b[0]?1:a[0]>b[0]?3:a[1]<b[1]?2:0;
    const piece=(a,b)=>(a+2)%4===b?4+a%2:(a+1)%4===b?a:b;
    function label(value,x,y,color='#fff3ce',width=11){g.fillStyle='#192a3a';g.fillRect(x-2,y-12,Math.ceil(value.length*width*.61)+5,15);g.fillStyle=color;g.font='bold '+width+'px monospace';g.fillText(value,x,y);}
    function point(p,txt,color){const [x,y]=pt(p);box(g,ink,x-8,y-18,16,14);box(g,color,x-7,y-17,14,12);g.fillStyle='#fff9e0';g.font='bold 11px monospace';g.fillText(txt,x-4,y-8);}
    g.fillStyle='#7cb5b3';g.fillRect(0,0,336,160);g.fillStyle='#79a761';g.fillRect(0,0,336,160);
    // Small scenery shapes give the diagrams the same pixel-art visual language.
    for(const [x,y] of [[4,15],[324,8],[6,141],[311,138]]){box(g,'#426d52',x,y,9,10);box(g,'#284b40',x+2,y+5,5,7);box(g,'#b1cc78',x+1,y+1,4,3);}
    function tracks(routes,active,overrides={},road=false){
        const opts=new Map(),selected=new Map();
        function route(path,target){for(let j=0;j<path.length;j++){const p=path[j],k=key(p),from=j?dir(p,path[j-1]):3,to=j+1<path.length?dir(p,path[j+1]):1,t=piece(from,to);if(target){if(!selected.has(k))selected.set(k,t);}else{if(!opts.has(k))opts.set(k,{p,types:new Set()});opts.get(k).types.add(t);}}}
        routes.forEach(p=>route(p,false));active.forEach(p=>route(p,true));
        for(const [k,{p,types}] of opts){const [cx,cy]=pt(p),x=cx-size/2,y=cy-size/2,t=Object.hasOwn(overrides,k)?overrides[k]:selected.get(k)??[...types][0];box(g,'#795b43',x,y,size,size);box(g,'#d7ad72',x+1,y+1,size-2,size-2);
            if(types.size>1||Object.hasOwn(overrides,k)){box(g,'#e99520',x+1,y+1,size-2,size-2);box(g,'#ffe095',x+3,y+3,size-6,size-6);g.globalAlpha=.27;for(const alternative of types)if(alternative!==t)g.drawImage(track(alternative),x,y,size,size);g.globalAlpha=1;}
            if(road&&p[0]===3&&p[1]===1){box(g,'#5e6572',x+12,y,18,size);}
            g.drawImage(track(t,types.size>1),x,y,size,size);
        }
    }
    function train(path,n,fraction){if(!guideSprites.has(n))guideSprites.set(n,trainSprite(0,n,'classic'));const pos=Math.max(0,Math.min(path.length-1,Math.max(0,fraction)*(path.length-1))),i=Math.min(path.length-2,Math.floor(pos)),a=pt(path[i]),b=pt(path[i+1]),v=pos-i;const x=a[0]+(b[0]-a[0])*v,y=a[1]+(b[1]-a[1])*v;g.save();g.translate(x,y);g.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));g.drawImage(guideSprites.get(n),-19,-13,38,26);g.restore();}
    function stationMark(p,n){if(!guideStations.has(n))guideStations.set(n,station(n));const [x,y]=pt(p);g.drawImage(guideStations.get(n),x-14,y-28,28,28);point([p[0],p[1]],letters[n],fleetColors[n][0]);}
    function bounds(n){return Math.max(0,Math.min(1,n));}
    if(['switch','bonus','mountain','loop','key-loop','cargo-branch'].includes(id)){
        const loop=['loop','key-loop','cargo-branch'].includes(id),trainId=id==='key-loop'?1:0;
        const overrides=loop?{'2,1':step===0?5:1,'4,1':step===2?5:2}:{};
        tracks(loop?[guideDirect,guideVia,guideLoop]:[guideDirect,guideVia],loop?[guideLoop]:step===0?[guideDirect]:[guideVia],overrides);
        stationMark([6,1],trainId);
        if(loop){point([2,1],'3','#c27216');point([4,1],'3','#c27216');if(id==='key-loop')point([3,2],step===2?'✓':'B','#196edd');if(id==='cargo-branch')point([3,2],step===2?'✓':'▤','#ab5835');
            // Split the real loop at the side track: the return switch is
            // changed only after the rear has passed its first traversal.
            const f=step===0?u*4/12:step===1?(4+u*4)/12:(8+u*4)/12;
            train(guideLoop,trainId,id==='cargo-branch'&&step===1?6/12:f);
            if(id==='cargo-branch'&&step===1)label(guideLang(lessonText('Załadunek…','Loading…')),111,151,'#ffde87');
            if(id==='key-loop'&&step===2)label(guideLang(lessonText('MOST B ✓','BRIDGE B ✓')),180,151,'#9bdbff');
        }else{
            if(id!=='switch')point([3,2],step===2?'✓':'★',step===2?'#188349':'#eaa323');
            train(step===0?guideDirect:guideVia,0,step===0?0:step===1?u*.63:.63+u*.37);
            if(id==='mountain'&&step===0)label(guideLang(lessonText('Skrót ✕','Shortcut ✕')),108,151,'#ff987a');
            if(id==='bonus'&&step===2)label('+150',165,151,'#ffde87');
        }
    }else if(id==='signals'){
        const lower=[[0,2],[1,2],[2,2],[3,2],[3,1],[4,1],[5,1],[6,1]];
        tracks([guideDirect,lower],[step===2?lower:guideDirect]);stationMark([6,1],0);
        point([2,1],step===1?'▶':'Ⅱ',step===1?'#168747':'#a82e30');point([2,2],step===2?'▶':'Ⅱ',step===2?'#168747':'#a82e30');
        train(guideDirect,0,step===0?u/3:step===1?.3+u*.7:1);train(lower,1,step===0?u*.27:step===1?.27:.27+u*.73);
        label(guideLang(step===0?lessonText('STOP A / B','STOP A / B'):step===1?lessonText('JEDŹ A','GO A'):lessonText('JEDŹ B','GO B')),100,151,'#ffde87');
    }else if(['multi','three','dispatch'].includes(id)){
        const third=id==='three',active=step===0?guideDirect:step===1?guideDown:third?guideUp:guideDown;
        tracks(third?[guideDirect,guideDown,guideUp]:[guideDirect,guideDown],[active]);stationMark([6,1],0);stationMark([6,2],1);if(third)stationMark([6,0],2);
        if(step===0){train(guideDirect,0,u*.72);train(guideDown,1,0);}
        else if(step===1){train(guideDirect,0,1);train(guideDown,1,id==='dispatch'?0:u);}
        else{train(guideDirect,0,1);train(guideDown,1,third?1:u);if(third)train(guideUp,2,u);}
        if(id==='dispatch')label(step===2?'B ▶ '+guideLang(lessonText('Wyślij','Send')):guideLang(lessonText('B czeka','B waits')),138,151,step===2?'#ffde87':'#d5e5f6');
        else if(step===1)label(guideLang(lessonText('TOR WOLNY','TRACK CLEAR')),94,151,'#8efad0');
    }else if(id==='bridge'){
        tracks([guideDirect,guideLower],[guideDirect,guideLower]);point([2,1],step===0?'C':'✓','#8938cd');const [bx,by]=pt([4,2]);box(g,step===0?'#ab3028':'#1c9b75',bx-18,by+9,36,6);point([4,2],step===0?'✕':'✓',step===0?'#ab3028':'#1c9b75');stationMark([6,1],0);stationMark([6,2],2);train(guideDirect,0,step===0?u*.32:step===1?.4+u*.6:1);train(guideLower,2,step===2?u:0);
    }else{
        const crossing=id==='crossing',cargo=id==='cargo',stationStop=id==='station';
        if(crossing){box(g,'#505866',155,0,25,160);for(let y=0;y<160;y+=12)box(g,'#e3dbb7',166,y,2,6);}
        tracks([guideDirect],[guideDirect],{},crossing);stationMark([6,1],0);
        if(crossing){const [x,y]=pt([3,1]),closed=step===1;
            for(const dy of [-18,18]){box(g,ink,x-11,y+dy-3,6,6);box(g,'#b7c8c9',x-10,y+dy-2,4,4);if(closed){box(g,cream,x-8,y+dy-1,19,3);for(let a=-6;a<10;a+=5)box(g,'#e24838',x+a,y+dy-1,2,3);}else{box(g,cream,x-10,y+dy-8,3,7);box(g,'#e24838',x-10,y+dy-6,3,2);} }
            for(const [dx,dy,col] of [[-5,-31,'#dfad38'],[5,26,'#397fbd']]){const shift=closed?0:step===2?u*12:0;box(g,ink,x+dx-4,y+dy-5+shift,8,11);box(g,col,x+dx-3,y+dy-4+shift,6,9);box(g,'#ace7ee',x+dx-3,y+dy-2+shift,6,3);}
            train(guideDirect,0,step===0?u*.3:step===1?.3+u*.42:.72+u*.28);
            label(guideLang(step===1?lessonText('ZAMKNIĘTE','GATES CLOSED'):lessonText('OTWARTE','GATES OPEN')),93,151,step===1?'#ffce70':'#8efad0');
        }else if(stationStop||cargo){
            const [x,y]=pt([3,1]);box(g,'#b7ac95',x-18,y-25,36,11);box(g,'#ffef9f',x-18,y-15,36,2);
            for(let a=0;a<3;a++)if(cargo){box(g,ink,x-17+a*12,y-24,11,8);box(g,['#bd623a','#e3af49','#428bb2'][a],x-16+a*12,y-23,9,6);}else{box(g,ink,x-15+a*12,y-23,5,7);box(g,'#efd1a1',x-14+a*12,y-25,3,3);box(g,'#22638c',x-14+a*12,y-20,3,4);}
            train(guideDirect,0,step===0?u*.5:step===1?.5:.5+u*.5);if(step===1)label(cargo?'▤':'3 s',151,151,'#ffde87');if(step===2)label('✓',160,151,'#8efad0');
        }else{
            train(guideDirect,0,id==='speed'?bounds(u*[1,2,4][step]):step===1?.5:step===0?u*.5:.5+u*.5);
            label(id==='speed'?['1×','2×','4×'][step]:step===0?'⚒':step===1?'Ⅱ':'▶',148,151,'#ffde87');
        }
    }
}

function loadGame(){
    const sample=typeof location==='undefined'?NaN:Number(location.hash.match(/^#trening-(\d+)$/)?.[1]);
    if(Number.isInteger(sample)&&sample>=1&&sample<=levels.length)startTraining(sample-1);
    else withoutMechanicIntro(()=>{
        const last=playLast();
        if(last?.id==='classic'||(!last&&gameCountry==='pl'&&playClassicStars().length))startClassic(last?.stage??Math.min(playClassicStars().length,19));
        else if(last&&playAvailable(last.id))startCampaign(last.id,Math.min(last.stage,playUnlocked(last.id)));
        else {const next=playResume();startCampaign(next.id,next.stage);}
        showHome();
        if(/^[a-f0-9]{16}$/.test(new URL(location.href).searchParams.get('duel')??''))challengePanel();
    });
}
loadGame();
window.addEventListener('hashchange',loadGame);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&homeVisible())releaseHome()});
requestAnimationFrame(tick);
