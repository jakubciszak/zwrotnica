'use strict';
(() => {
    const API='https://switchyard.srv1201847.hstgr.cloud/api';
    const profileKey='switchyard:online:profile:1', pendingKey='switchyard:online:pending:1';
    const lang=()=>document.documentElement.lang==='en';
    const txt=(pl,en)=>lang()?en:pl;
    function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
    function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
    const restrictionKey='switchyard:online:restriction:1';
    const iosNative=window.SwitchyardIOS===true;
    const familyOnlyPilot=iosNative||window.SwitchyardPlayGamesPilot===true&&location.origin==='https://appassets.androidplatform.net';
    const nativeCopy=value=>iosNative?window.webkit.messageHandlers.inviteCopy.postMessage(value):navigator.clipboard.writeText(value);
    // Adult is a self-declaration for this running page only; no birth date is persisted.
    let ageMode=familyOnlyPilot||read(restrictionKey,false)===true?'restricted':'unknown',heldReturn=null;
    const adult=()=>ageMode==='adult';
    const validProfile=p=>!!p&&/^Rail-[0-9A-F]{12}$/.test(p.alias)&&/^[0-9a-f]{64}$/.test(p.token);
    let profile=familyOnlyPilot?null:read(profileKey,null);
    if(!validProfile(profile))profile=null;
    if(profile&&!validProfile(profile.previousGuest))delete profile.previousGuest;
    let googleFlow=null,googleGeneration=0,nativePort=null;
    const nativeKey='switchyard:online:google-native:1',webKey='switchyard:online:google-web:1';
    const isWeb=location.hostname!=='appassets.androidplatform.net'&&!familyOnlyPilot;
    const secretOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
    // Browser OAuth returns to this exact app path with a short-lived proof in
    // the fragment. The actual poll secret stays inside this tab's session
    // storage. A copied link or a forged callback cannot attach a Google
    // identity to another user's game. No age or bearer token leaves the tab.
    function consumeWebReturn(){
        if(!isWeb||location.pathname==='/coop'||!location.hash.startsWith('#google-return='))return null;
        const proof=location.hash.slice('#google-return='.length);
        let saved=null;
        try{
            history.replaceState(history.state,'',location.pathname+location.search);
            saved=JSON.parse(sessionStorage.getItem(webKey));
            sessionStorage.removeItem(webKey);
        }catch{return null;}
        if(ageMode==='restricted'||!saved||saved.version!==1||!secretOK(saved.pollSecret)||
            !Number.isFinite(saved.expires)||saved.expires<Date.now()||saved.expires>Date.now()+600000||
            typeof saved.separate!=='boolean'||saved.originalToken!==(profile?.token||null)||
            !(proof==='cancelled'||secretOK(proof)))return null;
        // Restore only the origin's own original URL; never accept an external
        // redirect or resume a deep-linked ranked attempt from callback data.
        try{
            const back=new URL(saved.returnPath,location.origin);
            if(back.origin===location.origin&&(back.pathname===location.pathname||
              (location.pathname==='/zwrotnica/'&&back.pathname==='/zwrotnica/index.html'))){
                back.searchParams.delete('duel');
                history.replaceState(history.state,'',back.pathname+back.search);
            }
        }catch{}
        return {...saved,proof};
    }
    const webReturn=consumeWebReturn();
    window.addEventListener('message',event=>{
        if(familyOnlyPilot||location.hostname!=='appassets.androidplatform.net'||event.data!=='switchyard-native-google'||event.ports.length!==1)return;
        if(nativePort)nativePort.close();
        nativePort=event.ports[0];
        nativePort.onmessage=({data})=>{
            if(data==='unavailable'&&googleFlow?.native){clearGoogleFlow();googleNotice(googleError({status:503}));}
            if(typeof data==='string'&&data.startsWith('proof:')&&secretOK(data.slice(6)))nativeReturn(data.slice(6));
        };
        nativePort.postMessage('ready');
    });
    let pending=read(pendingKey,[]);if(!Array.isArray(pending))pending=[];
    let familySession=null,familyActive=false,familyPending=null;
    let coopSession=null,coopTimer=null,coopBusy=false,coopPollBusy=false,coopGeneration=0,coopRevision=0,coopNeedsSync=false,coopDirection=1;
    const coopInviteOrigin='https://zwrotnica.miedzykodem.dev';
    const coopInviteCode=value=>typeof value==='string'&&/^[0-9a-f]{16}$/.test(value);
    const coopInviteURL=code=>coopInviteOrigin+'/coop?code='+code;
    let pendingCoopInvite=null;
    const coopPortrait=matchMedia('(orientation: portrait)');
    let current=null,proof=null,dialog,heading,body,busy=false,flushing=null,lastStatus='',volatileProfile=false;
    const status=(pl,en)=>lastStatus=txt(pl,en);
    const modern=c=>c?.rules===3&&!(c.family&&c.kind==='daily');
    let ticket=null,offered=null,issueNonce=null,raceTimer=null,raceBusy=false,raceGeneration=0;
    function configOK(c){return c&&['daily','duel'].includes(c.kind)&&/^[df][23]?:[\w-]+$/.test(c.id)&&Number(c.id.match(/^[df]([23])?:/)?.[1]||1)===(c.rules??1)&&Number.isInteger(c.level)&&c.level>=0&&c.level<20&&Number.isInteger(c.seed)&&c.seed>=0&&c.seed<=0xffffffff&&['easy','normal','hard'].includes(c.difficulty);}
    function board(config){
        if(!allowedChallenge(config)||!configOK(config))throw new Error('Invalid challenge');
        let seed=config.seed;
        return generateLevel(config.level,()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    }
    function allowedChallenge(c){return c?.family===true?familyActive&&(c.kind==='daily'||familySession?.config.id===c.id):adult()&&!!profile;}
    function begin(config){if(!allowedChallenge(config)||!configOK(config))throw new Error('Invalid online profile');current={...config};proof={ticks:0,actions:[]};lastStatus='';
        ticket=modern(config)?offered:null;offered=null;
        if(modern(config)&&!ticket)throw Error('Missing attempt');
        if(ticket)setRaceStatus(null);
        if(modern(config)&&config.kind==='duel'){raceTimer=setInterval(()=>racePulse(),3000);racePulse();}
    }
    function leave(){current=null;proof=null;ticket=null;clearInterval(raceTimer);raceTimer=null;raceGeneration++;raceBusy=false;const node=document.getElementById('raceStatus');if(node)node.hidden=true;}
    function setRaceStatus(view){
        const node=document.getElementById('raceStatus');if(!node)return;
        node.hidden=!ticket;
        if(!ticket)return;
        const live=view?.duel?.players?.find(p=>p.alias!==profile?.alias)?.live||view?.live?.find((p,i)=>i!==view.seat-1);
        const names={waiting:txt('Czeka','Waiting'),planning:txt('Układa trasę','Planning'),running:txt('W trasie','Running'),paused:txt('Pauza','Paused'),failed:txt('Nieudana próba','Failed attempt'),finished:txt('Na stacji','Finished'),away:txt('Brak aktualizacji','No recent update')};
        node.textContent=(current?.kind==='duel'?txt('Rywal: ','Rival: ')+(live?names[live.phase]||'—':txt('Oczekiwanie','Waiting'))+(Number.isInteger(live?.progress)?' · '+(live.phase==='finished'?'':'~')+live.progress+'%':'')+'  |  ':'')+txt('Nieukończone wcześniejsze próby: ','Earlier unsuccessful attempts: ')+Math.max(0,ticket.failures-(ticket.status==='open'?1:0));
    }
    function resultStatus(result){
        status('Wynik zapisany: '+result.points+' pkt.'+(result.failures? ' Kara: −'+result.penalty+' pkt ('+result.failures+' prób).':''),'Score submitted: '+result.points+' pts.'+(result.failures?' Penalty: −'+result.penalty+' pts ('+result.failures+' attempts).':''));
        const node=document.getElementById('rankedResult');if(node)node.textContent=lastStatus;
    }
    async function racePulse(failed=false){
        if(!ticket||!modern(current)||raceBusy&&!failed)return;
        const snapshot=window.SwitchyardGame?.raceSnapshot?.();
        if(!failed&&(!snapshot?.visible||current.kind!=='duel'||ticket.status!=='open'))return;
        const id=current.id,t= ticket,generation=raceGeneration,phase=failed?'failed':snapshot.phase,progress=failed?0:snapshot.progress;
        if(failed)t.status='failed';
        raceBusy=true;
        try{
            const r=current.family?await familyRequest('/live','POST',{attempt:t.attempt,phase,progress},familySession.token):await request('/v1/attempts/live','POST',{id,attempt:t.attempt,phase,progress});
            if(raceGeneration!==generation||ticket!==t||!current||current.id!==id)return;
            ticket.failures=r.failures;ticket.status=r.status;setRaceStatus(r);
        }catch(e){if(raceGeneration===generation&&ticket===t&&!failed){const node=document.getElementById('raceStatus');if(node&&current?.kind==='duel')node.textContent=txt('Rywal: brak aktualizacji','Rival: no recent update');}}
        finally{if(raceGeneration===generation)raceBusy=false;}
    }
    function action(event){if(proof&&proof.actions.length<2049)proof.actions.push({tick:proof.ticks,...event});}
    function tick(){if(proof)proof.ticks++;}
    async function request(path,method='GET',data,token=profile?.token){
        // Account-backed APIs are reserved for adult mode.
        if(!adult())throw Object.assign(new Error('offline_only'),{status:403});
        if(/^\/v1\/(daily|duels|results|attempts)(?:\/|$)/.test(path))path+='?rules=3';
        return transport(path,method,data,token);
    }
    function familyRequest(path,method='GET',data,token=null){
        if(!familyActive||!['/daily','/create','/join','/room','/result','/attempt','/live','/coop/create','/coop/join','/coop/action','/coop/room'].includes(path))throw Error('offline_only');
        // Explicit null prevents accidental use of the adult profile's token.
        return transport('/v1/family'+path+'?rules=3',method,data,token);
    }
    async function transport(path,method,data,token){
        const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
        try{
            const headers={};if(token)headers.Authorization='Bearer '+token;
            if(data!==undefined)headers['Content-Type']='application/json';
            if(iosNative){
                // Native networking is limited to the anonymous family endpoint allowlist.
                const result=await window.webkit.messageHandlers.familyRequest.postMessage({path,method,body:data===undefined?null:JSON.stringify(data),token:token||null});
                if(!result||!Number.isInteger(result.status)||typeof result.body!=='string')throw Error('connection');
                const response=JSON.parse(result.body);
                if(result.status<200||result.status>=300)throw Object.assign(Error(response.error||'connection'),{status:result.status});
                return response;
            }
            const res=await fetch(API+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
            let response;try{response=await res.json()}catch{throw new Error('connection')}
            if(!res.ok)throw Object.assign(new Error(response.error||'connection'),{status:res.status});
            return response;
        }finally{clearTimeout(timeout)}
    }
    // Cloud backups are opt-in and bound to the verified Google profile, not to
    // a guest alias, a device ID, the driver's name or the local age fields.
    const cloudKey='switchyard:campaign-cloud:1',cloudCountries=['pl','gb','us'];
    let cloudRunning=null,cloudTimer=null,cloudMessage='',cloudConflicts={},googleEntry=false,cloudDirty=false;
    const cloudEnabled=()=>adult()&&profile?.googleSession===true&&read(cloudKey,null)===profile.alias;
    function cloudLabel(){
        const title=document.getElementById('homeGoogleTitle'),hint=document.getElementById('homeGoogleHint');
        if(!title||!hint)return;
        document.getElementById('homeGoogle').hidden=ageMode==='restricted';
        title.textContent=adult()&&profile?.googleSession?txt('Kopia kampanii','Campaign backup'):txt('Zaloguj się przez Google','Sign in with Google');
        hint.textContent=!cloudEnabled()?(adult()&&profile?.googleSession?txt('Włącz kopię postępów','Enable progress backup'):txt('Przenieś postępy na inne urządzenie','Restore progress on another device')):cloudMessage||txt('Kopia zapasowa włączona','Backup enabled');
    }
    function cloudStatus(pl,en){cloudMessage=txt(pl,en);cloudLabel();}
    function localCampaign(country,geometryVersion){try{const raw=JSON.parse(localStorage.getItem(campaignStorageKey(country)));if(raw?.version!==1)return null;const normalized=cloudNormalizeCampaign(country,raw,3,Math.max(raw.geometryVersion||2,geometryVersion||2));if(!validLayoutSeed(raw.layoutSeed)&&!write(campaignStorageKey(country),normalized))throw Error('storage');return normalized;}catch{return null;}}
    const sameSave=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    function archiveKey(country){return 'switchyard:campaign-cloud-recovery:1:'+profile.alias+':'+country;}
    function archive(country,save){
        const entries=read(archiveKey(country),[]);if(!Array.isArray(entries))return false;
        if(entries.some(entry=>sameSave(entry,save)))return true;
        // Do not discard recovery copies silently. The player can restore one
        // without using the cloud; clearing app data removes all local copies.
        if(entries.length>=4)return false;
        return write(archiveKey(country),[...entries,save]);
    }
    function applyCloud(country,save,before){
        if(!sameSave(localCampaign(country,before?.geometryVersion),before))return false;
        if(country===gameCountry&&!window.SwitchyardGame?.cloudSafe?.())return false;
        if(!write(campaignStorageKey(country),save))return false;
        if(country===gameCountry)window.SwitchyardGame?.cloudReload?.();
        return true;
    }
    function cloudSchedule(){
        if(!cloudEnabled())return;
        if(cloudRunning){cloudDirty=true;return;}
        cloudStatus('Oczekujące zmiany','Changes pending');
        clearTimeout(cloudTimer);cloudTimer=setTimeout(()=>cloudSync(),1600);
    }
    async function cloudSync(){
        if(!cloudEnabled())return;
        if(cloudRunning)return cloudRunning;
        cloudDirty=false;
        const owner=profile.token,allowed=()=>cloudEnabled()&&profile?.token===owner;
        cloudStatus('Synchronizuję…','Syncing…');
        cloudRunning=(async()=>{
            let wire=cloudCountries.some(c=>localCampaign(c)?.geometryVersion===3)?5:4,response;
            try{response=await request('/v1/campaigns?format='+wire,'GET',undefined,owner);}
            catch(e){if(wire!==4||e.status!==426)throw e;wire=5;response=await request('/v1/campaigns?format=5','GET',undefined,owner);}
            const {campaigns,format}=response;
            if(format!==wire)throw {status:426};
            const geometry=wire===5?3:2;
            if(!allowed()||!campaigns||typeof campaigns!=='object')return;
            const conflicts={};let deferred=false;
            for(const country of cloudCountries){
                if(!allowed())return;
                const actual=localCampaign(country);if(wire===4&&actual?.geometryVersion===3){deferred=true;cloudDirty=true;continue;}
                const local=localCampaign(country,geometry),entry=campaigns[country];
                if(entry&&(!Number.isSafeInteger(entry.revision)||entry.revision<1||entry.save?.version!==1||!validLayoutSeed(entry.save.layoutSeed)))throw Error('invalid_backup');
                const remote=entry?cloudNormalizeCampaign(country,entry.save,3,geometry):null;
                if(entry&&!sameSave(remote,entry.save))throw Error('invalid_backup');
                if(!local&&!remote)continue;
                const merged=local&&remote?mergeCloudCampaign(country,local,remote):(local||remote);
                if(!merged){conflicts[country]={local,remote,revision:entry.revision,wire};continue;}
                if(!sameSave(merged,remote)){
                    // If we cannot safely apply the merge locally yet, defer
                    // both sides so a running attempt never changes worlds.
                    if(!sameSave(merged,local)&&country===gameCountry&&!window.SwitchyardGame?.cloudSafe?.()){deferred=true;continue;}
                    if(!sameSave(localCampaign(country,geometry),local)){deferred=true;continue;}
                    const result=await request('/v1/campaigns/'+country+'?format='+wire,'POST',{revision:entry?.revision||0,save:merged},owner);
                    if(!allowed())return;
                    if(result.revision!==(entry?.revision||0)+1)throw Error('invalid_revision');
                }
                if(!sameSave(merged,local)&&!applyCloud(country,merged,local)){deferred=true;continue;}
            }
            if(!allowed())return;
            cloudConflicts=conflicts;
            if(Object.keys(conflicts).length)cloudStatus('Dwie wersje zapisu – wybierz','Two saves – choose');
            else if(deferred)cloudStatus('Zsynchronizuję po powrocie do menu','Sync when back in menu');
            else cloudStatus('Kopia aktualna','Backup up to date');
        })().catch(e=>{if(allowed())cloudStatus(e.status===426?'Zaktualizuj aplikację lub serwer, by zsynchronizować kampanię':e.status===409?'Kopia zmieniła się – odśwież':'Kopia czeka na połączenie',e.status===426?'Update the app or server to sync your campaign':e.status===409?'Backup changed – refresh':'Backup waiting for connection');}).finally(()=>{cloudRunning=null;if(cloudDirty)cloudSchedule();});
        return cloudRunning;
    }
    function progressResetReady(){return !cloudRunning&&!busy&&!googleFlow;}
    function progressResetCommitted(){clearTimeout(cloudTimer);cloudTimer=null;cloudDirty=false;cloudConflicts={};cloudMessage='';cloudLabel();}
    function cloudStop(){clearTimeout(cloudTimer);cloudConflicts={};cloudMessage='';try{localStorage.removeItem(cloudKey)}catch{}cloudLabel();}
    async function resolveCloud(country,useCloud){
        const conflict=cloudConflicts[country];if(!cloudEnabled()||!conflict)return;
        if(!window.SwitchyardGame?.cloudSafe?.())throw Error('return_to_menu');
        const owner=profile.token;
        if(!sameSave(localCampaign(country,conflict.local.geometryVersion),conflict.local)){await cloudSync();return;}
        // A conflict choice always preserves the other version locally before
        // touching the selected save. A stale revision can never overwrite it.
        if(!archive(country,useCloud?conflict.local:conflict.remote))throw Error('recovery_storage');
        if(useCloud){
            const latest=await request('/v1/campaigns?format='+conflict.wire,'GET',undefined,owner);
            if(latest.format!==conflict.wire)throw {status:426};
            if(profile?.token!==owner||!cloudEnabled())return;
            const entry=latest.campaigns?.[country];
            if(entry?.revision!==conflict.revision||!sameSave(entry.save,conflict.remote))throw {status:409};
            if(!applyCloud(country,conflict.remote,conflict.local))throw Error('local_changed');
        }else{
            const result=await request('/v1/campaigns/'+country+'?format='+conflict.wire,'POST',{revision:conflict.revision,save:conflict.local},owner);
            if(result.revision!==conflict.revision+1)throw Error('invalid_revision');
        }
        if(profile?.token===owner&&cloudEnabled()){delete cloudConflicts[country];await cloudSync();}
    }
    function renderCloud(target){
        if(!profile?.googleSession)return;
        if(!cloudEnabled()){
            if(read('switchyard:progress-reset:1',null)==='yes')target.append(note(txt('Postępy na urządzeniu zostały zresetowane. Włączenie kopii może przywrócić wcześniejsze postępy z chmury.','Device progress was reset. Enabling backup may restore your earlier cloud progress.')));
            target.append(note(txt('Zapisuj prywatnie na serwerze gry trasy, gwiazdki, punkty i warsztat, aby odzyskać je na innym urządzeniu po zalogowaniu przez Google. Imię i wygląd maszynisty pozostają lokalne.','Privately back up routes, stars, points and workshop purchases to the game server to restore them on another device after Google sign-in. Driver name and appearance stay local.')));
            target.append(button(txt('Włącz kopię kampanii','Enable campaign backup'),()=>work(async()=>{if(!write(cloudKey,profile.alias))throw Error('storage');await cloudSync();await load();}),true));return;
        }
        target.append(note(cloudMessage||txt('Kopia zapasowa włączona','Backup enabled'),'sw-online-status'));
        target.append(button(txt('Synchronizuj teraz','Sync now'),()=>work(async()=>{await cloudSync();await load();})));
        target.append(button(txt('Wstrzymaj synchronizację','Pause backup'),()=>work(async()=>{cloudStop();await load();})));
        for(const [country,entry] of Object.entries(cloudConflicts)){
            const card=el('div',undefined,'sw-online-duel');
            card.append(el('strong',txt('Dwa różne zapisy: ','Two different saves: ')+country.toUpperCase()));
            const completed=save=>Object.values(save.routes).reduce((n,r)=>n+r.length,0);
            card.append(note(txt('Urządzenie: ','Device: ')+completed(entry.local)+' · '+txt('Chmura: ','Cloud: ')+completed(entry.remote)+' '+txt('tras','routes')));
            card.append(note(txt('Wersje nie zostały połączone. Wybranie jednej zachowa drugą w lokalnej kopii odzyskiwania.','Neither save has been overwritten. Selecting one keeps the other in local recovery storage.')));
            card.append(button(txt('Użyj kopii z chmury','Use cloud save'),()=>work(async()=>{await resolveCloud(country,true);await load();})));
            card.append(button(txt('Zachowaj wersję z urządzenia w chmurze','Keep device save in cloud'),()=>work(async()=>{await resolveCloud(country,false);await load();})));
            target.append(card);
        }
        for(const country of cloudCountries){
            const copies=read(archiveKey(country),[]);
            if(!Array.isArray(copies))continue;
            copies.forEach((save,i)=>target.append(button(txt('Przywróć kopię lokalną ','Restore local recovery copy ')+country.toUpperCase()+' #'+(i+1),()=>work(async()=>{
                if(!cloudEnabled())return;
                if(!window.SwitchyardGame?.cloudSafe?.())throw Error('return_to_menu');
                const current=localCampaign(country),copies=read(archiveKey(country),[]);
                if(!copies[i]||!sameSave(copies[i],save))return;
                // Swap with the current device save (rather than discarding it).
                const next=copies.filter((_,k)=>k!==i);if(current&&!next.some(x=>sameSave(x,current)))next.push(current);
                if(!write(archiveKey(country),next))throw Error('recovery_storage');
                if(!applyCloud(country,save,current)){write(archiveKey(country),copies);throw Error('local_changed');}
                await cloudSync();await load();
            }))));
        }
    }

    function queue(){write(pendingKey,pending);}
    async function flush(){
        if(!adult())return;
        if(flushing)return flushing;
        flushing=(async()=>{
            if(!profile)return;
            const owner=profile.token;
            for(const item of [...pending]){
                if(!profile||profile.token!==owner)break;
                if(!item||!item.proof){pending=pending.filter(p=>p!==item);queue();continue;}
                if(item.token!==owner)continue;
                try{
                    const response=await request('/v1/results','POST',{id:item.id,proof:item.proof,...(item.attempt?{attempt:item.attempt}:{})});
                    if(!profile||profile.token!==owner)break;
                    pending=pending.filter(p=>p!==item);queue();
                    if(ticket?.attempt&&ticket.attempt===item.attempt){ticket.status='won';ticket.failures=response.result.failures;setRaceStatus(null);}resultStatus(response.result);
                }catch(e){
                    if([400,404,409,422].includes(e.status)){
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
    function finish(won=true){
        if(!won){proof=null;if(ticket){status('Nieudana próba: −100 pkt do wyniku rankingowego.','Failed attempt: −100 pts to ranked score.');racePulse(true);}return Promise.resolve();}
        if(current?.family===true&&allowedChallenge(current)&&proof){
            if(current.kind==='daily'){status('Wynik tylko na tym urządzeniu.','Score stays on this device.');proof=null;return Promise.resolve();}
            if(proof.ticks>24000||proof.actions.length>2048){status('Zbyt długa próba.','Attempt too long.');proof=null;return Promise.resolve();}
            familyPending={token:familySession.token,proof,...(ticket?{attempt:ticket.attempt}:{})};proof=null;
            status('Weryfikuję wynik…','Verifying score…');return submitFamily();
        }
        if(!adult()||!current||!proof||!profile)return Promise.resolve();
        if(proof.ticks>24000||proof.actions.length>2048){status('Zbyt długa próba rankingowa.','Ranked attempt too long.');proof=null;return Promise.resolve()}
        pending.push({id:current.id,proof,token:profile.token,...(ticket?{attempt:ticket.attempt}:{})});
        // Bound stored replay size even if the device stays offline.
        pending=[...pending.filter(p=>p?.token!==profile.token),...pending.filter(p=>p?.token===profile.token).slice(-8)].slice(-16);queue();proof=null;
        status('Weryfikuję wynik…','Verifying score…');
        return flush();
    }
    function el(name,text,cls){const node=document.createElement(name);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
    function button(label,fn,primary=false){const b=el('button',label,'sw-online-button'+(primary?' sw-online-primary':''));b.type='button';b.onclick=fn;return b;}
    function section(title){const e=el('section');e.append(el('h3',title));body.append(e);return e;}
    function note(value,cls=''){return el('p',value,'sw-online-note '+cls);}
    function header(title=txt('Rozgrywka online','Online play')){
        stopCoop();dialog.classList.remove('sw-family-lobby','sw-online-entry','sw-ranking-lobby','sw-coop-setup','sw-coop-room');body.replaceChildren();heading.textContent=title;dialog.scrollTop=0;
    }
    // Miniature station sign art uses the game's own pixel locomotives,
    // scenery and rail sprites; it identifies modes without generic icons.
    function modeArt(kind){
        const c=make(88,54),g=ctx(c);c.className='sw-mode-art';c.setAttribute('aria-hidden','true');
        box(g,'#263b50',0,0,88,54);box(g,'#78a5b8',2,2,84,29);box(g,'#9fb16b',2,31,84,21);
        const rail=(y)=>{for(let x=2;x<86;x+=8)box(g,'#885f40',x,y,5,9);box(g,'#e1cf9d',2,y+2,84,2);box(g,'#e1cf9d',2,y+6,84,2);};
        if(kind==='duel'){
            rail(21);rail(42);g.drawImage(trainSprite(0,0),3,5,43,29);g.drawImage(trainSprite(0,1),44,25,40,27);
            box(g,'#303a4b',64,4,19,14);box(g,'#e5ac50',67,7,5,8);box(g,'#74bee4',75,7,5,8);
        }else if(kind==='coop'){
            for(let i=0;i<3;i++){box(g,'#c7a86f',3+i*27,12,25,35);g.drawImage(track(i===1?0:5),3+i*27,16,25,25);}
            box(g,'#57d2ff',3,45,38,5);box(g,'#ffcf52',43,45,42,5);
            g.drawImage(trainSprite(0,0),4,5,42,28);g.drawImage(trainSprite(0,1),42,20,42,28);
        }else{
            rail(36);g.drawImage(trainSprite(0,0),2,17,50,33);
            bevel(g,55,5,28,29,'#ffe7b0','#fff3d4','#c59b63','#243447',2);box(g,'#a6493c',57,7,24,7);
            for(let y=17;y<30;y+=5)for(let x=60;x<79;x+=6)box(g,'#718b8d',x,y,3,3);
            box(g,'#d7a24d',72,22,5,5);
        }
        box(g,'#1c2a3a',0,0,88,1);box(g,'#1c2a3a',0,53,88,1);return c;
    }
    function modeHeading(kind,title,description){
        const row=el('div',undefined,'sw-mode-heading'),copy=el('div',undefined,'sw-mode-copy');
        copy.append(el('h3',title));if(description)copy.append(note(description));
        row.append(modeArt(kind),copy);return row;
    }
    function modeCard(kind,title,description,tag='article'){
        const card=el(tag,undefined,'sw-mode-card sw-mode-'+kind);card.append(modeHeading(kind,title,description));return card;
    }
    function roomForm(title,fields,cls){
        const panel=el('div',undefined,'sw-room-form '+cls);panel.append(el('h4',title),fields);return panel;
    }
    function roomSelects(row,level,diff){
        const labels=[[level,txt('Plansza','Board')],[diff,txt('Trudność','Difficulty')]];
        labels.forEach(([input,label])=>{const wrapper=el('label',label,'sw-room-field');input.replaceWith(wrapper);wrapper.append(input);});
        row.classList.add('sw-create-fields');
    }
    function roomJoin(row){row.classList.add('sw-join-fields');}
    function actionFooter(){
        const footer=el('div',undefined,'sw-lobby-footer');body.append(footer);return footer;
    }
    function clearGoogleFlow(){googleGeneration++;googleFlow=null;heldReturn=null;try{localStorage.removeItem(nativeKey)}catch{}try{if(isWeb)sessionStorage.removeItem(webKey)}catch{}}
    function close(starting=false){stopCoop();googleEntry=false;body?.querySelectorAll('.sw-age-fields input').forEach(input=>input.value='');clearGoogleFlow();if(dialog?.open)dialog.close();if(!starting)window.SwitchyardGame?.resume();}
    function makeDialog(){
        dialog=el('dialog',undefined,'sw-online-dialog');dialog.id='switchyard-online-dialog';dialog.setAttribute('aria-labelledby','sw-online-title');
        const x=button('×',()=>close());x.classList.add('sw-online-close');x.setAttribute('aria-label',txt('Zamknij','Close'));
        const bar=el('div',undefined,'sw-online-heading');heading=el('h2',txt('Rozgrywka online','Online play'));heading.id='sw-online-title';bar.append(heading,x);
        body=el('div');dialog.append(bar,body);document.body.append(dialog);
        dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    }
    function message(e){
        if(e.message==='pending_result')return txt('Najpierw potwierdź oczekujący wynik. Połącz się i spróbuj ponownie.','Verify the pending result first. Reconnect and try again.');
        if(e.message==='return_to_menu')return txt('Wróć do menu głównego, aby wybrać zapis.','Return to the main menu to choose a save.');
        if(e.message==='recovery_storage')return txt('Nie udało się zachować drugiego zapisu lokalnie. Żaden zapis nie został nadpisany.','Could not save the second version locally. Neither save was overwritten.');
        if(e.message==='local_changed'||e.message==='campaign_conflict')return txt('Zapis zmienił się. Odśwież i spróbuj ponownie.','The save changed. Refresh and retry.');
        if(e.status===426||e.message==='scoring_update_required')return txt('Zaktualizuj Zwrotnicę, aby dołączyć do pojedynku z nową punktacją.','Update Switchyard to join a duel using the new scoring rules.');
        if(e.status===429)return txt('Za dużo prób. Odczekaj chwilę.','Too many requests. Try again shortly.');
        if(e.message==='stale_attempt')return txt('Ta próba nie jest już aktualna. Rozpocznij nową.','This attempt is no longer current. Start a new one.');
        if(e.status===409)return txt('Ten pojedynek ma już dwóch uczestników.','This duel already has two players.');
        if(e.status===404)return txt('Nie ma takiego pojedynku lub zaproszenie wygasło.','Duel not found or invitation expired.');
        if(e.status===401)return txt('Profil wygasł.','Profile expired.');
        return txt('Brak połączenia z serwerem. Kampanie i trening działają bez Internetu.','Server unavailable. Campaigns and practice work offline.');
    }
    function displayError(e){body.prepend(note(message(e),'sw-online-error'));}
    async function work(fn){
        if(busy)return;busy=true;
        try{await fn()}catch(e){displayError(e)}finally{busy=false;if(pendingCoopInvite){const code=pendingCoopInvite;pendingCoopInvite=null;receiveCoopInvite(code);}}
    }
    async function reserve(config){
        if(!modern(config))return;
        if(config.family){await submitFamily();if(familyPending)throw Error('pending_result');}
        else {await flush();if(pending.some(p=>p.id===config.id&&p.token===profile?.token))throw Error('pending_result');}
        const owner=config.family?familySession?.token:profile?.token;
        if(issueNonce?.id!==config.id||issueNonce?.owner!==owner)issueNonce={id:config.id,owner,value:Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')};
        const attempt=issueNonce.value;
        const r=config.family?await familyRequest('/attempt','POST',{attempt},familySession.token):await request('/v1/attempts','POST',{id:config.id,attempt});
        if((config.family?familySession?.token:profile?.token)!==owner||!allowedChallenge(config))throw Error('offline_only');
        if(r.attempt!==attempt||r.status!=='open'||!Number.isInteger(r.failures))throw Error('invalid_attempt');
        issueNonce=null;offered={attempt,status:r.status,failures:r.failures};
    }
    async function launch(config){if(!allowedChallenge(config)||!configOK(config))return;await reserve(config);if(!dialog?.open||!allowedChallenge(config)){offered=null;return;}close(true);window.SwitchyardGame?.startChallenge(config);}
    function start(config){return work(()=>launch(config));}
    async function restart(){
        if(busy||!modern(current))return;
        busy=true;const config={...current};window.SwitchyardGame?.pause();
        try{await reserve(config);window.SwitchyardGame?.startChallenge(config);}
        catch(e){window.SwitchyardGame?.onlineError?.(message(e));}
        finally{busy=false;}
    }
    function showOptIn(){
        if(!adult()){showAccess();return;}
        header();body.append(note(txt('Utwórz losowy pseudonim, aby zapisywać wyniki i grać ze znajomymi. Nie podajesz nazwiska, e-maila ani numeru telefonu. Wyniki dzienne i miesięczne są publiczne dla graczy. Pojedynki są dostępne tylko uczestnikom; kod zaproszenia udostępniasz samodzielnie.','Create a random alias to save scores and challenge friends. No name, email or phone number required. Daily and monthly standings are public to players. Duels are visible to participants only; you share the invitation code yourself.')));
        body.append(note(txt('Profil zapisuje się na tym urządzeniu. Pojedynki wygasają po 30 dniach, wyniki dzienne po 120 dniach. Możesz usunąć profil z panelu.','Your profile is stored on this device. Duels expire after 30 days and daily results after 120 days. Delete your profile in this panel at any time.')));
        body.append(button(txt('Graj bez konta – tryb rodzinny','Play without an account – family mode'),showFamilyIntro,true));
        body.append(googleButton());
        body.append(button(txt('Włącz ranking i pojedynki','Enable rankings and duels'),()=>work(async()=>{profile=await request('/v1/players','POST',{});volatileProfile=!write(profileKey,profile);await load();}),true));
        body.append(button(txt('Graj offline','Play offline'),()=>close()));
    }
    function googleButton(){
        const b=button(nativePort?txt('Kontynuuj przez Google','Continue with Google'):(profile?txt('Połącz z Google','Link Google account'):txt('Zaloguj się przez Google','Sign in with Google')),()=>work(()=>googleStart(false)));
        b.classList.add('sw-google-button');const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');svg.classList.add('sw-google-brand');
        // Google's four-color G, separate from the button text.
        for(const [color,d] of [
            ['#4285F4','M43.61 24.46c0-1.36-.12-2.67-.34-3.93H24v7.43h11.02a9.42 9.42 0 0 1-4.09 6.18v5.14h6.62c3.87-3.57 6.06-8.83 6.06-14.82z'],
            ['#34A853','M24 44c5.51 0 10.13-1.83 13.51-4.72l-6.62-5.14c-1.83 1.23-4.17 1.96-6.89 1.96-5.32 0-9.83-3.6-11.45-8.44H5.72v5.3A20 20 0 0 0 24 44z'],
            ['#FBBC05','M12.55 27.66a12.02 12.02 0 0 1 0-7.32v-5.3H5.72a20 20 0 0 0 0 17.92l6.83-5.3z'],
            ['#EA4335','M24 11.9c3 0 5.69 1.03 7.81 3.06l5.86-5.85A19.63 19.63 0 0 0 24 4 20 20 0 0 0 5.72 15.04l6.83 5.3C14.17 15.5 18.68 11.9 24 11.9z']]){
            const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('fill',color);path.setAttribute('d',d);svg.append(path);
        }b.prepend(svg);return b;
    }
    function googleLaunchURL(value){
        try{
            const url=new URL(value);
            return url.origin===new URL(API).origin&&!url.username&&!url.password&&!url.hash&&url.pathname==='/api/v1/auth/google/browser'&&/^\?launch=[A-Za-z0-9_-]{43}$/.test(url.search)?url.href:null;
        }catch{return null;}
    }
    function googleError(e){
        if(e.status===429)return txt('Za dużo prób. Odczekaj chwilę.','Too many attempts. Please wait.');
        if(e.status===410)return txt('Logowanie wygasło. Rozpocznij ponownie.','Sign-in expired. Start again.');
        if(e.status===404||e.status===503)return txt('Logowanie Google jest chwilowo niedostępne. Nadal możesz grać jako gość.','Google sign-in is currently unavailable. You can still play as a guest.');
        if(e.status===401)return txt('Profil gościa wygasł. Zachowano lokalne dane; możesz wrócić i wybrać nowy profil.','The guest profile expired. Local data was kept; go back to choose a new profile.');
        return txt('Logowanie nie powiodło się. Spróbuj ponownie; profil nie został zmieniony.','Sign-in failed. Try again; your profile was not changed.');
    }
    function googleBack(){clearGoogleFlow();if(profile)load();else showOptIn();}
    function googleNotice(messageText){
        header();body.append(note(messageText,'sw-online-error'));
        body.append(button(txt('Spróbuj ponownie','Try again'),()=>work(()=>googleStart(false)),true));
        if(nativePort)body.append(button(txt('Zapasowe logowanie w przeglądarce','Backup browser sign-in'),()=>work(()=>googleStart(false,true))));
        body.append(button(txt('Wróć','Back'),googleBack));
    }
    async function googleStart(separate,browserFallback=false){
        if(!adult()){showAccess();return;}
        clearGoogleFlow();const generation=googleGeneration,original=profile;
        header();
        body.append(note(txt('Google służy wyłącznie do uwierzytelnienia profilu online. Gra nie prosi o e-mail, nazwisko ani dostęp do plików. Kopie kampanii są opcjonalne. Imię i wygląd maszynisty pozostają na tym urządzeniu.','Google only authenticates your online profile. The game does not request your email, name or file access. Campaign backups are optional. Driver name and appearance stay on this device.')));
        body.append(button(txt('Anuluj','Cancel'),googleBack));
        try{
            const available=await request('/v1/auth/google/enabled','GET',undefined,null);
            if(generation!==googleGeneration||!dialog.open)return;
            if(available.enabled!==true)throw {status:503};
            const native=!!nativePort&&!browserFallback,web=isWeb&&!browserFallback;
            const data=await request('/v1/auth/google/'+(native?'native-start':web?'web-start':'start'),'POST',{},separate?null:original?.token||null);
            if(generation!==googleGeneration||!dialog.open)return;
            const url=googleLaunchURL(data.browserUrl);
            if(!url||(!native&&!web&&(typeof data.verificationCode!=='string'||!/^\d{6}$/.test(data.verificationCode)))||!secretOK(data.pollSecret)||!Number.isInteger(data.expiresIn)||data.expiresIn<1||data.expiresIn>600)throw Error('invalid_google_flow');
            googleFlow={url,code:data.verificationCode,pollSecret:data.pollSecret,expires:Date.now()+1000*data.expiresIn,original,separate,generation,opened:false,native,web};
            if(web){
                const pending={version:1,pollSecret:googleFlow.pollSecret,expires:googleFlow.expires,originalToken:original?.token||null,separate,returnPath:location.pathname+location.search};
                try{sessionStorage.setItem(webKey,JSON.stringify(pending));if(sessionStorage.getItem(webKey)!==JSON.stringify(pending))throw Error('storage');}
                catch{clearGoogleFlow();googleNotice(txt('Przeglądarka nie pozwala zapisać jednorazowej sesji logowania. Włącz pamięć sesji lub użyj innej karty przeglądarki.','Your browser cannot store a one-time sign-in session. Enable session storage or use another browser tab.'));return;}
                googleFlow.opened=true;
                header();body.append(note(txt('Przekierowuję do Google…','Redirecting to Google…'),'sw-online-status'));
                body.append(button(txt('Anuluj','Cancel'),googleBack));
                location.assign(url);
            }else if(native){
                googleFlow.opened=true;
                write(nativeKey,{pollSecret:googleFlow.pollSecret,expires:googleFlow.expires,originalToken:original?.token||null,separate});
                header();body.append(note(txt('Wybierz konto Google w przeglądarce. Gra wróci automatycznie po potwierdzeniu.','Choose your Google account in the browser. The game returns automatically after confirmation.')));
                body.append(button(txt('Anuluj','Cancel'),googleBack));
                body.append(button(txt('Nie wróciło do gry? Użyj zapasowego logowania w przeglądarce','Did not return to the game? Use backup browser sign-in'),()=>work(()=>googleStart(separate,true))));
                nativePort.postMessage('launch:'+url);
            }else showGoogleCode();
        }catch(e){if(generation===googleGeneration&&dialog.open)googleNotice(googleError(e));}
    }
    function showGoogleCode(){
        const flow=googleFlow;if(!flow)return;
        header();
        body.append(el('h3',txt('Logowanie przez Google','Google sign-in')));
        body.append(note(txt('Google potwierdza tylko tożsamość konta online. Nie prosimy o e-mail, nazwisko ani dostęp do plików.','Google only verifies the online account identity. We do not request email, name or file access.')));
        body.append(note(txt('Otwórz przeglądarkę przyciskiem poniżej. Wpisz ten kod wyłącznie na stronie Switchyard, potem wybierz konto Google. Wróć do gry i naciśnij „Sprawdź logowanie”.','Open your browser using the button below. Enter this code only on the Switchyard page, then choose your Google account. Return to the game and press “Check sign-in”.')));
        const code=el('strong',flow.code,'sw-google-code');code.setAttribute('aria-label',txt('Kod weryfikacyjny','Verification code'));body.append(code);
        body.append(note(txt('Nie udostępniaj kodu innym osobom. Kod jest jednorazowy. Profil i jego wyniki zmienią się dopiero po zakończeniu logowania.','Do not share this one-time code with anyone. Your profile and scores will not change until sign-in finishes.')));
        const link=el('a',txt('Otwórz logowanie w przeglądarce','Open sign-in in browser'),'sw-online-button sw-online-primary sw-google-link');
        link.href=flow.url;link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
        // Native WebView receives only a clicked, same-window trusted launch link.
        // On the web, keep the game's tab open while the external browser flow runs.
        if(location.hostname!=='appassets.androidplatform.net')link.target='_blank';
        const check=button(txt('Sprawdź logowanie','Check sign-in'),()=>work(googleFinish),true);
        check.disabled=!flow.opened;
        link.onclick=e=>{if(googleFlow!==flow||flow.opened||Date.now()>flow.expires){e.preventDefault();return;}flow.opened=true;check.disabled=false;link.setAttribute('aria-disabled','true');};
        body.append(link,check,button(txt('Anuluj','Cancel'),googleBack));
    }
    function nativeReturn(proof){
        if(!adult()){
            // A cold Android WebView has no age declaration. Do not send proof,
            // token or any data while waiting; only the active user can open the local age screen.
            if(ageMode==='unknown'){
                const saved=read(nativeKey,null);
                if(saved&&secretOK(saved.pollSecret)&&Number.isFinite(saved.expires)&&saved.expires>=Date.now()&&saved.originalToken===(profile?.token||null))heldReturn=proof;
            }else clearGoogleFlow();
            return;
        }
        // Android may recreate the Activity while Google is open. Resume only a
        // pending, unexpired attempt belonging to the very same local profile.
        if(busy){setTimeout(()=>nativeReturn(proof),100);return;}
        if(!googleFlow){
            const saved=read(nativeKey,null);
            if(!saved||!secretOK(saved.pollSecret)||!Number.isFinite(saved.expires)||saved.expires<Date.now()||saved.originalToken!==(profile?.token||null)||typeof saved.separate!=='boolean')return;
            googleFlow={...saved,original:profile,opened:true,native:true,generation:googleGeneration};
            if(!dialog)makeDialog();if(!dialog.open){window.SwitchyardGame?.pause();dialog.showModal();}header();
        }
        if(!googleFlow.native||!dialog?.open)return;
        googleFlow.returnProof=proof;
        work(googleFinish);
    }
    function webProfileUnchanged(flow){
        if(!flow.web)return true;
        const actual=read(profileKey,null);
        return read(restrictionKey,false)!==true&&(validProfile(actual)?actual.token:null)===(flow.original?.token||null);
    }
    async function googleFinish(){
        if(!adult())return;
        const flow=googleFlow;if(!flow||!flow.opened||!dialog.open)return;
        try{
            if(!webProfileUnchanged(flow))throw Error('local_changed');
            if(Date.now()>flow.expires)throw {status:410};
            const done=await request('/v1/auth/google/finish','POST',{pollSecret:flow.pollSecret,...(flow.native||flow.web?{proof:flow.returnProof}:{})},null);
            if(googleFlow!==flow||!dialog.open)return;
            if(done.status==='pending'){if(flow.web)throw Error('invalid_google_callback');body.querySelector('.sw-google-pending')?.remove();body.prepend(note(txt('Oczekiwanie na potwierdzenie w przeglądarce.','Waiting for confirmation in browser.'),'sw-online-status sw-google-pending'));return;}
            if(done.status!=='complete'||!validProfile(done)||done.googleLinked!==true||typeof done.retainedGuest!=='boolean'||(flow.original&&!flow.separate&&(!done.retainedGuest||done.alias!==flow.original.alias)))throw Error('invalid_google_profile');
            // A linked guest keeps the same server identity and can safely replay queued results.
            // A distinct account never receives the prior guest's results or credential.
            if(flushing)await flushing;
            if(googleFlow!==flow||!dialog.open)return;
            if(!webProfileUnchanged(flow))throw Error('local_changed');
            if(done.retainedGuest&&flow.original&&!flow.separate)pending=pending.map(item=>item?.token===flow.original.token?{...item,token:done.token}:item);
            const previousGuest=flow.separate&&flow.original?{token:flow.original.token,alias:flow.original.alias}:null;
            if(read(cloudKey,null)!==done.alias)cloudStop();
            profile={token:done.token,alias:done.alias,googleLinked:true,googleSession:true,...(previousGuest?{previousGuest}:{})};
            volatileProfile=!write(profileKey,profile);queue();
            if(flow.separate){leave();window.SwitchyardGame?.exitChallenge?.();}
            clearGoogleFlow();
            status('Zalogowano przez Google.','Signed in with Google.');cloudLabel();
            await load();
        }catch(e){
            if(googleFlow!==flow||!dialog.open)return;
            if(e.status===429){body.prepend(note(googleError(e),'sw-online-error'));return;}
            // Android can receive an unsolicited explicit intent. A mismatched proof
            // must not destroy an otherwise valid pending sign-in.
            if(flow.native&&e.status===403&&e.message==='google_invalid_return'){delete flow.returnProof;return;}
            clearGoogleFlow();
            if(e.status===409&&e.message==='google_account_conflict'&&flow.original&&!flow.separate){
                header();
                body.append(note(txt('To konto Google jest już połączone z innym profilem online. Dotychczasowy profil gościa nie został zmieniony. Możesz zostać przy nim lub zalogować się oddzielnie. Wtedy profil gościa i jego wyniki zostaną zachowane na tym urządzeniu i wrócą po wylogowaniu z Google.','This Google account is already linked to a different online profile. Your guest profile is unchanged. Keep it, or sign in separately. Your guest profile and scores will be saved on this device and restored after Google sign-out.')));
                body.append(button(txt('Zachowaj profil gościa','Keep guest profile'),googleBack,true));
                body.append(button(txt('Zaloguj oddzielnie, zachowaj gościa','Sign in separately, keep guest'),()=>work(()=>googleStart(true))));
            }else googleNotice(googleError(e));
        }
    }
    function googleLogout(){
        header();body.append(note(txt('Wylogowanie kończy tylko tę sesję Google. Nie usuwa konta, rankingów ani pojedynków. Lokalne kampanie i maszynista pozostaną.','Signing out ends only this Google session. It does not delete your account, rankings or duels. Local campaigns and driver remain.')));
        body.append(button(txt('Wyloguj z Google','Sign out of Google'),()=>work(async()=>{
            await flush();
            if(pending.some(item=>item?.token===profile.token)){body.prepend(note(txt('Są niewysłane wyniki. Połącz się i odśwież je przed wylogowaniem.','There are unsent scores. Connect and refresh them before signing out.'),'sw-online-error'));return;}
            if(cloudEnabled())await cloudSync();
            const result=await request('/v1/auth/google/logout','POST',{});
            if(result.loggedOut!==true)throw Error('logout');
            const parked=profile.previousGuest;
            cloudStop();profile=validProfile(parked)?parked:null;cloudLabel();volatileProfile=!write(profileKey,profile);queue();leave();window.SwitchyardGame?.exitChallenge?.();
            status('Wylogowano z Google.','Signed out of Google.');
            if(profile)await load();else showOptIn();
        }),true));
        body.append(button(txt('Anuluj','Cancel'),()=>work(load)));
    }
    function scoreRows(target,rows,season=false){
        if(!rows.length){target.append(note(txt('Jeszcze nie ma wyników.','No scores yet.')));return;}
        const table=el('table');const head=el('thead'),row=el('tr');
        [txt('Miejsce','Rank'),txt('Gracz','Player'),txt('Punkty','Score'),season?txt('Dni','Days'):txt('Ruchy','Moves')].forEach(t=>row.append(el('th',t)));head.append(row);table.append(head);
        const tb=el('tbody');rows.forEach((r,i)=>{const tr=el('tr');if(r.alias===profile?.alias)tr.className='sw-online-own';[i+1,r.alias,r.points,season?r.rounds:r.moves].forEach(v=>tr.append(el('td',String(v))));tb.append(tr);});table.append(tb);target.append(table);
    }
    function share(code,target,includeLink=true){
        const field=el('input');field.value=code;field.readOnly=true;field.setAttribute('aria-label',txt('Kod pojedynku','Duel code'));field.onclick=()=>field.select();
        const row=el('div',undefined,'sw-online-actions');row.append(field,button(txt('Kopiuj','Copy'),async()=>{
            try{await nativeCopy(code);copy.textContent=txt('Skopiowano','Copied')}catch{field.focus();field.select();}
        }));const copy=row.lastElementChild;target.append(row);
        if(!includeLink)return;
        const link='https://jakubciszak.github.io/zwrotnica/?duel='+code;
        const shareLink=button(txt('Kopiuj link do zaproszenia','Copy invitation link'),async()=>{try{await nativeCopy(link);shareLink.textContent=txt('Skopiowano link','Link copied')}catch{field.value=link;field.focus();field.select();}});target.append(shareLink);
    }
    function renderDuel(target,duel){
        const cfg=duel.config;if(!configOK(cfg))return;
        const card=el('div',undefined,'sw-online-duel');
        card.append(el('strong',txt('Pojedynek · poziom ','Duel · level ')+(cfg.level+1)+' · '+txt({easy:'łatwy',normal:'normalny',hard:'trudny'}[cfg.difficulty],cfg.difficulty)));
        if((cfg.rules??1)<2)card.append(note(txt('Starsza punktacja: mniej ruchów rozstrzyga remis.','Legacy scoring: fewer moves break ties.')));
        for(const player of duel.players)card.append(el('div',player.alias+' · '+(player.result?player.result.points+' '+txt('pkt','pts')+' / '+player.result.moves+' '+txt('ruchów','moves'):txt('Jeszcze nie zagrano','Not played yet'))));
        if(duel.players.length===2&&duel.players.every(p=>p.result)){
            const [a,b]=duel.players;
            const compare=(a.result.points-b.result.points)||(b.result.moves-a.result.moves);
            card.append(el('strong',compare===0?txt('Remis','Draw'):txt('Wygrywa: ','Winner: ')+(compare>0?a.alias:b.alias),'sw-online-winner'));
        }else if(duel.players.length===1){card.append(note(txt('Udostępnij kod drugiemu graczowi.','Share the code with the other player.')));share(cfg.code,card);}
        if(cfg.rules===3)card.append(note(txt('Każda nieukończona próba: −100 pkt. Podczas gry zobaczysz postęp rywala.','Each unsuccessful attempt: −100 pts. See your rival’s progress during play.')));
        card.append(button(txt('Graj / popraw wynik','Play / improve score'),()=>start(cfg),true));
        if(duel.players.length===2&&duel.players.every(p=>p.result))card.append(button(txt('Rewanż (nowy kod)','Rematch (new code)'),()=>work(async()=>{await request('/v1/duels','POST',{level:cfg.level,difficulty:cfg.difficulty});await load();})));
        target.append(card);
    }
    function resetCurrentProfile(deleted=false){
        const old=profile;
        pending=pending.filter(item=>item?.token!==old?.token);
        if(deleted&&old?.alias){for(const country of cloudCountries){try{localStorage.removeItem(archiveKey(country))}catch{}}}
        cloudStop();profile=validProfile(old?.previousGuest)?old.previousGuest:null;cloudLabel();
        write(profileKey,profile);queue();leave();window.SwitchyardGame?.exitChallenge?.();
    }
    async function showOptInOrLoad(){if(profile)await load();else showOptIn();}
    async function load(){
        if(!adult()){showAccess();return;}
        header();body.append(note(txt('Ładuję ranking…','Loading rankings…')));
        let daily,duels;
        try{
            await flush();
            [daily,{duels}]=await Promise.all([request('/v1/daily'),request('/v1/duels')]);
            const me=await request('/v1/me').catch(()=>null);
            if(me?.alias===profile.alias){profile.googleLinked=me.googleLinked===true;profile.googleSession=me.googleSession===true;volatileProfile=!write(profileKey,profile);}
        }catch(e){
            header();body.append(note(message(e),'sw-online-error'));
            if(e.status===401)body.append(button(txt('Utwórz nowy profil','Create new profile'),()=>{resetCurrentProfile();showOptInOrLoad();}));
            else body.append(button(txt('Połącz ponownie','Reconnect'),()=>work(load),true));
            if(lastStatus)body.append(note(lastStatus));body.append(button(txt('Wróć do gry','Return to game'),()=>close()));return;
        }
        header();dialog.classList.add('sw-ranking-lobby');body.append(button(txt('Graj bez konta – tryb rodzinny','Play without an account – family mode'),showFamilyIntro));body.append(note(txt('Twój pseudonim: ','Your alias: ')+profile.alias));
        if(lastStatus)body.append(note(lastStatus,'sw-online-status'));
        if(volatileProfile)body.append(note(txt('To urządzenie blokuje zapis profilu. Profil będzie dostępny tylko w tej sesji.','This device blocks profile storage. The profile only lasts for this session.'),'sw-online-error'));
        const owned=pending.filter(item=>item?.token===profile.token).length;
        if(owned)body.append(note(txt('Wyniki oczekujące: ','Pending scores: ')+owned));
        if(profile.googleSession){body.append(note(txt('Zalogowano przez Google','Signed in with Google'),'sw-online-status'));if(cloudEnabled())await cloudSync();renderCloud(section(txt('Kopia kampanii','Campaign backup')));body.append(button(txt('Wyloguj z Google','Sign out of Google'),googleLogout));cloudLabel();}
        else {if(profile.googleLinked)body.append(note(txt('Profil połączony z Google','Profile linked to Google'),'sw-online-status'));body.append(googleButton());}
        const d=section(txt('Wyzwanie dnia','Daily challenge'));
        d.append(note(daily.date+' UTC · '+txt('plansza ','board ')+(daily.config.level+1)+txt(' · normalny',' · normal')));
        if((daily.config.rules??1)<2)d.append(note(txt('Starsza punktacja: mniej ruchów rozstrzyga remis.','Legacy scoring: fewer moves break ties.')));
        d.append(button(txt('Zagraj wyzwanie dnia','Play daily challenge'),()=>start(daily.config),true));
        if(daily.config.rules===3)d.append(note(txt('Każda nieukończona próba (także porzucenie lub restart): −100 pkt od najlepszego wyniku dnia. Udany przejazd nie ma kary.','Each unsuccessful attempt (including leaving or restarting): −100 pts from your best daily score. Completed attempts have no penalty.')));
        if(daily.config.rules===3&&daily.attemptFailures)d.append(note(txt('Zarejestrowane nieukończone próby: ','Recorded unsuccessful attempts: ')+daily.attemptFailures));
        if(daily.own)d.append(note(txt('Twój najlepszy wynik: ','Your best score: ')+daily.own.points+' '+txt('pkt','pts')+(daily.own.penalty?' · '+txt('kara: ','penalty: ')+daily.own.penalty:'')));
        d.append(el('h4',txt('Ranking dnia','Daily standings')));scoreRows(d,daily.rows);
        const s=section(txt('Ranking miesiąca','Monthly standings')+' · '+daily.season);scoreRows(s,daily.standings,true);
        s.append(note(txt('Suma najlepszych wyników każdego dnia w danym miesiącu (UTC). Wyższy wynik wygrywa, przy remisie mniej ruchów.','Sum of daily best scores in the UTC month. Highest score wins; fewer moves breaks ties.')));
        if(daily.config.rules>=2)s.append(note(txt('Ranking nowej punktacji jest oddzielony od poprzednich wyników.','The new scoring leaderboard is separate from previous scores.')));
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
            header();body.append(note(txt('Usuwasz swój pseudonim, wyniki rankingowe i pojedynki (również wyniki przeciwników z tych pojedynków). Kopia kampanii na serwerze zostanie usunięta. Postępy na tym urządzeniu pozostaną.','This deletes your alias, ranked scores and duels (including opponents’ scores in those duels). The server campaign backup will be deleted. Campaign progress on this device stays intact.')));
            body.append(button(txt('Tak, usuń profil','Yes, delete profile'),()=>work(async()=>{await request('/v1/me','DELETE');resetCurrentProfile(true);await showOptInOrLoad();})));body.append(button(txt('Anuluj','Cancel'),()=>work(load),true));
        }));
    }
    function showLocalPrivacy(){
        header(txt('Prywatność i usunięcie danych','Privacy and deleting data'));
        if(iosNative){
            body.append(note(txt('Wersja iOS: kampanie, trening, kolekcja i personalizacja działają bez konta i internetu. Postępy zapisujemy lokalnie na urządzeniu; nie ma synchronizacji konta ani reklam.','iOS version: campaigns, practice, collection and customization work without an account or internet. Progress stays on this device; there is no account synchronization or advertising.')));
            body.append(note(txt('Dopiero po wyborze gry online serwer gry obsługuje anonimową sesję. Sesje i wyniki wygasają po 2 godzinach; adres IP służy chwilowo do ograniczania nadużyć. Brak kont, czatu i publicznego rankingu. Kod udostępniaj tylko znanej osobie.','Only when you choose online play does the game server handle an anonymous session. Sessions and scores expire after 2 hours; IP addresses are used temporarily for abuse prevention. No accounts, chat or public leaderboard. Share codes only with someone you know.')));
            body.append(note(txt('Postępy można usunąć w ustawieniach gry lub usunąć aplikację. Kontakt: j.ciszak@gmail.com.','Reset progress in the game settings or delete the app. Contact: j.ciszak@gmail.com.')));
            body.append(button(txt('Wróć do gry','Return to game'),()=>close(),true));return;
        }
        if(familyOnlyPilot){
            body.append(note(txt('W tej wersji z Play Games nie pytamy o datę urodzenia i nie tworzymy konta na serwerze gry. Kampanie, trening i tryb rodzinny działają bez logowania.','In this Play Games version we do not ask for your birth date or create a game-server account. Campaigns, practice and family play do not require sign-in.')));
            body.append(note(txt('Google obsługuje logowanie do Play Games i profil zarządzany przez rodzica. Usługi Google mogą uwierzytelnić istniejący profil przy uruchomieniu. Po uwierzytelnieniu postępy kampanii są automatycznie synchronizowane z profilem Play Games, chyba że je wstrzymasz. Zapis kampanii nie obejmuje imienia maszynisty, jego awatara, wieku ani tokenów gry. Google może zbierać dane o profilu gracza, analitykę i diagnostykę. Lokalny skrót identyfikatora profilu chroni przed zapisaniem postępu na innym koncie.','Google handles Play Games authentication and parent-managed profiles. Google services may authenticate an existing profile at launch. Once authenticated, campaign progress automatically syncs to your Play Games profile unless paused. The campaign payload contains no driver name, driver avatar, age or game tokens. Google may collect gamer identity, analytics and diagnostics. A local hash of the player ID guards against saving to the wrong account.')));
            body.append(note(txt('Rodzic może zarządzać profilem Play Games przez Family Link. W Play Games wybierz Opcje odzyskiwania → Zarządzaj kopiami w Google. Synchronizacja zostanie wstrzymana, a kopie możesz usunąć w selektorze Google. Możesz również usunąć dane gry z profilu Play Games. Kopie lokalne usuwa się osobno w grze; zmiana zgody nie usuwa automatycznie lokalnych postępów.','Parents can manage the Play Games profile through Family Link. In Play Games, open Recovery options → Manage Google saves. Sync is paused and saves can be selected or deleted in Google’s picker. You can also delete game data in your Play Games profile. Local copies are managed separately in the game; changing permission does not automatically erase local progress.')));
            body.append(note(txt('Anonimowy tryb rodzinny wykorzystuje serwer gry: sesja i wyniki wygasają po 2 godzinach, a adres IP służy chwilowo do ograniczenia nadużyć. Brak reklam i publicznych profili. Kontakt: j.ciszak@gmail.com.','Anonymous family mode uses the game server: session and results expire after 2 hours and IP addresses are used temporarily for abuse prevention. No ads or public profiles. Contact: j.ciszak@gmail.com.')));
            body.append(button(txt('Wróć do gry','Return to game'),()=>close(),true));return;
        }
        body.append(note(txt('Twórca: Jakub Ciszak, j.ciszak@gmail.com. Gra lokalna nie wymaga konta. Postępy są lokalne, chyba że dorosły użytkownik zaloguje się przez Google i włączy kopię kampanii. Imię i wygląd maszynisty oraz ustawienia pozostają na urządzeniu. Nie ma reklam ani śledzenia reklamowego.','Developer: Jakub Ciszak, j.ciszak@gmail.com. Local play needs no account. Progress stays local unless an adult signs in with Google and enables campaign backup. Driver name and appearance and settings stay on your device. There are no ads or advertising tracking.')));
        body.append(note(isWeb?txt('Gra bez konta nie wymaga podawania wieku ani daty urodzenia. Przy wyborze profilu online pytamy wyłącznie o kategorię wieku; wybór jest przetwarzany lokalnie. Tryb rodzinny online jest dostępny bez konta, a wyniki pojedynków wygasają po 2 godzinach.','Account-free play does not require age or birth date. Only account-backed features ask for an age group, processed locally. Family online mode needs no account and duel scores expire after 2 hours.'):txt('Datę urodzenia wykorzystujemy tylko na urządzeniu, aby dobrać funkcje. Nie zapisujemy ani nie wysyłamy daty. Nieznany wiek oznacza grę lokalną. Tryb rodzinny online jest dostępny bez konta, a wyniki pojedynków wygasają po 2 godzinach.','Birth date is used only on the device to choose appropriate features. We do not save or send the date. Unknown age means local play. Family online mode needs no account and duel scores expire after 2 hours.')));
        body.append(note(txt('Jeśli masz już konto online, możesz poprosić o jego usunięcie bez logowania lub tworzenia nowego konta. Poproś rodzica lub opiekuna o kontakt z twórcą: j.ciszak@gmail.com. Podaj publiczny pseudonim, jeżeli go znasz. Nigdy nie wysyłaj hasła, tokenu ani kodu logowania. Twórca może poprosić o potwierdzenie własności.','If you already have an online account, you can request deletion without signing in or creating another account. Ask a parent or guardian to contact the developer at j.ciszak@gmail.com. Provide your public alias if known. Never send passwords, tokens or login codes. The developer may request ownership confirmation.')));
        if(profile)body.append(note(txt('Pseudonim zapisany na tym urządzeniu: ','Alias saved on this device: ')+profile.alias));
        body.append(note(txt('Opcjonalny profil online przechowuje publiczny losowy pseudonim, wyniki, pojedynki i token sesji; Google OpenID może połączyć stały identyfikator konta. Wyniki dzienne wygasają po 120 dniach, pojedynki po 30 dniach. Serwer tymczasowo używa adresu IP do ograniczania nadużyć. Nie pobiera imienia, e-maila ani awatara z Google.','An optional online profile stores a random public alias, scores, duels and a session token; Google OpenID can link a stable account ID. Daily scores expire after 120 days, duels after 30 days. The server temporarily uses IP addresses to limit abuse. It does not retrieve a name, email or avatar from Google.')));
        body.append(note(txt('Opcjonalna kopia kampanii zapisuje prywatnie na koncie trasy, gwiazdki, punkty, losowe ziarna plansz i zakupy w warsztacie. Nie zapisuje imienia ani awatara. Usunięcie profilu usuwa również kopię serwerową.','Optional campaign backup privately stores routes, stars, points, random board seeds and workshop purchases in the account. It does not store driver name or avatar. Deleting the profile also deletes the server backup.')));
        body.append(note(txt('Instrukcja usunięcia konta: https://jakubciszak.github.io/zwrotnica/delete-account.html. Pełna polityka: https://jakubciszak.github.io/zwrotnica/privacy.html. To adresy informacyjne; gra nie otworzy ich automatycznie.','Account deletion instructions: https://jakubciszak.github.io/zwrotnica/delete-account.html. Full policy: https://jakubciszak.github.io/zwrotnica/privacy.html. These are informational addresses; the game does not open them automatically.')));
        body.append(note(txt('Opcjonalne sprawdzanie aktualizacji pobiera publiczną informację o wydaniu z serwera gry bez konta, identyfikatora instalacji, postępów lub zainstalowanej wersji. Adres sieciowy służy do odpowiedzi. Automatyczne sprawdzanie możesz wyłączyć; instalację obsługuje Google Play.','Optional update checks retrieve public release metadata without an account, installation ID, progress or installed version. The network address is used to deliver the response. Automatic checks can be disabled; Google Play handles installation.')));
        body.append(note(txt('Dane zapisane na urządzeniu możesz usunąć, czyszcząc dane aplikacji lub witryny. Nie usuwa to konta na serwerze.','You can remove on-device data by clearing the app or site storage. This does not delete a server-side account.')));
        body.append(button(txt('Wróć do gry','Return to game'),()=>close(),true));
    }
    function openPrivacy(){
        if(!dialog)makeDialog();
        if(!dialog.open){window.SwitchyardGame?.pause();dialog.showModal();}
        showLocalPrivacy();
    }
    function showFamilyIntro(){
        header(txt('Tryb rodzinny online','Family online mode'));dialog.classList.add('sw-online-entry');
        const intro=el('div',undefined,'sw-lobby-intro');intro.append(modeHeading('coop',txt('Prywatna gra online','Private online play'),txt('Wyzwanie dnia, pojedynki i wspólna dyspozytornia. Bez konta, czatu i rankingu publicznego. Kod przekazuj tylko osobie, którą znasz.','Daily challenge, duels and shared dispatch. No account, chat or public leaderboard. Only share your code with someone you know.')));body.append(intro);
        body.append(note(txt('Pojedynek i wyniki są w pamięci serwera maksymalnie 2 godziny; nie zapisujemy profilu, imienia ani danych Google. Adres sieciowy służy chwilowo do ochrony przed nadużyciami.','A duel and its scores are held in server memory for up to 2 hours; no profile, name or Google details are saved. Network address is used temporarily to prevent abuse.')));
        body.append(button(txt('Rozpocznij grę online','Start online play'),()=>work(async()=>{familyActive=true;await loadFamily();}),true));
        body.append(button(txt('Wróć','Back'),()=>{familyActive=false;showAccess();}));
    }
    async function submitFamily(){
        const entry=familyPending;if(!entry||!familyActive||entry.token!==familySession?.token)return;
        try{
            const r=await familyRequest('/result','POST',{proof:entry.proof,...(entry.attempt?{attempt:entry.attempt}:{})},entry.token);
            if(familySession?.token===entry.token){familySession={...r,token:entry.token};familyPending=null;if(ticket?.attempt&&ticket.attempt===entry.attempt){ticket.status='won';ticket.failures=r.result.failures;setRaceStatus(r);}resultStatus(r.result);}
        }catch(e){
            if([400,404,409,422].includes(e.status)){familyPending=null;status('Pojedynek wygasł lub wynik jest nieprawidłowy.','Duel expired or invalid score.');}
            else status('Wynik czeka – odśwież pojedynek.','Score pending – refresh the duel.');
        }
    }
    function stopCoop(){dialog?.classList.remove('sw-coop-dialog');clearInterval(coopTimer);coopTimer=null;coopGeneration++;coopBusy=false;coopPollBusy=false;coopNeedsSync=false;}
    function coopError(e){
        const messages={coop_unavailable:txt('Pokój wygasł lub został zamknięty.','Room expired or was closed.'),coop_full:txt('Pokój ma już dwóch graczy.','Room already has two players.'),wrong_zone:txt('Ten tor należy do drugiego gracza.','That track belongs to the other player.'),track_locked:txt('Tor jest zajęty lub zablokowany.','Track is occupied or locked.'),stale_tile:txt('Tor się zmienił. Spróbuj jeszcze raz.','Track changed. Try again.'),coop_inactive:txt('Najpierw oboje potwierdźcie gotowość.','Both players must be ready first.'),coop_not_planning:txt('Pociągi już ruszyły.','Trains have already departed.'),coop_finished:txt('Przejazd już się zakończył.','The journey has ended.')};
        return messages[e.message]||message(e);
    }
    function coopNotice(value){const n=document.getElementById('coopNotice');if(n)n.textContent=value;}
    function coopText(room){
        const other=room.players[room.seat===1?1:0];
        if(room.phase==='won')return txt('Wspólne zwycięstwo! Wszystkie pociągi na stacji.','Team victory! All trains reached their stations.');
        if(room.phase==='lost')return room.reason==='time'?txt('Koniec czasu wspólnej próby.','Team attempt timed out.'):txt('Wspólna próba nieudana: pociąg nie dotarł do stacji.','Team attempt failed: a train could not reach its station.');
        if(room.phase==='paused')return (room.reason==='away'?txt('Połączenie przerwane. ','Connection interrupted. '):txt('Pauza. ','Paused. '))+txt('Oboje potwierdźcie gotowość.','Both players must confirm readiness.');
        if(room.phase==='lobby')return other?txt('Potwierdźcie gotowość przed odjazdem.','Both players: ready up before departure.'):txt('Oczekiwanie na drugiego gracza.','Waiting for the other player.');
        return room.state.mode==='count'?txt('Odjazd za: ','Departure in: ')+Math.ceil(room.state.remaining)+' s':txt('Pociągi w trasie!','Trains underway!');
    }
    const coopSprites=new Map(),coopStations=new Map();
    function coopCanvas(w=S,h=S){
        const c=make(w,h);c.setAttribute('aria-hidden','true');c.className='coop-pixel';return c;
    }
    function coopPaintTile(cell,room,i){
        const v=room.state.tiles[i],locked=room.state.occupied.includes(i),options=room.board.switches?.[i]||[];
        const signature=[v,locked,coopPortrait.matches,options.join(',')].join(':');
        if(cell.dataset.art===signature)return;cell.dataset.art=signature;
        const canvas=cell.querySelector('canvas'),g=ctx(canvas);g.clearRect(0,0,S,S);
        if(v<0){scenery(g,0,0,room.level,i,'fields');return;}
        paver(g,0,0,room.level,i);
        if(options.length){
            box(g,locked?'#8f8c7d':'#ab6a29',0,0,S,S);
            box(g,locked?'#d1b582':'#ffe099',2,2,S-4,S-4);
        }
        g.save();
        if(coopPortrait.matches){g.translate(S,0);g.rotate(PI/2);}
        if(options.length){g.globalAlpha=.35;for(const value of options)if(value!==v)g.drawImage(track(value),0,0);g.globalAlpha=1;}
        g.drawImage(track(v,!!options.length),0,0);
        if(options.length){
            const dx=[0,1,0,-1],dy=[-1,0,1,0];
            for(const d of [v%4,(v%4+(v>=4?2:1))%4]){
                const x=24+dx[d]*17,y=24+dy[d]*17;
                box(g,'#122c38',x-3,y-3,6,6);box(g,locked?'#a1a1a1':'#1cf9d5',x-2,y-2,4,4);
            }
        }
        g.restore();
    }
    function coopStation(id,start=false){
        const c=coopCanvas(70,68),g=ctx(c);
        if(!coopStations.has(id))coopStations.set(id,station(id));
        if(start){g.drawImage(coopStations.get(0),0,0);box(g,'#201d30',19,43,32,12);box(g,'#ffdf75',21,45,28,8);}
        else g.drawImage(coopStations.get(id),0,0);
        return c;
    }
    function coopLayout(room,pane){
        const grid=pane.querySelector('#coopBoard'),portrait=coopPortrait.matches,w=room.board.w,h=room.board.h,cols=portrait?h:w+2,rows=portrait?w+2:h;
        grid.dataset.orientation=portrait?'portrait':'landscape';
        grid.style.setProperty('--coop-cols',String(cols));grid.style.setProperty('--coop-rows',String(rows));
        grid.style.gridTemplateColumns='repeat('+cols+', minmax(0,1fr))';
        grid.style.gridTemplateRows='repeat('+rows+', minmax(0,1fr))';
        grid.style.aspectRatio=cols+'/'+rows;
        const place=(node,x,y)=>{node.style.gridColumn=String(portrait?h-y:x+2);node.style.gridRow=String(portrait?x+2:y+1);};
        for(const node of grid.querySelectorAll('[data-coop-tile]')){const i=Number(node.dataset.coopTile);place(node,i%w,Math.floor(i/w));}
        for(const node of grid.querySelectorAll('[data-station-x]'))place(node,Number(node.dataset.stationX),Number(node.dataset.stationY));
        const roles=pane.querySelector('#coopRoles');roles.textContent=(portrait?txt('Gracz 1: góra (niebieska) · Gracz 2: dół (złota)','Player 1: upper (blue) · Player 2: lower (gold)'):txt('Gracz 1: lewa (niebieska) · Gracz 2: prawa (złota)','Player 1: left (blue) · Player 2: right (gold)'))+' · '+txt('Ty: gracz ','You: player ')+room.seat;
    }
    function coopPaintTrains(room,pane){
        const grid=pane.querySelector('#coopBoard'),portrait=coopPortrait.matches,w=room.board.w,h=room.board.h,cols=portrait?h:w+2,rows=portrait?w+2:h;
        for(const t of room.state.fleet){
            const canvas=grid.querySelector('[data-train-id="'+t.id+'"]'),pose=t.pose;
            if(!pose||!Number.isFinite(pose.x)||!Number.isFinite(pose.y)||!Number.isFinite(pose.angle)){canvas.hidden=true;continue;}
            const actualX=Math.max(-.55,Math.min(w+.55,pose.x)),actualY=Math.max(0,Math.min(h,pose.y));
            const x=portrait?h-actualY:actualX+1,y=portrait?actualX+1:actualY;
            const key=t.id+':'+Math.floor(room.state.ticks/4)%18;
            if(!coopSprites.has(key))coopSprites.set(key,trainSprite((Math.floor(room.state.ticks/4)%18)*PI/9,t.id));
            const g=ctx(canvas);g.clearRect(0,0,canvas.width,canvas.height);g.drawImage(coopSprites.get(key),0,0);
            canvas.style.width=(100/cols*1.12)+'%';canvas.style.left=(x/cols*100)+'%';canvas.style.top=(y/rows*100)+'%';
            canvas.style.transform='translate(-50%,-50%) rotate('+(pose.angle+(portrait?PI/2:0))+'rad)';
            canvas.dataset.pose=JSON.stringify(pose);canvas.hidden=false;
        }
    }
    coopPortrait.addEventListener('change',()=>{if(coopSession&&document.getElementById('coopGame'))renderCoop(coopSession);});
    function renderCoop(room){
        let pane=document.getElementById('coopGame');
        if(!pane){
            pane=el('section');pane.id='coopGame';body.append(pane);
            const desk=el('div',undefined,'coop-desk'),top=el('div',undefined,'coop-room-status'),details=el('div',undefined,'coop-room-details');desk.append(top,details);pane.append(desk);
            const title=el('h3',txt('Wspólna dyspozytornia','Shared dispatch'));title.className='coop-desk-title';top.append(title);
            const own=el('p');own.id='coopRoles';own.className='sw-online-note';details.append(own);
            const code=el('input');code.value=room.code;code.readOnly=true;code.setAttribute('aria-label',txt('Kod kooperacji','Co-op code'));code.onclick=()=>code.select();
            const codeRow=el('div',undefined,'sw-online-actions');codeRow.id='coopCodeRow';codeRow.append(code,button(txt('Kopiuj','Copy'),async()=>{try{await nativeCopy(code.value);}catch{code.select();}}));pane.append(codeRow);
            const linkRow=el('div',undefined,'sw-online-actions');linkRow.id='coopLinkRow';
            const link=el('input');link.value=coopInviteURL(room.code);link.readOnly=true;link.setAttribute('aria-label',txt('Link do kooperacji','Co-op invite link'));link.onclick=()=>link.select();
            const copyLink=button(txt('Kopiuj link','Copy link'),async()=>{try{await nativeCopy(link.value);copyLink.textContent=txt('Skopiowano','Copied');}catch{link.focus();link.select();}});
            linkRow.append(link,copyLink);pane.append(linkRow);
            const status=el('p');status.id='coopState';status.setAttribute('role','status');top.append(status);
            const players=el('div',undefined,'coop-roster');players.id='coopPlayers';
            for(let n=1;n<=2;n++)players.append(el('span',undefined,'coop-player zone-'+n));
            top.append(players);
            // The invite code/link rows live together and disappear when the
            // other player arrives. Leave their original handlers untouched.
            const invite=el('div',undefined,'coop-invite');
            invite.append(el('strong',txt('Zaproś znajomego','Invite a friend')));
            for(const row of pane.querySelectorAll('#coopCodeRow,#coopLinkRow'))invite.append(row);
            top.append(invite);
            const controls=el('div',undefined,'coop-controls');
            const ready=button(txt('Gotowy','Ready'),()=>coopAct('ready'),true);ready.id='coopReady';
            const pause=button(txt('Pauza','Pause'),()=>coopAct('pause'));pause.id='coopPause';
            const depart=button(txt('Odjazd','Depart'),()=>coopAct('depart'),true);depart.id='coopDepart';depart.setAttribute('aria-label',txt('Gotowy do odjazdu','Ready for departure'));
            const turn=button(txt('Obrót ↻','Turn ↻'),()=>{coopDirection*=-1;updateCoopDirection();});turn.id='coopDirection';turn.setAttribute('aria-label',txt('Następny krótki obrót: w prawo','Next short turn: clockwise'));
            function updateCoopDirection(){
                turn.textContent=coopDirection===1?txt('Obrót ↻','Turn ↻'):txt('Następny ↺','Next ↺');
                turn.setAttribute('aria-label',coopDirection===1?txt('Następny krótki obrót: w prawo','Next short turn: clockwise'):txt('Następny krótki obrót: w lewo','Next short turn: counter-clockwise'));
                turn.setAttribute('aria-pressed',String(coopDirection===-1));
            }
            controls.append(ready,depart,pause,turn);top.append(controls);
            const hint=el('small',txt('Dotknij: w prawo · przytrzymaj: w lewo','Tap: clockwise · hold: counter-clockwise'),'coop-hint');details.append(hint);
            const wrap=el('div',undefined,'coop-board-wrap'),grid=el('div',undefined,'coop-board');grid.id='coopBoard';grid.setAttribute('role','group');grid.setAttribute('aria-label',txt('Wspólna plansza','Shared board'));
            for(let i=0;i<room.state.tiles.length;i++){
                const v=room.state.tiles[i],owner=i%room.board.w<Math.ceil(room.board.w/2)?1:2;
                const cell=el(v<0?'div':'button',undefined,'coop-cell zone-'+owner);cell.dataset.coopTile=String(i);cell.classList.toggle('owned',owner===room.seat);cell.append(coopCanvas());
                if(v>=0){cell.type='button';
                    bindTurnGesture(cell,sign=>{
                        if(cell.disabled)return;
                        const actual=sign===1?coopDirection:sign;coopDirection=1;updateCoopDirection();
                        coopAct('rotate',{tile:i,sign:actual,expected:Number(cell.dataset.value)});
                    });
                }
                const marker=el('span',undefined,'coop-marker');cell.append(marker);grid.append(cell);
            }
            const addStation=(x,y,id,start=false)=>{
                const node=el('div',undefined,'coop-station');node.dataset.stationX=String(x);node.dataset.stationY=String(y);node.append(coopStation(id,start));
                node.append(el('span',start?txt('START','START'):String.fromCharCode(65+id),'coop-station-label'));grid.append(node);
            };
            addStation(-1,room.board.start,0,true);
            for(const t of room.state.fleet){addStation(room.board.w,t.end,t.id);const canvas=coopCanvas(60,40);canvas.classList.add('coop-locomotive');canvas.dataset.trainId=String(t.id);canvas.hidden=true;grid.append(canvas);}
            wrap.append(grid);pane.append(wrap);
            const legend=el('p');legend.id='coopTrains';details.append(legend);
            const outcome=el('p');outcome.id='coopResult';details.append(outcome);
            const notice=el('p');notice.id='coopNotice';notice.setAttribute('role','status');details.append(notice);
            const footer=el('div',undefined,'coop-room-footer');
            footer.append(button(txt('Wróć do trybu rodzinnego','Back to family mode'),()=>work(loadFamily)));
            footer.append(button(txt('Zakończ pokój dla obu graczy','End room for both players'),()=>work(async()=>{if(coopSession){await familyRequest('/coop/room','DELETE',undefined,coopSession.token);coopSession=null;}showCoop();})));
            details.append(footer);
        }
        coopLayout(room,pane);
        pane.querySelector('#coopCodeRow').hidden=room.players.length===2;
        pane.querySelector('#coopLinkRow').hidden=room.players.length===2;
        const set=(id,value)=>{const node=document.getElementById(id);if(node.textContent!==value)node.textContent=value;};
        pane.dataset.phase=room.phase;pane.dataset.mode=room.state.mode;
        pane.querySelector('.coop-invite').hidden=room.players.length===2;
        set('coopState',coopText(room));
        for(const [i,chip] of [...pane.querySelectorAll('.coop-player')].entries()){
            const n=i+1,player=room.players[i],state=player?.present?(player.ready?'ready':'online'):'away';
            chip.dataset.playerState=state;chip.classList.toggle('is-you',n===room.seat);
            const label=txt('Gracz ','Player ')+n+(n===room.seat?txt(' (ty)',' (you)'):'')+': '+(state==='ready'?txt('gotowy','ready'):state==='online'?txt('online','online'):txt('nieobecny','away'));
            if(chip.textContent!==label)chip.textContent=label;
        }
        for(const cell of pane.querySelectorAll('[data-coop-tile]')){
            const i=Number(cell.dataset.coopTile),v=room.state.tiles[i],owner=i%room.board.w<Math.ceil(room.board.w/2)?1:2;
            if(v>=0){cell.dataset.value=String(v);cell.disabled=coopBusy||coopNeedsSync||room.phase!=='active'||owner!==room.seat||room.state.occupied.includes(i);cell.classList.toggle('occupied',room.state.occupied.includes(i));cell.classList.toggle('switch',room.board.sw.includes(i));cell.setAttribute('aria-label',txt('Tor ','Track ')+(i+1)+' · '+txt('strefa ','zone ')+owner+(room.state.occupied.includes(i)?txt(' · zajęty',' · occupied'):'')+(room.board.sw.includes(i)?txt(' · rozjazd',' · switch'):''));}
            coopPaintTile(cell,room,i);
            const marker=cell.querySelector('.coop-marker');marker.textContent=i===room.board.bonus?'★':room.state.occupied.includes(i)?'▣':'';
            marker.classList.toggle('locked',room.state.occupied.includes(i));
        }
        coopPaintTrains(room,pane);
        const ready=document.getElementById('coopReady'),pause=document.getElementById('coopPause'),depart=document.getElementById('coopDepart');
        ready.hidden=!['lobby','paused'].includes(room.phase);ready.disabled=coopBusy||coopNeedsSync||!!room.players[room.seat-1]?.ready;
        pause.hidden=room.phase!=='active';pause.disabled=coopBusy||coopNeedsSync;
        document.getElementById('coopDirection').hidden=room.phase!=='active';
        depart.hidden=room.phase!=='active'||room.state.mode!=='count';depart.disabled=coopBusy||coopNeedsSync||!!room.players[room.seat-1]?.departReady;
        depart.textContent=txt('Odjazd ','Depart ')+room.players.filter(p=>p.departReady).length+'/2';
        set('coopTrains',room.state.fleet.map(t=>String.fromCharCode(65+t.id)+': '+(t.arrived?txt('na stacji','arrived'):txt('tory ','tracks ')+t.passed)).join(' · '));
        set('coopResult',room.result?txt('Wspólny wynik: ','Team score: ')+room.result.points+' '+txt('pkt','pts')+' · '+room.result.moves+' '+txt('ruchów','moves'):'');
    }
    async function coopPoll(){
        if(coopBusy||coopPollBusy||busy||!familyActive||!dialog?.open||document.hidden||!document.getElementById('coopGame')||!coopSession)return;
        coopPollBusy=true;const generation=coopGeneration,revision=coopRevision,token=coopSession.token;
        try{
            const r=await familyRequest('/coop/room','GET',undefined,token);
            if(generation!==coopGeneration||revision!==coopRevision||coopSession?.token!==token)return;
            coopSession={...r,token};coopNeedsSync=false;coopNotice('');
        }catch(e){if(generation===coopGeneration&&revision===coopRevision){if(e.status===404){coopSession=null;showCoop();displayError(e);}else {coopNeedsSync=true;coopNotice(coopError(e));}}}
        finally{if(generation===coopGeneration){coopPollBusy=false;if(revision===coopRevision&&coopSession)renderCoop(coopSession);}}
    }
    async function coopAct(type,extra={}){
        if(coopBusy||coopNeedsSync||!coopSession||!familyActive)return;
        coopRevision++;coopBusy=true;const generation=coopGeneration,token=coopSession.token;renderCoop(coopSession);
        try{
            const r=await familyRequest('/coop/action','POST',{seq:coopSession.seq+1,type,...extra},token);
            if(generation!==coopGeneration||coopSession?.token!==token)return;
            coopSession={...r,token};coopNotice('');
        }catch(e){if(generation===coopGeneration){coopNeedsSync=true;coopNotice(coopError(e));}}
        finally{if(generation===coopGeneration){coopBusy=false;if(coopSession)renderCoop(coopSession);}}
    }
    // Only explicit navigation to the exact invitation path or a validated native
    // intent can enter co-op. An unrelated URL/hash/message cannot join a room.
    function receiveCoopInvite(code){
        if(!coopInviteCode(code))return;
        if(busy){pendingCoopInvite=code;return;}
        if(!dialog)makeDialog();
        if(!dialog.open){window.SwitchyardGame?.pause();dialog.showModal();}
        if(coopSession){
            // Never replace a live seat or issue DELETE on an invitation. Restore
            // our existing room (even if it is the target of the same invitation).
            familyActive=true;googleEntry=false;
            if(!document.getElementById('coopGame'))showCoop();
            if(coopSession.code!==code&&!document.getElementById('coopInviteConflict')){const conflict=note(txt('Masz już aktywny pokój. Zakończ go świadomie, zanim otworzysz inne zaproszenie.','You already have an active room. End it explicitly before opening a different invitation.'),'sw-online-error');conflict.id='coopInviteConflict';conflict.setAttribute('role','status');document.querySelector('#coopGame .coop-room-status')?.append(conflict);}
            return;
        }
        if(googleFlow){body.prepend(note(txt('Dokończ lub anuluj logowanie, a potem otwórz zaproszenie ponownie.','Finish or cancel sign-in, then reopen the invitation.'),'sw-online-error'));return;}
        googleEntry=false;familyActive=true;
        showCoop();
        work(async()=>{
            try{coopSession=await familyRequest('/coop/join','POST',{code});if(dialog.open)showCoop();}
            catch(e){if(dialog.open)body.prepend(note(coopError(e),'sw-online-error'));}
        });
    }
    function consumeCoopInvite(){
        if(location.origin!==coopInviteOrigin||location.pathname!=='/coop')return;
        const match=location.hash?null:/^\?code=([0-9a-f]{16})$/.exec(location.search);
        // Clear the private room code from history before contacting the API.
        try{history.replaceState(history.state,'','/');}catch{return;}
        if(match){receiveCoopInvite(match[1]);return;}
        if(!dialog)makeDialog();if(!dialog.open)dialog.showModal();
        header(txt('Zaproszenie do kooperacji','Co-op invitation'));
        body.append(note(txt('Nieprawidłowy link do pokoju. Poproś znajomego o nowe zaproszenie.','Invalid room link. Ask your friend for a new invitation.'),'sw-online-error'));
    }
    function showCoop(){
        if(!familyActive)return showFamilyIntro();
        header(txt('Kooperacja na żywo','Live co-op'));dialog.classList.add('sw-coop-dialog',coopSession?'sw-coop-room':'sw-coop-setup');
        if(!coopSession){
            const intro=el('div',undefined,'sw-lobby-intro sw-coop-intro');
            intro.append(modeHeading('coop',txt('Wspólna dyspozytornia','Shared dispatch'),txt('Podzielcie się strefami torów. Na dwóch urządzeniach rozwiązujecie tę samą trasę w czasie rzeczywistym.','Split the track zones. Solve the same route together on two devices in real time.')));
            intro.append(el('span',txt('2 graczy · prywatny pokój','2 players · private room'),'sw-lobby-badge'));
            intro.append(note(txt('Bez konta, czatu i publicznego rankingu. Pokój wygasa po 2 godzinach; nie zapisujemy go na dysku. Kod udostępniaj tylko znanej osobie.','No account, chat or public rankings. Room expires after two hours and is not saved to disk. Share your code only with someone you know.')));
            body.append(intro);
        }
        if(coopSession){
            coopDirection=1;renderCoop(coopSession);coopTimer=setInterval(coopPoll,800);coopPoll();return;
        }
        const level=el('select');level.setAttribute('aria-label',txt('Poziom kooperacji','Co-op level'));
        for(let i=0;i<=7;i++){const o=el('option',txt('Poziom ','Level ')+(i+1));o.value=String(i);level.append(o);}level.value='3';
        const diff=el('select');diff.setAttribute('aria-label',txt('Trudność kooperacji','Co-op difficulty'));
        for(const [id,pl] of [['easy','Łatwy'],['normal','Normalny'],['hard','Trudny']]){const o=el('option',txt(pl,id));o.value=id;diff.append(o);}diff.value='easy';
        const setup=el('div',undefined,'sw-online-actions');setup.append(level,diff,button(txt('Nowy pokój kooperacji','New co-op room'),()=>work(async()=>{coopSession=await familyRequest('/coop/create','POST',{level:Number(level.value),difficulty:diff.value});if(dialog.open)showCoop();}),true));const forms=el('div',undefined,'sw-coop-forms');body.append(forms);forms.append(roomForm(txt('Utwórz pokój','Create a room'),setup,'sw-create-form'));roomSelects(setup,level,diff);
        const code=el('input');code.placeholder=txt('Kod zaproszenia do kooperacji','Co-op invitation code');code.maxLength=16;code.autocapitalize='none';code.spellcheck=false;code.setAttribute('aria-label',code.placeholder);
        const join=el('div',undefined,'sw-online-actions');join.append(code,button(txt('Dołącz do kooperacji','Join co-op'),()=>work(async()=>{coopSession=await familyRequest('/coop/join','POST',{code:code.value.trim().toLowerCase()});if(dialog.open)showCoop();})));forms.append(roomForm(txt('Dołącz do znajomego','Join a friend'),join,'sw-join-form'));roomJoin(join);
        body.append(button(txt('Wróć do trybu rodzinnego','Back to family mode'),()=>work(loadFamily)));
    }
    async function loadFamily(){
        if(!familyActive)return showFamilyIntro();
        header(familyOnlyPilot?txt('Graj online','Play online'):txt('Tryb rodzinny online','Family online mode'));
        let daily;
        // Native Play Games and anonymous multiplayer are separate. Render the lobby
        // locally; only a chosen online action contacts the server.
        if(!familyOnlyPilot){
            try{daily=await familyRequest('/daily');}
            catch(e){body.append(note(message(e),'sw-online-error'));body.append(button(txt('Połącz ponownie','Reconnect'),()=>work(loadFamily),true));return;}
        }
        if(!familyActive||!dialog.open)return;
        if(familySession){
            try{
                await submitFamily();
                const token=familySession.token,r=await familyRequest('/room','GET',undefined,token);
                if(familySession?.token===token)familySession={...r,token};
            }catch(e){if(e.status===404){familySession=null;familyPending=null;}else body.append(note(message(e),'sw-online-error'));}
        }
        if(!familyActive||!dialog.open)return;
        dialog.classList.add('sw-family-lobby');
        const intro=el('div',undefined,'sw-lobby-intro');
        intro.append(el('strong',txt('Wybierz swoją trasę','Choose your track')),el('span',txt('Bez konta • Prywatnie','No account • Private'),'sw-lobby-badge'));
        intro.append(note(txt('Wyzwanie dnia, pojedynek ze znajomym lub wspólna dyspozytornia. Bez czatu i publicznego rankingu.','Daily challenge, a duel with a friend, or shared dispatch. No chat or public leaderboard.')));
        if(familyOnlyPilot)intro.append(note(txt('Kody udostępniaj tylko znanym osobom. Sesje i wyniki są w pamięci serwera do 2 godzin, bez danych Google. IP służy chwilowo do ograniczania nadużyć.','Share codes only with people you know. Sessions and scores stay in server memory for up to 2 hours, without Google data. IP is used temporarily to prevent abuse.')));
        body.append(intro);
        if(lastStatus)body.append(note(lastStatus,'sw-online-status'));
        const modes=el('div',undefined,'sw-mode-grid');body.append(modes);
        const d=modeCard('daily',txt('Wyzwanie dnia','Daily challenge'),txt('Jedna plansza. Codziennie nowe wyzwanie.','One board. A new challenge every day.'),'section');modes.append(d);
        if(daily)d.append(note(daily.date+' UTC · '+txt('plansza ','board ')+(daily.config.level+1)));
        d.append(note(txt('Ta sama plansza dla wszystkich. Wynik nie jest wysyłany.','Same board for everyone. Your score is not uploaded.')));
        if(daily&&(daily.config.rules??1)<2)d.append(note(txt('Starsza punktacja: mniej ruchów rozstrzyga remis.','Legacy scoring: fewer moves break ties.')));
        d.append(button(txt('Zagraj wyzwanie dnia','Play daily challenge'),()=>daily?start(daily.config):work(async()=>{const result=await familyRequest('/daily');if(dialog.open)await launch(result.config);}),true));
        const co=modeCard('coop',txt('Kooperacja na żywo','Live co-op'),txt('Jedna plansza i dwie strefy. Wspólnie doprowadźcie skład do stacji.','One board, two zones. Work together to reach the station.'));
        co.append(el('span',txt('2 graczy · na żywo','2 players · live'),'sw-mode-meta'),button(coopSession?txt('Wróć do kooperacji','Return to co-op'):txt('Kooperacja na żywo','Live co-op'),showCoop,true));modes.append(co);
        const f=modeCard('duel',txt('Prywatny pojedynek','Private duel'),txt('Zagrajcie na tej samej planszy i porównajcie wyniki. Każdy we własnym tempie.','Play the same board and compare results. Each at your own pace.'),'section');modes.append(f);
        if(familySession){
            const room=familySession,cfg=room.config,card=el('div',undefined,'sw-online-duel');
            card.append(note(txt('Poziom ','Level ')+(cfg.level+1)+' · '+txt('Gracz ','Player ')+room.seat));
            if((cfg.rules??1)<2)card.append(note(txt('Starsza punktacja: mniej ruchów rozstrzyga remis.','Legacy scoring: fewer moves break ties.')));
            room.results.forEach((result,i)=>card.append(el('div',txt('Gracz ','Player ')+(i+1)+' · '+(result?result.points+' '+txt('pkt','pts')+' / '+result.moves+' '+txt('ruchów','moves'):txt('Jeszcze nie zagrano','Not played yet')))));
            if(room.results.length===1){card.append(note(txt('Przekaż kod znajomej osobie:','Share this code with someone you know:')));share(cfg.code,card,false);}
            if(room.results.length===2&&room.results.every(Boolean)){const [a,b]=room.results,cmp=(a.points-b.points)||(b.moves-a.moves);card.append(el('strong',cmp===0?txt('Remis','Draw'):txt('Wygrywa gracz ','Winner: player ')+(cmp>0?1:2),'sw-online-winner'));}
            if(cfg.rules===3)card.append(note(txt('Każda nieukończona próba: −100 pkt. Podczas gry zobaczysz postęp rywala.','Each unsuccessful attempt: −100 pts. See your rival’s progress during play.')));
        card.append(button(txt('Graj / popraw wynik','Play / improve score'),()=>start(cfg),true));
            card.append(button(txt('Odśwież wyniki','Refresh scores'),()=>work(loadFamily)));
            card.append(button(txt('Zakończ pojedynek','End duel'),()=>work(async()=>{await familyRequest('/room','DELETE',undefined,room.token);familySession=null;familyPending=null;lastStatus='';await loadFamily();})));
            f.append(card);
        }else{
            const level=el('select');level.setAttribute('aria-label',txt('Poziom pojedynku','Duel level'));
            for(let i=0;i<20;i++){const o=el('option',txt('Poziom ','Level ')+(i+1));o.value=String(i);level.append(o)}level.value='3';
            const diff=el('select');diff.setAttribute('aria-label',txt('Trudność pojedynku','Duel difficulty'));
            for(const [id,pl] of [['easy','Łatwy'],['normal','Normalny'],['hard','Trudny']]){const o=el('option',txt(pl,id[0].toUpperCase()+id.slice(1)));o.value=id;diff.append(o)}diff.value='normal';
            const setup=el('div',undefined,'sw-online-actions');setup.append(level,diff,button(txt('Nowy pojedynek','New duel'),()=>work(async()=>{familySession=await familyRequest('/create','POST',{level:Number(level.value),difficulty:diff.value});await loadFamily();}),true));f.append(roomForm(txt('Utwórz nowy pojedynek','Create a new duel'),setup,'sw-create-form'));roomSelects(setup,level,diff);
            const code=el('input');code.placeholder=txt('Kod zaproszenia','Invitation code');code.maxLength=16;code.autocapitalize='none';code.spellcheck=false;code.setAttribute('aria-label',code.placeholder);
            const join=el('div',undefined,'sw-online-actions');join.append(code,button(txt('Dołącz','Join'),()=>work(async()=>{const value=code.value.trim().toLowerCase();if(!/^[a-f0-9]{16}$/.test(value)){f.append(note(txt('Kod ma 16 znaków: cyfry i litery a–f.','Code has 16 characters: digits and a–f.'),'sw-online-error'));return;}familySession=await familyRequest('/join','POST',{code:value});await loadFamily();})));f.append(roomForm(txt('Masz kod zaproszenia?','Have an invitation code?'),join,'sw-join-form'));roomJoin(join);
        }
        const footer=actionFooter();
        footer.append(note(txt('Sesje wygasają po zamknięciu aplikacji, restarcie serwera lub po 2 godzinach. Możesz zakończyć pokój wcześniej.','Sessions expire when the app closes, the server restarts or after 2 hours. You can end a room earlier.')));
        const actions=el('div',undefined,'sw-footer-actions');
        if(adult())actions.append(button(txt('Ranking i profil Google','Rankings and Google profile'),()=>{familyActive=false;showAccess();}));
        if(familyOnlyPilot)actions.append(button(txt('Prywatność i usunięcie danych','Privacy and deleting data'),showLocalPrivacy));
        actions.append(button(txt('Wróć do gry','Return to game'),()=>close()));footer.append(actions);
    }
    function showOffline(){
        header(txt('Graj bez konta','Play without an account'));
        body.append(note(txt('Kampanie, trening, kolekcja lokomotyw i personalizacja maszynisty są dostępne bez konta i internetu.','Campaigns, practice, locomotive collection and driver customization are available without an account or internet.')));
        body.append(button(txt('Graj online bez konta','Play online without an account'),showFamilyIntro,true));
        body.append(button(txt('Wróć do gry','Return to game'),()=>close()));
        body.append(button(txt('Prywatność i usunięcie danych','Privacy and deleting data'),showLocalPrivacy));
    }
    // Web visitors can use private family play without providing any age data.
    // Account-backed ranking and Google OpenID still use a neutral local adult
    // declaration; the choice does not preselect or advertise either outcome.
    function showWebEntry(){
        header(txt('Graj online','Play online'));dialog.classList.add('sw-online-entry');
        const family=modeCard('coop',txt('Graj ze znajomymi','Play with friends'),txt('Wyzwanie dnia, prywatny pojedynek lub wspólna plansza. Bez konta.','Daily challenge, private duel or shared board. No account needed.'));
        family.append(button(txt('Tryb rodzinny online','Family online mode'),showFamilyIntro,true));
        const ranking=modeCard('daily',txt('Wyniki i zapis kampanii','Scores and campaign save'),txt('Opcjonalny profil online, rankingi i kopia kampanii przez Google.','Optional online profile, rankings and Google campaign backup.'));
        ranking.append(button(txt('Ranking i profil Google','Rankings and Google profile'),showWebAgeChoice));
        body.append(family,ranking);
        const footer=actionFooter();footer.append(button(txt('Prywatność i usunięcie danych','Privacy and deleting data'),showLocalPrivacy),button(txt('Wróć do gry','Return to game'),()=>close()));
    }
    function showWebAgeChoice(){
        header(txt('Wybór kategorii','Choose age group'));
        body.append(note(txt('Wybierz swoją kategorię. Nie prosimy o datę urodzenia. Ta informacja nie jest wysyłana.','Choose your age group. We do not ask for your birth date or send this information.')));
        body.append(button(txt('Poniżej 18 lat','Under 18'),()=>{
            ageMode='restricted';write(restrictionKey,true);googleEntry=false;clearGoogleFlow();cloudLabel();showOffline();
        }));
        body.append(button(txt('18 lat lub więcej','18 or older'),()=>{
            ageMode='adult';familyActive=false;cloudLabel();showAccess();
        }));
        body.append(button(txt('Wróć do gry','Return to game'),()=>close()));
        body.append(button(txt('Prywatność i usunięcie danych','Privacy and deleting data'),showLocalPrivacy));
    }
    function showAgeGate(){
        header(txt('Data urodzenia','Date of birth'));
        body.append(note(txt('Wprowadź swoją datę urodzenia, aby dopasować funkcje gry. Data nie zostanie zapisana ani wysłana. Możesz także wrócić do gry.','Enter your date of birth to tailor game features. The date will not be saved or sent. You can also return to the game.')));
        const row=el('div',undefined,'sw-age-fields');
        const field=(label,placeholder,length)=>{
            const group=el('label',label),input=el('input');input.type='text';input.inputMode='numeric';input.autocomplete='off';input.maxLength=length;input.placeholder=placeholder;input.setAttribute('aria-label',label);group.append(input);row.append(group);return input;
        };
        const day=field(txt('Dzień','Day'),txt('DD','DD'),2),month=field(txt('Miesiąc','Month'),txt('MM','MM'),2),year=field(txt('Rok','Year'),txt('RRRR','YYYY'),4);
        body.append(row);
        const errorNode=note('','sw-online-error');errorNode.setAttribute('role','status');body.append(errorNode);
        body.append(button(txt('Dalej','Continue'),()=>{
            const d=Number(day.value),m=Number(month.value),y=Number(year.value),today=new Date();
            const date=new Date(y,m-1,d);
            if(!/^\d{1,2}$/.test(day.value)||!/^\d{1,2}$/.test(month.value)||!/^\d{4}$/.test(year.value)||y<1900||date>today||date.getFullYear()!==y||date.getMonth()!==m-1||date.getDate()!==d){errorNode.textContent=txt('Sprawdź wpisaną datę.','Check the date you entered.');return;}
            // Date lives solely in this callback and input fields, which are erased immediately.
            const age=today.getFullYear()-y-Number(today.getMonth()+1<m||(today.getMonth()+1===m&&today.getDate()<d));
            day.value=month.value=year.value='';
            if(age>=18){ageMode='adult';cloudLabel();showAccess();}
            else {ageMode='restricted';write(restrictionKey,true);clearGoogleFlow();cloudLabel();showOffline();}
        },true));
        body.append(button(txt('Wróć do gry','Return to game'),()=>close()));
        body.append(button(txt('Prywatność i usunięcie danych','Privacy and deleting data'),()=>{day.value=month.value=year.value='';showLocalPrivacy();}));
    }
    function showAccess(){
        if(familyOnlyPilot){familyActive=true;work(loadFamily);return;}
        if(ageMode==='restricted'){if(familyActive)work(loadFamily);else showOffline();return;}
        if(!adult()){if(isWeb){if(googleEntry)showWebAgeChoice();else if(familyActive)work(loadFamily);else showWebEntry();}else showAgeGate();return;}
        if(familyActive&&!googleEntry){work(loadFamily);return;}
        if(heldReturn){const proof=heldReturn;heldReturn=null;nativeReturn(proof);return;}
        if(googleEntry&&!profile?.googleSession){googleEntry=false;work(()=>googleStart(false));return;}
        googleEntry=false;if(!profile)showOptIn();else work(load);
    }
    function open(preferGoogle=false){
        if(iosNative)preferGoogle=false;
        if(preferGoogle&&adult())familyActive=false;
        googleEntry=preferGoogle===true;
        if(!dialog)makeDialog();
        if(dialog.open)return;
        window.SwitchyardGame?.pause();dialog.showModal();
        showAccess();
    }
    function finishWebReturn(){
        if(!webReturn||ageMode==='restricted'||read(restrictionKey,false)===true)return;
        // Restore the just-declared adult state for THIS completed sign-in
        // round trip only. A future ordinary page reload still asks anew.
        ageMode='adult';cloudLabel();familyActive=false;googleEntry=false;
        if(!dialog)makeDialog();
        if(!dialog.open){window.SwitchyardGame?.pause();dialog.showModal();}
        if(webReturn.proof==='cancelled'){
            clearGoogleFlow();
            googleNotice(txt('Logowanie Google anulowane. Profil nie został zmieniony.','Google sign-in cancelled. Your profile was not changed.'));
            return;
        }
        googleFlow={original:profile,separate:webReturn.separate,pollSecret:webReturn.pollSecret,expires:webReturn.expires,returnProof:webReturn.proof,opened:true,web:true,generation:googleGeneration};
        header();body.append(note(txt('Kończę logowanie…','Finishing sign-in…'),'sw-online-status'));
        body.append(button(txt('Anuluj','Cancel'),googleBack));
        work(googleFinish);
    }
    document.addEventListener('DOMContentLoaded',consumeCoopInvite,{once:true});
    window.addEventListener('message',event=>{
        if(location.origin!=='https://appassets.androidplatform.net'||event.source!==null||typeof event.data!=='string'||!event.data.startsWith('switchyard-coop-invite:'))return;
        receiveCoopInvite(event.data.slice('switchyard-coop-invite:'.length));
    });
    if(webReturn)document.addEventListener('DOMContentLoaded',finishWebReturn,{once:true});
    // A user-pasted or replayed fragment in a running document must never
    // initiate a network request. Legitimate OAuth returns via navigation
    // from the server, which is consumed on document initialization.
    window.addEventListener('hashchange',()=>{if(isWeb&&location.hash.startsWith('#google-return='))consumeWebReturn();});
    // Back from the provider can restore the old page with BFCache. Offer a
    // clean retry rather than leaving a spinner or the abandoned secret.
    window.addEventListener('pageshow',e=>{
        if(e.persisted&&googleFlow?.web&&googleFlow.opened&&dialog?.open){
            clearGoogleFlow();
            googleNotice(txt('Logowanie Google anulowane. Profil nie został zmieniony.','Google sign-in cancelled. Your profile was not changed.'));
        }
    });
    window.addEventListener('online',cloudSchedule);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)cloudSchedule();});
    window.SwitchyardOnline={progressResetReady,progressResetCommitted,open,openGoogle:()=>open(true),openPrivacy,cloudLabel,campaignChanged:cloudSchedule,externalAllowed:adult,closeIfOpen:()=>{if(!dialog?.open)return false;close();return true;},board,begin,leave,restart,racePulse,active:()=>current!==null,config:()=>current?{...current}:null,rotate:(i,sign)=>action({i,sign}),depart:()=>action({depart:true}),tick,finish,status:()=>lastStatus};
})();
