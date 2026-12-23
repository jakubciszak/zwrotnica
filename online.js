'use strict';
(() => {
    const API='https://switchyard.srv1201847.hstgr.cloud/api';
    const profileKey='switchyard:online:profile:1', pendingKey='switchyard:online:pending:1';
    const lang=()=>document.documentElement.lang==='en';
    const txt=(pl,en)=>lang()?en:pl;
    function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
    function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
    let profile=read(profileKey,null);
    if(!profile||!/^Rail-[0-9A-F]{12}$/.test(profile.alias)||!/^([0-9a-f]{64})$/.test(profile.token))profile=null;
    let pending=read(pendingKey,[]);if(!Array.isArray(pending))pending=[];
    let current=null,proof=null,dialog,body,busy=false,flushing=null,lastStatus='',volatileProfile=false;
    const status=(pl,en)=>lastStatus=txt(pl,en);
    function configOK(c){return c&&['daily','duel'].includes(c.kind)&&/^([df]):[\w-]+$/.test(c.id)&&Number.isInteger(c.level)&&c.level>=0&&c.level<20&&Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff&&['easy','normal','hard'].includes(c.difficulty);}
    function board(config){
        if(!configOK(config))throw new Error('Invalid challenge');
        let seed=config.seed;
        return generateLevel(config.level,()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    }
    function begin(config){if(!configOK(config)||!profile)throw new Error('Invalid online profile');current={...config};proof={ticks:0,actions:[]};lastStatus='';}
    function leave(){current=null;proof=null;}
    function action(event){if(proof&&proof.actions.length<2049)proof.actions.push({tick:proof.ticks,...event});}
    function tick(){if(proof)proof.ticks++;}
    async function request(path,method='GET',data){
        const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
        try{
            const headers={};if(profile)headers.Authorization='Bearer '+profile.token;
            if(data!==undefined)headers['Content-Type']='application/json';
            const res=await fetch(API+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
            let response;try{response=await res.json()}catch{throw new Error('connection')}
            if(!res.ok)throw Object.assign(new Error(response.error||'connection'),{status:res.status});
            return response;
        }finally{clearTimeout(timeout)}
    }
    function queue(){write(pendingKey,pending);}
    async function flush(){
        if(flushing)return flushing;
        flushing=(async()=>{
            if(!profile)return;
            const owner=profile.token;
            for(const item of [...pending]){
                if(!profile||profile.token!==owner)break;
                if(!item||item.token!==owner||!item.proof){pending=pending.filter(p=>p!==item);queue();continue;}
                try{
                    const response=await request('/v1/results','POST',{id:item.id,proof:item.proof});
                    if(!profile||profile.token!==owner)break;
                    pending=pending.filter(p=>p!==item);queue();
                    status('Wynik zapisany: '+response.result.points+' pkt.','Score submitted: '+response.result.points+' pts.');
                }catch(e){
                    if([400,404,422].includes(e.status)){
                        pending=pending.filter(p=>p!==item);queue();
                        status('Wynik wygasł lub nie można go potwierdzić.','Score expired or could not be verified.');
                        continue;
                    }
                    if(e.status===401){status('Profil wygasł. Utwórz nowy profil w panelu online.','Profile expired. Create a new profile in the online panel.');break;}
                    status('Wynik czeka na połączenie.','Score waiting for a connection.');break;
                }
            }
        })().finally(()=>{flushing=null;});
        return flushing;
    }
    function finish(){
        if(!current||!proof||!profile)return Promise.resolve();
        if(proof.ticks>24000||proof.actions.length>2048){status('Zbyt długa próba rankingowa.','Ranked attempt too long.');proof=null;return Promise.resolve()}
        pending.push({id:current.id,proof,token:profile.token});
        // Bound stored replay size even if the device stays offline.
        pending=pending.slice(-8);queue();proof=null;
        status('Weryfikuję wynik…','Verifying score…');
        return flush();
    }
    function el(name,text,cls){const node=document.createElement(name);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
    function button(label,fn,primary=false){const b=el('button',label,'sw-online-button'+(primary?' sw-online-primary':''));b.type='button';b.onclick=fn;return b;}
    function section(title){const e=el('section');e.append(el('h3',title));body.append(e);return e;}
    function note(value,cls=''){return el('p',value,'sw-online-note '+cls);}
    function header(){body.replaceChildren();body.append(el('h2',txt('Rozgrywka online','Online play')));}
    function close(starting=false){if(dialog?.open)dialog.close();if(!starting)window.SwitchyardGame?.resume();}
    function makeDialog(){
        dialog=el('dialog',undefined,'sw-online-dialog');dialog.id='switchyard-online-dialog';dialog.setAttribute('aria-label',txt('Rozgrywka online','Online play'));
        const x=button('×',()=>close());x.classList.add('sw-online-close');x.setAttribute('aria-label',txt('Zamknij','Close'));
        body=el('div');dialog.append(x,body);document.body.append(dialog);
        dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    }
    function message(e){
        if(e.status===429)return txt('Za dużo prób. Odczekaj chwilę.','Too many requests. Try again shortly.');
        if(e.status===409)return txt('Ten pojedynek ma już dwóch uczestników.','This duel already has two players.');
        if(e.status===404)return txt('Nie ma takiego pojedynku lub zaproszenie wygasło.','Duel not found or invitation expired.');
        if(e.status===401)return txt('Profil wygasł.','Profile expired.');
        return txt('Brak połączenia z serwerem. Kampanie i trening działają bez Internetu.','Server unavailable. Campaigns and practice work offline.');
    }
    function displayError(e){body.prepend(note(message(e),'sw-online-error'));}
    async function work(fn){
        if(busy)return;busy=true;
        try{await fn()}catch(e){displayError(e)}finally{busy=false;}
    }
    function start(config){if(!configOK(config))return;close(true);window.SwitchyardGame?.startChallenge(config);}
    function showOptIn(){
        header();body.append(note(txt('Utwórz losowy pseudonim, aby zapisywać wyniki i grać ze znajomymi. Nie podajesz nazwiska, e-maila ani numeru telefonu. Wyniki dzienne i miesięczne są publiczne dla graczy. Pojedynki są dostępne tylko uczestnikom; kod zaproszenia udostępniasz samodzielnie.','Create a random alias to save scores and challenge friends. No name, email or phone number required. Daily and monthly standings are public to players. Duels are visible to participants only; you share the invitation code yourself.')));
        body.append(note(txt('Profil zapisuje się na tym urządzeniu. Pojedynki wygasają po 30 dniach, wyniki dzienne po 120 dniach. Możesz usunąć profil z panelu.','Your profile is stored on this device. Duels expire after 30 days and daily results after 120 days. Delete your profile in this panel at any time.')));
        body.append(button(txt('Włącz ranking i pojedynki','Enable rankings and duels'),()=>work(async()=>{profile=await request('/v1/players','POST',{});volatileProfile=!write(profileKey,profile);await load();}),true));
        body.append(button(txt('Graj offline','Play offline'),()=>close()));
    }
    function scoreRows(target,rows,season=false){
        if(!rows.length){target.append(note(txt('Jeszcze nie ma wyników.','No scores yet.')));return;}
        const table=el('table');const head=el('thead'),row=el('tr');
        [txt('Miejsce','Rank'),txt('Gracz','Player'),txt('Punkty','Score'),season?txt('Dni','Days'):txt('Ruchy','Moves')].forEach(t=>row.append(el('th',t)));head.append(row);table.append(head);
        const tb=el('tbody');rows.forEach((r,i)=>{const tr=el('tr');if(r.alias===profile?.alias)tr.className='sw-online-own';[i+1,r.alias,r.points,season?r.rounds:r.moves].forEach(v=>tr.append(el('td',String(v))));tb.append(tr);});table.append(tb);target.append(table);
    }
    function share(code,target){
        const field=el('input');field.value=code;field.readOnly=true;field.setAttribute('aria-label',txt('Kod pojedynku','Duel code'));field.onclick=()=>field.select();
        const row=el('div',undefined,'sw-online-actions');row.append(field,button(txt('Kopiuj','Copy'),async()=>{
            try{await navigator.clipboard.writeText(code);copy.textContent=txt('Skopiowano','Copied')}catch{field.focus();field.select();}
        }));const copy=row.lastElementChild;target.append(row);
        const link='https://jakubciszak.github.io/zwrotnica/?duel='+code;
        const shareLink=button(txt('Kopiuj link do zaproszenia','Copy invitation link'),async()=>{try{await navigator.clipboard.writeText(link);shareLink.textContent=txt('Skopiowano link','Link copied')}catch{field.value=link;field.focus();field.select();}});target.append(shareLink);
    }
    function renderDuel(target,duel){
        const cfg=duel.config;if(!configOK(cfg))return;
        const card=el('div',undefined,'sw-online-duel');
        card.append(el('strong',txt('Pojedynek · poziom ','Duel · level ')+(cfg.level+1)+' · '+txt({easy:'łatwy',normal:'normalny',hard:'trudny'}[cfg.difficulty],cfg.difficulty)));
        for(const player of duel.players)card.append(el('div',player.alias+' · '+(player.result?player.result.points+' '+txt('pkt','pts')+' / '+player.result.moves+' '+txt('ruchów','moves'):txt('Jeszcze nie zagrano','Not played yet'))));
        if(duel.players.length===2&&duel.players.every(p=>p.result)){
            const [a,b]=duel.players;
            const compare=(a.result.points-b.result.points)||(b.result.moves-a.result.moves);
            card.append(el('strong',compare===0?txt('Remis','Draw'):txt('Wygrywa: ','Winner: ')+(compare>0?a.alias:b.alias),'sw-online-winner'));
        }else if(duel.players.length===1){card.append(note(txt('Udostępnij kod drugiemu graczowi.','Share the code with the other player.')));share(cfg.code,card);}
        card.append(button(txt('Graj / popraw wynik','Play / improve score'),()=>start(cfg),true));
        if(duel.players.length===2&&duel.players.every(p=>p.result))card.append(button(txt('Rewanż (nowy kod)','Rematch (new code)'),()=>work(async()=>{await request('/v1/duels','POST',{level:cfg.level,difficulty:cfg.difficulty});await load();})));
        target.append(card);
    }
    async function load(){
        header();body.append(note(txt('Ładuję ranking…','Loading rankings…')));
        let daily,duels;
        try{
            await flush();
            [daily,{duels}]=await Promise.all([request('/v1/daily'),request('/v1/duels')]);
        }catch(e){
            header();body.append(note(message(e),'sw-online-error'));
            if(e.status===401)body.append(button(txt('Utwórz nowy profil','Create new profile'),()=>{profile=null;pending=[];write(profileKey,null);queue();leave();window.SwitchyardGame?.exitChallenge?.();showOptIn();}));
            else body.append(button(txt('Połącz ponownie','Reconnect'),()=>work(load),true));
            if(lastStatus)body.append(note(lastStatus));body.append(button(txt('Wróć do gry','Return to game'),()=>close()));return;
        }
        header();body.append(note(txt('Twój pseudonim: ','Your alias: ')+profile.alias));
        if(lastStatus)body.append(note(lastStatus,'sw-online-status'));
        if(volatileProfile)body.append(note(txt('To urządzenie blokuje zapis profilu. Profil będzie dostępny tylko w tej sesji.','This device blocks profile storage. The profile only lasts for this session.'),'sw-online-error'));
        if(pending.length)body.append(note(txt('Wyniki oczekujące: ','Pending scores: ')+pending.length));
        const d=section(txt('Wyzwanie dnia','Daily challenge'));
        d.append(note(daily.date+' UTC · '+txt('plansza ','board ')+(daily.config.level+1)+txt(' · normalny',' · normal')));
        d.append(button(txt('Zagraj wyzwanie dnia','Play daily challenge'),()=>start(daily.config),true));
        if(daily.own)d.append(note(txt('Twój najlepszy wynik: ','Your best score: ')+daily.own.points+' '+txt('pkt','pts')));
        d.append(el('h4',txt('Ranking dnia','Daily standings')));scoreRows(d,daily.rows);
        const s=section(txt('Ranking miesiąca','Monthly standings')+' · '+daily.season);scoreRows(s,daily.standings,true);
        s.append(note(txt('Suma najlepszych wyników każdego dnia w danym miesiącu (UTC). Wyższy wynik wygrywa, przy remisie mniej ruchów.','Sum of daily best scores in the UTC month. Highest score wins; fewer moves breaks ties.')));
        const f=section(txt('Pojedynki ze znajomymi','Friend duels'));
        f.append(note(txt('Ta sama plansza, trudność i zasady. Każdy gra w swoim czasie i może poprawić wynik. Sprawdź rezultat po powrocie do panelu.','Same board, difficulty and rules. Each player plays in their own time and can improve their score. Return here to check the result.')));
        const level=el('select');level.setAttribute('aria-label',txt('Poziom pojedynku','Duel level'));
        for(let i=0;i<20;i++){const o=el('option',txt('Poziom ','Level ')+(i+1));o.value=String(i);level.append(o)}
        level.value='3';const diff=el('select');diff.setAttribute('aria-label',txt('Trudność pojedynku','Duel difficulty'));
        for(const [id,pl] of [['easy','Łatwy'],['normal','Normalny'],['hard','Trudny']]){const o=el('option',txt(pl,id[0].toUpperCase()+id.slice(1)));o.value=id;diff.append(o)}diff.value='normal';
        const setup=el('div',undefined,'sw-online-actions');setup.append(level,diff,button(txt('Nowy pojedynek','New duel'),()=>work(async()=>{await request('/v1/duels','POST',{level:Number(level.value),difficulty:diff.value});await load();}),true));f.append(setup);
        const code=el('input');code.placeholder=txt('Kod zaproszenia','Invitation code');code.maxLength=16;const invited=new URL(location.href).searchParams.get('duel');if(/^[a-f0-9]{16}$/.test(invited??''))code.value=invited;code.autocapitalize='none';code.spellcheck=false;code.setAttribute('aria-label',code.placeholder);
        const join=el('div',undefined,'sw-online-actions');join.append(code,button(txt('Dołącz','Join'),()=>work(async()=>{
            const value=code.value.trim().toLowerCase();if(!/^[a-f0-9]{16}$/.test(value)){f.append(note(txt('Kod ma 16 znaków: cyfry i litery a–f.','Code has 16 characters: digits and a–f.'),'sw-online-error'));return;}
            await request('/v1/duels/'+value+'/join','POST',{});await load();
        })));f.append(join);
        if(!duels.length)f.append(note(txt('Nie masz jeszcze pojedynków.','No duels yet.')));else duels.forEach(duel=>renderDuel(f,duel));
        body.append(button(txt('Odśwież wyniki','Refresh scores'),()=>work(load)));
        body.append(button(txt('Usuń profil online','Delete online profile'),()=>{
            header();body.append(note(txt('Usuwasz swój pseudonim, wyniki rankingowe i pojedynki (również wyniki przeciwników z tych pojedynków). Postępy kampanii pozostaną.','This deletes your alias, ranked scores and duels (including opponents’ scores in those duels). Campaign progress stays intact.')));
            body.append(button(txt('Tak, usuń profil','Yes, delete profile'),()=>work(async()=>{await request('/v1/me','DELETE');profile=null;pending=[];write(profileKey,null);queue();leave();window.SwitchyardGame?.exitChallenge?.();showOptIn();})));body.append(button(txt('Anuluj','Cancel'),()=>work(load),true));
        }));
    }
    function open(){
        if(!dialog)makeDialog();
        if(dialog.open)return;
        window.SwitchyardGame?.pause();dialog.showModal();
        if(!profile)showOptIn();else work(load);
    }
    window.SwitchyardOnline={open,closeIfOpen:()=>{if(!dialog?.open)return false;close();return true;},board,begin,leave,active:()=>current!==null,config:()=>current?{...current}:null,rotate:(i,sign)=>action({i,sign}),depart:()=>action({depart:true}),tick,finish,status:()=>lastStatus};
})();
