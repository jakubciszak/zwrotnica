'use strict';
const game=$('#game'),board=$('#grid'),modal=$('#modal');
const dx=[0,1,0,-1],dy=[-1,0,1,0],flip=d=>(d+2)%4;
const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad=n=>String(n).padStart(2,'0');
let level=0,l,tiles,terrain,mode,moves,hints,remaining,limit,speed,elapsed,stageT=0;
let difficulty='normal',occupied,fleet,issue,culprit,finished,practice=false,tipTimeout,timerIcon='',portrait=false;
let rotated=new Map(),paused=false,focused=0,last=0,stamps=[],effect=0,audio,sound=true;
const storeKey='zwrotnica:1';
try{
    const s=JSON.parse(localStorage.getItem(storeKey));
    if(s&&Array.isArray(s.stars)){
        stamps=s.stars.slice(0,levels.length);
        sound=s.sound!==false;
        if(Object.hasOwn(difficulties,s.difficulty))difficulty=s.difficulty;
        level=Math.min(stamps.length,levels.length-1);
    }
}catch{}
function save(){
    try{localStorage.setItem(storeKey,JSON.stringify({stars:stamps,sound,difficulty}))}catch{}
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
    let s=portrait?'Dotknij toru, by go obrócić. Pierwszy ruch włącza zegar.':'Kliknij tor, aby go obrócić. Pierwszy ruch włącza zegar.';
    if(mode==='count')s='Połącz tory od parowozu do stacji.';
    if(l.sw)s='Żółty rozjazd ma dwa ustawienia. Turkusowe kropki wskazują czynny tor.';
    if(mode==='run')s='Gdy pociąg zjedzie z pola, możesz znów obrócić tor.';
    if(fleet.length>1){
        s='Najpierw ustaw trasę A. Po przejeździe zmień rozjazd dla B.';
        if(fleet.length===3)s='Kolejność przejazdu to A, B i C. Dopasuj litery pociągów i stacji.';
        if(mode==='run')s='Gdy rozjazd zacznie migać, przełącz go dla kolejnego składu.';
    }
    if(mode==='won')s=fleet.length>1?'Wszystkie składy na miejscu!':'Pociąg dotarł do stacji!';
    if(mode==='lost')s=reasonText();
    showMessage(s);
}
function reasonText(){
    if(issue==='station')return 'Pociąg '+letters[culprit]+' wjechał na tor do stacji '+letters[fleet.find(f=>f.route.end===fleet[culprit].next.wrong).id]+'.';
    if(issue==='collision')return 'Pociąg '+letters[culprit]+' wjechał na zajęty tor.';
    return fleet.length===1?'Tory się nie połączyły.':'Brak przejazdu dla pociągu '+letters[culprit]+'.';
}
let zoomed=false;
const view=$('#view'),zoomControl=$('#zoom');
// Retry and difficulty changes reuse the board. The picker and die generate a new one.
function reset(n=level,training=practice,boardData=null){
    zoomed=false;
    practice=training;
    dismiss();
    level=n;
    l=boardData??generateLevel(n);
    const settings=timetable(n,difficulty);
    const name=difficulties[difficulty].name;
    $('#difficulty').dataset.mode=difficulty;
    $('#difficultyName').textContent=name;
    $('#difficulty').setAttribute('aria-label','Poziom trudności: '+name+'. Zmień trudność');
    tiles=Array.from(l.grid,v=>v==='.'?-1:Number(v));
    mode='ready';moves=0;hints=3;remaining=limit=settings.limit;
    speed=settings.speed;
    elapsed=0;stageT=0;effect=0;
    fleet=makeFleet(settings.spacing);occupied=new Map();finished=false;
    culprit=0;issue='';
    $('#moves').hidden=fleet.length>1;
    $('#dispatch').hidden=fleet.length===1;
    $('#queue').innerHTML=fleet.map(f=>'<span id="car'+f.id+'" class="car"></span>').join('');
    $('#levelLabel').textContent=practice?'Trening':'Poziom';
    updateQueue();
    rotated.clear();
    terrain=fixedBoard(l,tiles,n,portrait);
    focused=l.start*l.w;
    lettering($('#num'),pad(n+1),'#fff3d3');
    $('#levels').title='Plansza '+l.w+' × '+l.h+'. Wybierz poziom';
    $('#levels').setAttribute('aria-label','Poziom '+(n+1)+' z 20. '+$('#levels').title);
    updateNumbers();
    layout();defaultTip();action();timer();paint();
}
function retry(){
    reset(level,practice,l);
}
function updateNumbers(){
    lettering($('#score'),String(moves),'#fff3d3');
    $('#moves').setAttribute('aria-label','Liczba ruchów: '+moves);
    $('#left').textContent=hints;
    $('#hint').disabled=hints<1||finished;
    $('#hint').setAttribute('aria-label','Ustaw kolejny tor. Pozostałe podpowiedzi: '+hints);
}
function action(){
    let moving=mode==='run';
    icon($('#go canvas'),moving?'pause':'play');
    lettering($('#goText'),moving?'PAUZA':'ODJAZD',ink);
    $('#go').setAttribute('aria-label',moving?'Pauza':'Odjazd');
    $('#go').title=moving?'Pauza (spacja)':'Wyślij pociąg (spacja)';
    $('#go').disabled=mode==='won'||mode==='lost';
}
function timer(){
    const moving=mode==='run'||mode==='won'||mode==='lost';
    const urgent=!moving&&remaining<=5;
    let n=moving?floor(elapsed):Math.ceil(remaining);
    const value=pad(floor(n/60))+':'+pad(n%60);
    if(timerIcon!==value+moving+urgent){
        timerIcon=value+moving+urgent;
        $('#caption').textContent=moving?'W trasie':'Odjazd za';
        lettering($('#time'),value,urgent?'#ff7851':'#ffce48');
        $('#time').setAttribute('aria-label',value);
        $('#bar').className=moving?'travel':urgent?'urgent':'';
    }
    const ratio=moving?fleet.reduce((sum,f)=>sum+(f.arrived?1:Math.max(0,Math.min(1,(f.pos+.58)/f.total))),0)/fleet.length:remaining/limit;
    $('#bar span').style.width=100*ratio+'%';
}
function layout(){
    const w=innerWidth,h=innerHeight,small=h<=540&&w>h;
    let was=portrait;
    portrait=w/h<.91;
    // Give longer routes more of the screen while keeping controls reachable.
    const density=Math.min(1,(l.w-7)/11);
    let u=Math.min(h/(900+235*density),portrait?w/(555+85*density):w/815,1.42);
    if(small)u=Math.max(.405,u);
    document.documentElement.style.setProperty('--unit',u+'px');
    document.documentElement.style.setProperty('--px',Math.max(2,round(u*3.6))+'px');
    $('header').style.height=Math.max(portrait?38:26,(small?72:95-24*density)*u)+'px';
    const toolsSpace=w<=h?$('#settings').offsetHeight+17*u:0;
    const spare=h-toolsSpace-$('#controls').offsetHeight-$('#hud').offsetHeight-$('header').offsetHeight-$('.tip').offsetHeight-80*u-(portrait?7:18);
    const x=l.w*S,y=l.h*S;
    const fitScale=portrait?Math.min(w*.95/(y+26),spare/(x+148)):Math.min(w*.99/(x+159),spare/(y+26));
    const a=portrait?y:x,b=portrait?x:y;
    const frameW=portrait?26:20,frameH=portrait?148:26;
    const bw=(a+frameW)*fitScale,bh=(b+frameH)*fitScale;
    const allowZoom=fitScale*S<56;
    zoomed=zoomed&&allowZoom;
    zoomControl.hidden=!allowZoom;
    zoomControl.setAttribute('aria-pressed',String(zoomed));
    zoomControl.title=zoomed?'Pokaż całą planszę':'Powiększ planszę';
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
    board.replaceChildren();
    tiles.forEach((v,i)=>{
        if(v<0)return;
        const x=i%l.w,y=floor(i/l.w),cell=document.createElement('button');
        const col=portrait?l.h-1-y:x,row=portrait?x:y;
        cell.style.gridColumn=col+1;cell.style.gridRow=row+1;
        cell.dataset.i=i;
        cell.onclick=e=>{if(e.detail)cell.blur();rotate(i)};
        cell.oncontextmenu=e=>{e.preventDefault();rotate(i,-1)};
        cell.onfocus=()=>{focused=i};
        board.append(cell);
        nameCell(i);
    });
    if(was!==portrait){
        terrain=fixedBoard(l,tiles,level,portrait);
        defaultTip();
    }
}
function setZoom(value){
    zoomed=value;
    layout();
    paint();
    if(zoomed)showMessage('Przeciągnij planszę. Lupa przywraca pełny widok.',2700);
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
    const dir=['góra','prawo','dół','lewo'],a=(tiles[i]+Number(portrait))%4,b=(a+(tiles[i]<4?1:2))%4;
    c.disabled=occupied.has(i);
    c.setAttribute('aria-label','Rząd '+c.style.gridRowStart+', kolumna '+c.style.gridColumnStart+(l.sw?.[i]?'. Rozjazd: ':'. Tor: ')+dir[a]+', '+dir[b]);
}
function rotate(i,sign=1,target=null){
    if(paused||finished||!['ready','count','run'].includes(mode)||occupied.has(i)||tiles[i]<0)return;
    const t=tiles[i];
    let next=t<4?(t+sign+4)%4:9-t;
    if(l.sw?.[i])next=l.sw[i].find(v=>v!==t);
    if(target!==null)next=target;
    tiles[i]=next;
    rotated.set(i,{time:stageT,sign,help:target!==null});
    if(target!==null)hints--;
    nameCell(i);moves++;updateNumbers();
    tone(600,.052,.045,'triangle',0,200);tone(175,.067,.04,'triangle',.04,90);
    if(mode==='ready'){
        mode='count';defaultTip();
    }
    if(!finished&&solved()&&fleet.length===1)showMessage('Trasa gotowa! '+(mode==='count'?'Możesz ruszać.':'Teraz prosto do stacji.'));
    else if(mode==='count'&&solved())showMessage('Tory gotowe. Po przejeździe A przestaw migający rozjazd.');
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
function makeFleet(spacing){
    return l.services.map((s,id)=>({
        id,letter:letters[id],route:s,release:spacing*id,launched:id===0,
        arrived:false,exiting:false,pos:-.58,edge:0,log:[],passed:new Set(),
        next:{i:l.start*l.w,from:3},
        total:1.85+Array.from(s.turns,t=>t<4?PI/4:1).reduce((a,b)=>a+b,0)
    }));
}
function plan(){
    // Prioritise the first train still to use each piece of track.
    const expected=new Map();
    for(const f of fleet){
        if(f.arrived||f.exiting)continue;
        for(let j=0;j<f.route.path.length;j++){
            const i=f.route.path[j];
            if(f.passed.has(i)||expected.has(i))continue;
            expected.set(i,{need:Number(f.route.turns[j]),owner:f.id});
        }
    }
    return expected;
}
function corrections(){
    return [...plan()].filter(([i,goal])=>tiles[i]!==goal.need&&!occupied.has(i));
}
function solved(){return corrections().length===0}
function hint(){
    if(paused||finished||hints<=0)return;
    const fix=corrections()[0];
    if(!fix){
        showMessage(fleet.length>1?'Tory gotowe. Zmieniaj migające rozjazdy po przejeździe.':'Tory są już połączone.',1900);
        return;
    }
    const [i,{need}]=fix;
    rotate(i,1,need);
    tone(750,.2,.04,'sine',.06,955);
}
function depart(){
    if(zoomed)setZoom(false);
    remaining=0;mode='run';whistle();action();defaultTip();timer();updateQueue();
}
function drive(){
    if(paused)return;
    if(mode==='run')pauseGame();else if(mode==='count'||mode==='ready')depart();
}
function incident(f,reason){
    issue=reason;
    culprit=f.id;
    f.pos=f.edge;
    endGame(false);
}
function progress(dt){
    elapsed+=dt;
    for(const f of fleet){
        if(f.arrived||elapsed<f.release)continue;
        if(!f.launched){
            f.launched=true;
            tone(620,.29,.04,'triangle',0,710);
        }
        f.pos+=dt*speed*(.58+Math.min(elapsed-f.release,.84)*.5);
        for(const [i,block] of occupied){
            if(block.train!==f.id||f.pos<block.clearAt)continue;
            occupied.delete(i);
            nameCell(i);
            if(l.sw?.[i]){
                const next=plan().get(i);
                if(next&&tiles[i]!==next.need){
                    tone(865,.15,.046,'sine',0,1010);
                    showMessage('Przełącz rozjazd dla pociągu '+letters[next.owner]+'!',2100);
                }
            }
        }
        while(f.pos>=f.edge&&!f.exiting){
            const {i,from}=f.next,t=tiles[i];
            const a=t%4,b=(a+(t>=4?2:1))%4;
            if(i===-2){
                incident(f,fleet.some(other=>other.route.end===f.next.wrong&&other.exiting)?'collision':'station');return;
            }
            if(occupied.has(i)){
                incident(f,'collision');return;
            }
            if(t<0||t===undefined||(from!==a&&from!==b)){
                incident(f,'gap');return;
            }
            const out=a===from?b:a;
            const length=t>=4?1:PI/4;
            f.log.push({i,from,out,start:f.edge,t,length});
            f.edge+=length;
            f.passed.add(i);
            occupied.set(i,{train:f.id,clearAt:f.edge+.99});
            nameCell(i);
            tone(113,.09,.028,'triangle',0,75);
            tone(93,.078,.024,'triangle',.1,60);
            const x=i%l.w+dx[out],y=floor(i/l.w)+dy[out];
            if(x===l.w&&y===f.route.end){
                f.exiting=true;
            }else if(x===l.w&&fleet.some(other=>other.route.end===y)){
                f.next={i:-2,from:3,wrong:y};
            }else{
                f.next={i:x<0||y<0||x>=l.w||y>=l.h?-1:y*l.w+x,from:flip(out)};
            }
            if(f.exiting&&fleet.every(t=>t.exiting)){
                finished=true;$('#hint').disabled=true;
            }
        }
        if(f.exiting&&f.pos>=f.edge+1.27){
            f.arrived=true;
            f.pos=f.edge+1.27;
            tone(770+f.id*80,.22,.034);
            if(fleet.every(t=>t.arrived)){endGame(true);return}
        }
    }
    updateQueue();timer();
}
function updateQueue(){
    if(fleet.length<2)return;
    for(const f of fleet){
        const e=$('#car'+f.id);
        const status=f.arrived?'done':!f.launched?'waiting':'active';
        const label=f.arrived?'✓':!f.launched?Math.ceil(f.release-elapsed)+'s':'';
        if(e.dataset.state===status+label)continue;
        e.className='car '+status;
        e.dataset.state=status+label;
        e.innerHTML=f.letter+(label?'<small>'+label+'</small>':'');
        e.setAttribute('aria-label','Pociąg '+f.letter+(f.arrived?' na stacji':f.launched?' w trasie':' odjazd po '+label));
    }
}
function advance(dt){
    if(paused)return;
    stageT+=dt;
    if(mode==='count'){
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
            dt-=slice;
        }
    }else if((mode==='won'||mode==='lost')&&stageT-effect>.96)result();
}
function locate(f,d){
    const edge=f.edge,path=f.log;
    if(d<0)return {x:d*S,y:(l.start+.5)*S,angle:0};
    if(f.exiting&&d>=edge)return {x:(l.w+d-edge)*S,y:(f.route.end+.5)*S,angle:0};
    let seg=path.find(s=>s.start+s.length>=d);
    if(!seg){
        if(!path.length)return {x:0,y:(l.start+.5)*S,angle:0};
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
    if(win){
        [392,494,587,784].forEach((f,i)=>tone(f,.38,.07,'triangle',i*.107));
        if(!practice){stamps[level]=Math.max(stamps[level]||0,rating());save()}
    }else{
        tone(155,.48,.06,'sawtooth',0,49);
        tone(80,.4,.1,'triangle',.12,35);
    }
    updateQueue();defaultTip();action();timer();
    $('#hint').disabled=true;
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
    const other=choices[0]===t?choices[1]:choices[0];
    const locked=occupied.has(i);
    const blink=attention&&!locked&&(!quiet&&sin(stageT*10)>0);
    const col=locked?'#a8a6a4':blink?'#fbf8be':'#ffb318';
    box(g,'#834020',x,y,S,S);
    box(g,col,x+1,y+1,S-2,S-2);
    box(g,locked?'#d1b582':'#ffe099',x+3,y+3,S-6,S-6);
    g.globalAlpha=.32;
    g.drawImage(track(other),x,y);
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
    if(attention&&!locked){
        g.strokeStyle=blink?'#fff':'#ff5426';g.lineWidth=3;
        g.strokeRect(x+2,y+2,44,44);
    }
}
const depots=[0,1,2].map(n=>station(n));
const engines=[0,1,2].map(n=>Array.from({length:18},(_,j)=>trainSprite(j*PI/9,n)));
function paint(){
    const g=ctx(game),w=l.w*S,h=l.h*S;
    const ay=(l.start+.5)*S;
    g.clearRect(0,0,game.width,game.height);
    g.save();
    if(portrait){g.translate(h+83,87);g.rotate(PI/2)}
    else g.translate(87,83);
    g.drawImage(terrain,-10,-10);
    const expected=plan();
    for(let i=0;i<tiles.length;i++){
        const t=tiles[i];if(t<0)continue;
        const x=i%l.w*S,y=floor(i/l.w)*S;
        let motion=rotated.get(i),time=motion?stageT-motion.time:10;
        if(l.sw?.[i]){
            const alert=mode==='run'&&fleet.some(f=>f.passed.has(i))&&expected.has(i)&&expected.get(i).need!==t;
            drawPoint(g,x,y,i,t,alert);
        }else if(motion&&time<.12&&!quiet){
            g.save();g.translate(x+half,y+half);
            g.rotate(-motion.sign*(1-time/.12)**2*PI/2);
            g.drawImage(track(t),-half,-half);g.restore();
        }else g.drawImage(track(t,occupied.has(i)),x,y);
        if(time>=1.25&&motion)rotated.delete(i);
        if(time<(motion?.help?1.25:.25)){
            g.strokeStyle=motion.help?'#42be9c':'#fff6b8';g.lineWidth=2;
            g.strokeRect(x+1,y+1,S-2,S-2);
        }
    }
    trestle(g,-73,ay,73);
    for(const f of fleet){
        const by=(f.route.end+.5)*S;
        trestle(g,w,by,72);
        g.save();
        if(portrait){
            g.translate(w+50,by);
            g.rotate(-PI/2);g.drawImage(depots[f.id],-35,-49,66,63);
        }else g.drawImage(depots[f.id],w+5,by-65);
        g.restore();
        if(fleet.length>1){
            if(portrait)badge(g,w+40,by-21,f.id,f.arrived);
            else badge(g,w+40,by-48,f.id,f.arrived);
        }
    }
    signal(g,-14,ay-12,mode==='run'||mode==='won'||solved());
    for(const f of fleet)if(f.launched)drawTrain(g,f);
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
    const moving=mode==='run'&&!quiet&&!f.arrived;
    const frame=moving?(round(position*16)+18)%18:0;
    g.drawImage(engines[f.id][frame],-25,-23+(moving?sin(s*23)>.65?1:0:0),51,34);
    g.restore();
    if(!lost&&!f.arrived){
        for(let i=0;i<6;i++){
            const t=(s*(moving?1.45:.61)+i/6)%1;
            let v=locate(f,position-.447-(moving?t*speed*.67:0));
            let x=v.x+12*cos(v.angle)+19*sin(v.angle)-t*(moving?5:27)+sin(t*12)*2;
            let y=v.y+12*sin(v.angle)-19*cos(v.angle)-t*33;
            g.globalAlpha=1-t*t;
            oval(g,'#d7e4ea',x,y,2+t*5,2+t*5);
            oval(g,'#fffde8',x+1,y-1,1+t*5,1+t*4);
        }
        g.globalAlpha=1;
        if(fleet.length>1&&!f.exiting)badge(g,train.x-12*cos(train.angle),train.y-12*sin(train.angle),f.id);
    }
    if(lost||win){
        const q=locate(f,position);
        if(!quiet)for(let k=0;k<28;k++){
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
    modal.close();paused=false;last=performance.now();
}
function show(title,html,closable=true){
    paused=true;
    $('#close').hidden=!closable;
    $('#content').innerHTML='<h2 id="modalName">'+title+'</h2>'+html;
    modal.showModal();
    modal.scrollTop=0;
    $('#content').querySelectorAll('canvas[data-icon]').forEach(c=>icon(c));
    const first=$('#content button[aria-pressed="true"]')||$('#content button:not(:disabled)');
    if(first)first.focus({preventScroll:true});
}
function choice(id,title,gold=true){
    return '<button class="key '+(gold?'gold':'')+'" id="'+id+'">'+title+'</button>';
}
function chooseDifficulty(){
    const running=mode==='count'||mode==='run';
    const options=Object.entries(difficulties).map(([id,settings])=>{
        const {limit}=timetable(level,id);
        const rate=settings.speed.toLocaleString('pl-PL',{minimumFractionDigits:2});
        const selected=id===difficulty;
        return '<button class="key pace '+(selected?'gold':'')+'" data-pace="'+id+'" aria-pressed="'+selected+'">'+
            '<span>'+settings.name+'</span><span>Start po '+limit+' s</span><strong>×'+rate+'</strong></button>';
    }).join('');
    show('Poziom trudności','<p>Odjazd i prędkość na poziomie '+(level+1)+'</p>'+options+
        '<p>'+(running?'Zmiana trudności rozpocznie tę samą planszę od początku.':'Zegar ruszy po pierwszym obrocie toru.')+'</p>'+
        choice('back','Wróć do gry',false));
    for(const button of modal.querySelectorAll('[data-pace]')){
        button.onclick=()=>{
            if(difficulty===button.dataset.pace){dismiss();return}
            difficulty=button.dataset.pace;
            save();
            retry();
        };
    }
    $('#back').onclick=dismiss;
}
function newBoard(){
    if(mode==='ready'||mode==='lost'||mode==='won'){
        reset();
        return;
    }
    show('Nowa trasa?', '<p>Wylosujesz nowy układ na tym samym poziomie. Bieżąca próba się zakończy.</p>'+
        choice('roll','Losuj trasę')+choice('back','Wróć do gry',false));
    $('#roll').onclick=()=>reset();
    $('#back').onclick=dismiss;
}
function pauseGame(){
    if(paused||mode==='lost'||mode==='won')return;
    show('Pauza','<p>Poziom '+(level+1)+' z 20 · '+difficulties[difficulty].name+'</p>'+choice('continue','Wznów grę')+choice('again','Od początku',false)+choice('browse','Wybierz poziom',false));
    $('#continue').onclick=dismiss;$('#again').onclick=retry;$('#browse').onclick=picker;
}
function picker(){
    let buttons='';
    for(let i=0;i<levels.length;i++){
        const unlocked=i<=stamps.length;
        const size='<span class="size">'+levels[i].w+'×'+levels[i].h+'</span>';
        buttons+='<button class="key '+(level===i?'gold':(stamps[i]?'passed':''))+'" aria-label="Poziom '+(i+1)+(stamps[i]?'. Gwiazdki: '+stamps[i]:'')+'" data-level="'+i+'" '+(unlocked?'':'disabled')+'>'+(unlocked?pad(i+1)+(stamps[i]?'<span class="stars">'+'★'.repeat(stamps[i])+'</span>':''):'<canvas data-icon="lock"></canvas>')+size+'</button>';
    }
    const extras='<div class="practice"><strong>Trening bez zapisu</strong><div><button data-try="4">Rozjazdy</button><button data-try="7">2 pociągi</button><button data-try="13">3 pociągi</button><button data-try="19">Finał</button></div></div>';
    show('Wybierz poziom','<div id="pick">'+buttons+'</div><p>Ukończono '+stamps.length+' z 20 tras</p>'+extras+choice('back','Wróć do gry',false),mode!=='won'&&mode!=='lost');
    $('.practice').onclick=e=>{
        const el=e.target.closest('button');
        if(el)reset(Number(el.dataset.try),true);
    };
    $('#pick').onclick=e=>{
        const el=e.target.closest('button');
        if(el&&!el.disabled)reset(Number(el.dataset.level),false);
    };
    $('#back').onclick=()=>{if(mode==='won'||mode==='lost')result();else dismiss()};
}
function rating(){return 1+Number(hints===3)+Number(hints===3&&moves<=l.m)}
function result(){
    const win=mode==='won',final=win&&level===19&&!practice,ratingNow=rating();
    const stars=[1,2,3].map(n=>'<canvas data-icon="star" class="'+(n>ratingNow?'off':'')+'"></canvas>').join('');
    const stats='<p>Ruchy <strong>'+moves+'</strong> &nbsp; Podpowiedzi <strong>'+(3-hints)+'</strong></p>';
    let body=win?'<div class="starbox" aria-label="Gwiazdki: '+ratingNow+' z 3">'+stars+'</div>'+stats:'<canvas class="art" id="engine"></canvas><p>'+reasonText()+' '+(issue==='gap'?'Sprawdź połączenie przy wykrzykniku.':'Przestaw rozjazd, gdy zwolni go poprzedni skład.')+'</p>';
    if(final)body+='<p>Za Tobą wszystkie trasy!<br>Zdobyte gwiazdki <strong>'+stamps.reduce((s,n)=>s+n,0)+' / 60</strong></p>';
    if(win&&ratingNow<3)body+='<p>Zdobądź 3 gwiazdki w maksymalnie '+l.m+' ruchach bez podpowiedzi.</p>';
    if(practice)body+='<p>Trening nie zmienia wyniku kampanii.</p>';
    const failure=issue==='collision'?'Tor zajęty!':issue==='station'?'Nie ta stacja!':'Koniec toru!';
    show(final?'20 tras za Tobą!':win?(fleet.length===1?'Pociąg na stacji!':'Wszystkie na miejscu!'):failure,body+
        (win&&practice?choice('campaign','Wróć do kampanii'):final?choice('browse','Wybierz poziom'):win?choice('next','Następny poziom'):choice('again','Spróbuj ponownie'))+
        (win?choice('again','Powtórz trasę',false):choice('browse','Wybierz poziom',false))+
        choice('roll','Losuj nową trasę',false),false);
    $('#roll').onclick=newBoard;
    if(!win){
        const c=$('#engine');c.width=60;c.height=40;ctx(c).drawImage(engines[culprit][0],0,0);
    }
    if($('#campaign'))$('#campaign').onclick=()=>reset(Math.min(stamps.length,19),false);
    if($('#next'))$('#next').onclick=()=>reset(level+1);
    if($('#browse'))$('#browse').onclick=picker;
    $('#again').onclick=retry;
}
function help(){
    const row=(n,s)=>'<div class="row"><canvas data-icon="'+n+'"></canvas><p>'+s+'</p></div>';
    show('Jak grać?',row('flag','Połącz tory od parowozu do stacji. Boczne tory mogą zostać niepołączone.')+
        row('hand','<strong>Dotknięcie lub kliknięcie</strong> obraca tor w prawo. Prawy przycisk myszy obraca go w lewo.')+
        row('zoom','Plansza rośnie co poziom. Na małych polach dostępna jest lupa. Po powiększeniu przesuwaj planszę palcem lub myszą. Przy odjeździe znów zobaczysz całą trasę.')+
        row('clock','Pierwszy ruch włącza zegar. Po odliczaniu pociąg ruszy sam. Przycisk <strong>Odjazd</strong> uruchamia go wcześniej.')+
        row('turn','Możesz obracać tory przed i za pociągiem. Poczekaj tylko, aż cały skład zjedzie z pola.')+
        row('restart','Strzałka powtarza tę samą trasę. Kostka losuje nową. Przyciskiem z nazwą trudności zmienisz czas do odjazdu i prędkość.')+
        row('flag','<strong>Od poziomu 5</strong> przełączaj żółte rozjazdy. Dwie turkusowe kropki pokazują, którędy pojedzie pociąg.')+
        row('clock','<strong>Od poziomu 8</strong> jadą dwa składy, a od 14 trzy. Każdy ma własną stację z tą samą literą. Poczekaj, aż pociąg zjedzie z rozjazdu, i przestaw go dla następnego. Na zajęty tor nie wolno wjechać.')+
        row('bulb','Żarówka ustawia pierwszy błędny tor. Masz 3 podpowiedzi na próbę.')+
        row('star','Jedną gwiazdkę daje ukończenie trasy, dwie jazda bez podpowiedzi, a trzy dodatkowo zmieszczenie się w limicie ruchów. Teraz masz na to <strong>'+l.m+'</strong>.')+
        (portrait?'':'<p>Spacja - odjazd lub pauza<br>P - pauza &nbsp; R - od nowa &nbsp; H - podpowiedź</p>')+
        choice('understood','Gram!'));
    $('#understood').onclick=dismiss;
    modal.scrollTop=0;
}
function soundState(){
    icon($('#sound canvas'),sound?'sound':'mute');
    $('#sound').title=(sound?'Wyłącz':'Włącz')+' dźwięk';
    $('#sound').setAttribute('aria-label',$('#sound').title);
}
$('#sound').onclick=()=>{
    sound=!sound;enableAudio();soundState();save();tone(655,.14);
};
$('#help').onclick=help;
$('#levels').onclick=picker;
$('#difficulty').onclick=chooseDifficulty;
$('#shuffle').onclick=newBoard;
$('#go').onclick=drive;
$('#retry').onclick=retry;
$('#hint').onclick=hint;
$('#close').onclick=dismiss;
modal.oncancel=e=>{e.preventDefault();if(!$('#close').hidden)dismiss()};
modal.addEventListener('click',e=>{
    if(e.target!==modal||$('#close').hidden)return;
    const rect=modal.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dismiss();
});
$('#expand').hidden=!document.fullscreenEnabled;
$('#expand').onclick=async()=>{
    try{
        if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
        else await document.exitFullscreen();
    }catch{showMessage('Pełny ekran jest niedostępny w tym oknie.',2600)}
};
document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement;
    icon($('#expand canvas'),full?'shrink':'expand');
    $('#expand').title=full?'Zamknij pełny ekran':'Pełny ekran';
    $('#expand').setAttribute('aria-label',$('#expand').title);
});
document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    enableAudio();
    if(paused){
        if((e.code==='KeyP'||e.code==='Space')&&$('#continue')){e.preventDefault();dismiss()}
        return;
    }
    const a=['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].indexOf(e.code);
    if(a>=0){
        e.preventDefault();
        let d=(a-(portrait?1:0)+4)%4,v=focused;
        for(let k=0;k<Math.max(l.w,l.h);k++){
            const x=(v%l.w+dx[d]+l.w)%l.w,y=(floor(v/l.w)+dy[d]+l.h)%l.h;
            v=y*l.w+x;
            if(tiles[v]!==-1&&!occupied.has(v)){board.querySelector('[data-i="'+v+'"]').focus();break}
        }
        return;
    }
    if(e.code==='Space'&&(!e.target.matches('button:focus-visible')||e.target.id==='go')){e.preventDefault();drive()}
    if(e.code==='KeyP'||e.code==='Escape')pauseGame();
    if(e.code==='KeyR')retry();
    if(e.code==='KeyH')hint();
});
document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&['count','run'].includes(mode))pauseGame();
    last=performance.now();
});
function resize(){landscape();layout();paint()}
window.addEventListener('resize',resize);
function tick(now){
    const dt=Math.max(0,Math.min(.15,(now-last)/1000));
    if(dt>=(mode==='run'||rotated.size>0||effect>0?1/62:1/30)){
        last=now;
        if(!paused){advance(dt);paint()}
    }
    requestAnimationFrame(tick);
}
$('.count').onclick=pauseGame;
drawIcons();soundState();landscape();
function loadGame(){
    const sample=typeof location==='undefined'?NaN:Number(location.hash.match(/^#trening-(\d+)$/)?.[1]);
    if(Number.isInteger(sample)&&sample>=1&&sample<=levels.length)reset(sample-1,true);
    else reset(Math.min(stamps.length,19),false);
}
loadGame();
window.addEventListener('hashchange',loadGame);
requestAnimationFrame(tick);
