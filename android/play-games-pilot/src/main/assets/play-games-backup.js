'use strict';
// Experimental, native-only Saved Games bridge. The normal Android and web
// versions do not connect a port and never call Google Play Games Services.
(() => {
    const countries=['pl','gb','us'], maxBytes=100000;
    const recoveryKey='switchyard:play-games-recovery:1', pauseKey='switchyard:pgs-sync-paused:1';
    // Store only the exact old opt-in value, never the old credentials. The
    // old server is not contacted and its copy is not changed by this handoff.
    const legacyKey='switchyard:campaign-cloud:1', parkedLegacyKey='switchyard:play-games-parked-legacy:1';
    const msg=(pl,en)=>document.documentElement.lang==='en'?en:pl;
    const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
    let bridge=null, task=null, pending=null, opened=false, seq=0, notice='', discard=null, handoff=null, authenticated='checking', autoCapable=false, autoStatus='', lastAuto=0, autoFingerprint=null, autoBlocked=false, storeBuild=false;
    let developerAllowed=false;
    const card=document.getElementById('homePgsBackup');
    if(!card||window.SwitchyardPlayGamesPilot!==true)return;

    function current() {
        const save={format:'switchyard-campaign-backup',version:1,countries:{}};
        for(const country of countries){
            const raw=localStorage.getItem(campaignStorageKey(country));
            if(raw===null)continue;
            const parsed=JSON.parse(raw);
            if(parsed?.version!==1)throw Error('invalid_local_save');
            const normalized=cloudNormalizeCampaign(country,parsed);
            // Old layout migration must be committed before serializing so the
            // original board identity is preserved on subsequent devices.
            if(!equal(normalized,parsed)){
                localStorage.setItem(campaignStorageKey(country),JSON.stringify(normalized));
            }
            save.countries[country]=normalized;
        }
        // Canonical progression only: no age, driver, auth, room tokens, name,
        // country selection, device IDs or unrelated WebView storage.
        return save;
    }
    function parse(raw){
        if(typeof raw!=='string'||new TextEncoder().encode(raw).length>maxBytes)throw Error('invalid_backup');
        const save=JSON.parse(raw);
        if(!exact(save,['format','version','countries'])||save.format!=='switchyard-campaign-backup'||save.version!==1||
            !save.countries||typeof save.countries!=='object'||Array.isArray(save.countries)||Object.keys(save.countries).some(k=>!countries.includes(k)))throw Error('invalid_backup');
        for(const [country,progress] of Object.entries(save.countries)){
            if(progress?.version!==1||!validLayoutSeed(progress.layoutSeed))throw Error('invalid_backup');
            const normalized=cloudNormalizeCampaign(country,progress);
            if(!equal(normalized,progress)){
                // Accept only exact canonical old data; migrate it through the
                // same version-aware normalizer as regular campaigns.
                const previous=withCampaignCountry(country,()=>createCampaignProgress(progress,progress.workshopVersion||1,progress.geometryVersion||1));
                if(!equal(previous,progress))throw Error('invalid_backup');
                save.countries[country]=normalized;
            }
        }
        return save;
    }
    function summary(save){
        return countries.map(c=>{
            const routes=Object.values(save.countries[c]?.routes||{}).flat();
            return c.toUpperCase()+': '+routes.length+' '+msg('tras','routes')+' · '+routes.reduce((n,r)=>n+r.stars,0)+' ★';
        }).join(' / ');
    }
    function rawStorage(){
        return Object.fromEntries(countries.map(c=>[c,localStorage.getItem(campaignStorageKey(c))]));
    }
    function legacyState(){return {active:localStorage.getItem(legacyKey),parked:localStorage.getItem(parkedLegacyKey)};}
    function changeLegacy(action,expected){
        const state=legacyState();
        if(!equal(state,expected))throw Error('legacy_changed');
        if(action==='pause'){
            if(state.active===null||(state.parked!==null&&state.parked!==state.active))throw Error('legacy_changed');
            // Write and verify the reversible local copy FIRST. A quota error
            // or interruption leaves the original opt-in intact.
            localStorage.setItem(parkedLegacyKey,state.active);
            if(localStorage.getItem(parkedLegacyKey)!==state.active||localStorage.getItem(legacyKey)!==state.active)throw Error('legacy_changed');
            localStorage.removeItem(legacyKey);
            if(localStorage.getItem(legacyKey)!==null)throw Error('legacy_changed');
        }else if(action==='resume'){
            if(state.active!==null||state.parked===null)throw Error('legacy_changed');
            localStorage.setItem(legacyKey,state.parked);
            if(localStorage.getItem(legacyKey)!==state.parked||localStorage.getItem(parkedLegacyKey)!==state.parked)throw Error('legacy_changed');
            localStorage.removeItem(parkedLegacyKey);
        }else throw Error('legacy_changed');
    }
    function previousCopies(state){
        // The old product kept local conflict copies by exact opt-in alias
        // and country. Read only those local copies; never enumerate account
        // storage or call the old API. The alias is not displayed or sent.
        let alias;try{alias=JSON.parse(state.active??state.parked);}catch{return [];}
        if(typeof alias!=='string'||!/^Rail-[0-9A-F]{12}$/.test(alias))return [];
        const copies=[];
        for(const country of countries){
            const key='switchyard:campaign-cloud-recovery:1:'+alias+':'+country;
            const raw=localStorage.getItem(key);
            let records;try{records=JSON.parse(raw);}catch{continue;}
            if(!Array.isArray(records))continue;
            for(const [index,entry] of records.slice(0,4).entries()){
                try{
                    const save=parse(JSON.stringify({format:'switchyard-campaign-backup',version:1,countries:{[country]:entry}}));
                    copies.push({country,index,key,raw,save});
                }catch{}
            }
        }
        return copies;
    }
    function apply(save,before,recoveryIndex=null,previousSource=null){
        if(!window.SwitchyardGame?.cloudSafe?.())throw Error('return_to_menu');
        if(legacyState().active!==null)throw Error('pause_old_backup');
        if(previousSource&&localStorage.getItem(previousSource.key)!==previousSource.raw)throw Error('recovery_changed');
        if(!equal(rawStorage(),before))throw Error('local_changed');
        const existing=current(), recovery=JSON.parse(localStorage.getItem(recoveryKey)||'[]');
        if(!Array.isArray(recovery))throw Error('recovery_storage');
        if(recoveryIndex!==null&&!equal(parse(JSON.stringify(recovery[recoveryIndex])),save))throw Error('recovery_changed');
        // Validate and archive first. Never auto-merge unrelated worlds,
        // overwrite remote snapshots, or evict local recovery copies.
        const merged={...existing.countries};
        for(const [c,remote] of Object.entries(save.countries)){
            const local=existing.countries[c];
            merged[c]=recoveryIndex===null&&!previousSource&&local?mergeCloudCampaign(c,local,remote)||remote:remote;
        }
        if(equal(existing.countries,merged))return;
        if(recovery.length>=4&&recoveryIndex===null)throw Error('recovery_storage');
        const next=recovery.filter((_,i)=>i!==recoveryIndex);
        next.push(existing);
        localStorage.setItem(recoveryKey,JSON.stringify(next));
        try{
            for(const [c,progress] of Object.entries(merged))localStorage.setItem(campaignStorageKey(c),JSON.stringify(progress));
        }catch(e){
            // Preserve the recovery copy even if rollback itself is blocked by
            // storage quota. No cloud snapshot is altered by importing.
            for(const c of countries){
                try{if(before[c]===null)localStorage.removeItem(campaignStorageKey(c));else localStorage.setItem(campaignStorageKey(c),before[c]);}catch{}
            }
            throw e;
        }
        window.SwitchyardGame.cloudReload();
    }
    function renderLegacyHandoff(status,state){
        if(state.active===null&&state.parked===null)return;
        const panel=document.createElement('section');
        panel.id='pgsLegacyHandoff';
        const title=document.createElement('h3');
        title.textContent=msg('Przeniesienie starej kopii','Previous backup handoff');
        const detail=document.createElement('p');
        detail.textContent=state.active!==null?
            msg('Na tym urządzeniu jest włączona starsza kopia na serwerze gry. W pilotażu można ją wstrzymać lokalnie przed przywróceniem postępów. Dotychczasowe kampanie, Turysta, konto, ranking i kopia na serwerze pozostają nienaruszone.',
                'The previous game-server backup is enabled on this device. Pause its local setting before restoring in this pilot. Existing campaigns, Tourist progress, account, rankings and server backup stay intact.'):
            msg('Stara kopia jest wstrzymana tylko na tym urządzeniu. Możesz przywrócić poprzednie ustawienie dla starszej wersji gry. Pilotaż nie nawiązuje połączenia ze starym kontem.',
                'The previous backup is paused on this device only. You can restore the old setting for the earlier game version. This pilot does not connect to the old account.');
        if(state.active!==null&&state.parked!==null&&state.active!==state.parked)detail.textContent=msg('Są dwa różne starsze ustawienia. Nie nadpiszemy żadnego. Zarządzaj aktywną kopią w starszej wersji gry.', 'Two different previous settings exist. Neither will be overwritten. Manage the active backup in the earlier game version.');
        panel.append(title,detail);
        if(handoff){
            const explanation=document.createElement('p');
            explanation.textContent=handoff.action==='pause'?
                msg('Wstrzymać tylko ustawienie starej kopii? Nie usuwamy danych ani konta; można je później wznowić.',
                    'Pause only the previous backup setting? No progress or account data will be deleted; you can resume it later.'):
                msg('Przywrócić poprzednie ustawienie? W pilotażu nie uruchomi to żadnej synchronizacji; starsza wersja gry będzie mogła z niego skorzystać.',
                    'Restore the previous setting? This starts no sync in the pilot; the earlier game version can use it.');
            const yes=document.createElement('button');yes.className='key';
            yes.textContent=handoff.action==='pause'?msg('Tak, wstrzymaj lokalnie','Yes, pause on this device'):msg('Tak, przywróć ustawienie','Yes, restore setting');
            const cancel=document.createElement('button');cancel.className='key gold';cancel.textContent=msg('Anuluj zmianę','Cancel handoff');
            yes.onclick=()=>{
                try{
                    changeLegacy(handoff.action,handoff.before);
                    notice=handoff.action==='pause'?msg('Wstrzymano starą kopię lokalnie. Dane i konto są zachowane.','Previous backup paused locally. Data and account are preserved.'):
                        msg('Przywrócono stare ustawienie. Pilotaż nie synchronizuje starej kopii.','Previous setting restored. The pilot does not sync the old backup.');
                }catch{notice=msg('Nie udało się dokończyć zmiany. Sprawdź ustawienia i spróbuj ponownie.','Could not finish the handoff. Check the setting and try again.');}
                handoff=null;render();
            };
            cancel.onclick=()=>{handoff=null;render();};
            panel.append(explanation,yes,cancel);
        }else{
            const toggle=document.createElement('button');toggle.className='key';
            const action=state.active!==null?'pause':'resume';
            toggle.textContent=action==='pause'?msg('Wstrzymaj starą kopię lokalnie','Pause previous backup on this device'):
                msg('Przywróć stare ustawienie','Restore previous backup setting');
            toggle.disabled=!!task||!!discard||(state.active!==null&&state.parked!==null&&state.active!==state.parked);
            toggle.onclick=()=>{handoff={action,before:state};render();};
            panel.append(toggle);
        }
        status.after(panel);
        const copies=previousCopies(state);
        if(copies.length){
            const heading=document.createElement('h3');heading.textContent=msg('Starsze lokalne kopie odzyskiwania','Previous local recovery copies');
            const note=document.createElement('p');
            note.textContent=msg('Możesz przywrócić lokalną kopię wybranego kraju. Obecną kampanię zachowamy w lokalnych kopiach pilotażu. Starsza kopia i Turysta pozostaną bez zmian.',
                'Restore a previous local copy of one country. Your current campaigns will be preserved in the pilot recovery copies. The old copy and Tourist progress will not change.');
            document.getElementById('content').append(heading,note);
            for(const source of copies){
                const btn=document.createElement('button');btn.className='key';
                btn.textContent=msg('Podgląd starszej kopii ','Preview previous copy ')+source.country.toUpperCase()+' #'+(source.index+1);
                btn.disabled=!!task||!!discard||!!handoff;
                btn.onclick=()=>{pending={save:source.save,before:rawStorage(),previousSource:{key:source.key,raw:source.raw}};render();};
                document.getElementById('content').append(btn);
            }
        }
    }
    // Automatic sync is only enabled by the configured native pilot. Poll local
    // committed progress, not the live board. Restore only in an idle main menu;
    // incompatible worlds and storage errors never cause an automatic write.
    function idleMenu(){return window.SwitchyardGame?.cloudAutoSafe?.()&&!document.querySelector('dialog[open]');}
    function syncPaused(){return localStorage.getItem(pauseKey)==='yes';}
    function automaticLabel(){if(syncPaused())return msg('Synchronizacja wstrzymana','Sync paused');if(legacyState().active!==null)return msg('Starszy zapis — otwórz ustawienia','Previous backup — open settings');return autoStatus||msg('Synchronizacja kampanii w tle','Campaign sync in background');}
    function autoUi(status){autoStatus=status;updateAuthUI();}
    function autoRequest(op,payload=null,before=null){
        const id=++seq;task={id,op,before,payload};
        bridge.postMessage(JSON.stringify({id,op,payload}));
    }
    function autoTick(force=false){
        if(!autoCapable||!bridge||authenticated!==true||task||opened||autoBlocked||syncPaused()||document.hidden||legacyState().active!==null)return;
        try{
            const fingerprint=JSON.stringify(rawStorage());
            // Throttle reads; refresh periodically at the menu even if no local save changed.
            if(!force&&(Date.now()-lastAuto<5000||(fingerprint===autoFingerprint&&(!idleMenu()||Date.now()-lastAuto<45000))))return;
            if(!force&&!idleMenu()&&autoFingerprint===null)return;
            lastAuto=Date.now();autoUi(msg('Synchronizuję postępy…','Syncing progress…'));
            autoRequest('autoRead',null,rawStorage());
        }catch{task=null;autoUi(msg('Zapis lokalny; synchronizacja niedostępna','Saved locally; sync unavailable'));}
    }
    function autoFinish(r,finished){
        if(authenticated!==true||syncPaused()||legacyState().active!==null){autoFingerprint=null;return;}
        if(r.status==='accountChanged'||r.status==='conflict'||r.status==='legacyChoices'){
            autoBlocked=true;
            autoUi(r.status==='accountChanged'?msg('Zmieniono profil. Zapis lokalny chroniony.','Profile changed. Local save protected.'):
                msg('Różne kopie postępu. Potrzebny wybór w odzyskiwaniu.','Different saves. Choose a recovery copy.'));return;
        }
        if(finished.op==='autoWrite'){
            if(r.status==='autoQueued'){
                autoFingerprint=JSON.stringify(finished.before);autoUi(msg('Zapis przyjęty przez Play Games','Save accepted by Play Games'));
            }else{autoFingerprint=null;autoUi(msg('Zapis lokalny; ponowię synchronizację','Saved locally; sync will retry'));}
            return;
        }
        if(!['autoLoaded','autoLegacy','autoEmpty'].includes(r.status)){
            autoFingerprint=null;autoUi(msg('Zapis lokalny; ponowię synchronizację','Saved locally; sync will retry'));return;
        }
        try{
            const local=current(), before=rawStorage();
            const remote=r.status==='autoEmpty'?{...local,countries:{}}:parse(r.payload);
            const merged={...local,countries:{...local.countries}};
            for(const [country,progress] of Object.entries(remote.countries)){
                const here=local.countries[country];
                const joined=here?mergeCloudCampaign(country,here,progress):progress;
                if(!joined){autoBlocked=true;autoUi(msg('Różne światy kampanii. Wybierz kopię w odzyskiwaniu.','Different campaign worlds. Choose a recovery copy.'));return;}
                merged.countries[country]=joined;
            }
            // Do not change a board while it is being played or another dialog is open.
            if(!equal(local.countries,merged.countries)){
                if(!idleMenu()){autoFingerprint=null;autoUi(msg('Postęp z Google czeka na powrót do menu','Google progress waits for the main menu'));return;}
                // Merging compatible progress is monotone. No destructive replacement,
                // and no consumption of the four explicit recovery slots.
                try{for(const [country,p] of Object.entries(merged.countries))localStorage.setItem(campaignStorageKey(country),JSON.stringify(p));}
                catch(e){for(const c of countries){try{if(before[c]===null)localStorage.removeItem(campaignStorageKey(c));else localStorage.setItem(campaignStorageKey(c),before[c]);}catch{}}throw e;}
                window.SwitchyardGame.cloudReload();
            }
            const final=current(), raw=JSON.stringify(final);
            parse(raw);
            // Never upload a new empty campaign over an existing checkpoint.
            if((equal(final.countries,remote.countries)&&r.status==='autoLoaded')||(r.status==='autoEmpty'&&Object.values(final.countries).every(cloudCampaignEmpty))){
                autoFingerprint=JSON.stringify(rawStorage());autoUi(msg('Postępy zsynchronizowane','Progress synced'));return;
            }
            autoRequest('autoWrite',raw,rawStorage());
        }catch{task=null;autoFingerprint=null;autoBlocked=true;autoUi(msg('Nieprawidłowa kopia lub brak miejsca. Zapis lokalny zachowany.','Invalid backup or insufficient storage. Local save preserved.'));}
    }
    function updateAuthUI(){
        const connected=authenticated===true;
        document.getElementById('pgsBackupTitle').textContent=connected?(autoCapable?msg('Play Games','Play Games'):msg('Kopia kampanii','Campaign backup')):msg('Zaloguj się do Play Games','Sign in to Play Games');
        document.getElementById('pgsBackupHint').textContent=connected?(autoCapable?automaticLabel():msg('Połączono z Play Games','Connected to Play Games')):(autoCapable?msg('Zapisuj postępy na wszystkich urządzeniach','Keep your progress across devices'):msg('Opcjonalna kopia kampanii','Optional campaign backup'));
        if(!opened)return;
        const login=document.getElementById('pgsConnect'),connection=document.getElementById('pgsConnection');
        if(!login||!connection)return;
        const hadFocus=document.activeElement===login;
        login.hidden=connected;
        login.disabled=connected||!bridge||!!task||!!discard||!!handoff;
        connection.textContent=connected?(autoCapable?automaticLabel():msg('Połączono z Play Games. Możesz utworzyć kopię.','Connected to Play Games. You can create a backup.')):
            authenticated===false?msg('Nie połączono z Play Games.','Not connected to Play Games.'):
                bridge?(authenticated==='checking'?msg('Sprawdzam połączenie z Play Games…','Checking Play Games connection…'):
                msg('Nie udało się potwierdzić połączenia.','Could not confirm connection.')):'';
        if(connected&&hadFocus)document.getElementById('close')?.focus({preventScroll:true});
    }
    function render(){
        const buttons='<p>'+msg('Opcjonalny zapis w usługach Google Play Games. Google obsługuje uwierzytelnianie, może rozpoznać istniejący profil przy starcie i zbiera dane diagnostyczne oraz analityczne. Zapis kampanii przypisuje do profilu Play Games. Nie tworzymy konta ani profilu rankingowego na serwerze gry.','Optional save with Google Play Games. Google handles authentication, may recognise an existing profile at launch, and collects analytics and diagnostics. Campaign saves are linked to your Play Games profile. No game-server account or ranked profile is created.')+'</p>'+
        '<p>'+(autoCapable?msg('Po zalogowaniu kampanie synchronizują się automatycznie z profilem Play Games, także na drugim urządzeniu. Grasz również bez konta. Zarządzanie kopiami w Google wstrzymuje automatyczną synchronizację, aby usunięty zapis nie odtworzył się sam.','Once signed in, campaigns sync automatically with your Play Games profile across devices. You can play without an account. Managing Google saves pauses sync to avoid recreating a deleted save.'):msg('Wersja pilotażowa: ręczne kopie, nie automatyczna synchronizacja. Możesz nadal grać bez konta. W tym pilotażu publiczny ranking i stare konta są wyłączone; anonimowy tryb rodzinny działa.','Pilot: manual copies, not automatic sync. You can still play without an account. Public rankings and old server accounts are disabled in this pilot; anonymous family play remains.'))+'</p>'+
        '<p id="pgsConnection" role="status"></p><p id="pgsNotice" role="status"></p>'+
        choice('pgsConnect',msg('Zaloguj się do Play Games','Sign in to Play Games'))+
        (autoCapable?'<details><summary>'+msg('Opcje odzyskiwania','Recovery options')+'</summary>':'')+
        choice('pgsSave',autoCapable?msg('Zapis awaryjny','Manual recovery checkpoint'):msg('Utwórz kopię w Google','Create Google backup'))+
        choice('pgsLoad',autoCapable?msg('Zarządzaj kopiami w Google','Manage Google saves'):msg('Wybierz kopię z Google','Choose Google backup'),false)+(autoCapable?'</details>':'');
        if(!opened){opened=true;show(autoCapable?'Google Play Games':msg('Google Play Games – kopia kampanii','Google Play Games – campaign backup'),buttons,()=>{opened=false;pending=null;discard=null;handoff=null;dismiss();});}
        else document.getElementById('content').innerHTML=buttons;
        const status=document.getElementById('pgsNotice');
        status.textContent=notice;
        if(autoCapable&&syncPaused()&&localStorage.getItem('switchyard:progress-reset:1')===JSON.stringify('yes'))status.after(Object.assign(document.createElement('p'),{textContent:msg('Postępy na urządzeniu zostały zresetowane. Wznowienie może odzyskać wcześniejszą kopię z Google.','Device progress was reset. Resuming sync may restore your earlier Google save.')}));
        if(autoCapable){const toggle=document.createElement('button');toggle.className='key';toggle.id='pgsSyncPause';toggle.textContent=syncPaused()?msg('Wznów synchronizację','Resume sync'):msg('Wstrzymaj synchronizację','Pause sync');toggle.disabled=!!task;toggle.onclick=()=>{try{if(syncPaused()){localStorage.removeItem(pauseKey);autoFingerprint=null;}else localStorage.setItem(pauseKey,'yes');notice='';render();}catch{notice=msg('Nie udało się zmienić ustawienia.','Could not change preference.');render();}};status.after(toggle);}
        const state=legacyState();
        if(handoff&&!equal(handoff.before,state)){handoff=null;notice=msg('Ustawienie zmieniło się. Spróbuj ponownie.','The setting changed. Try again.');status.textContent=notice;}
        renderLegacyHandoff(status,state);
        document.getElementById('pgsConnect').onclick=()=>start('connect');
        document.getElementById('pgsSave').disabled=!bridge||!!task||!!discard||!!handoff;
        document.getElementById('pgsLoad').disabled=!bridge||!!task||!!discard||!!handoff;
        document.getElementById('pgsSave').onclick=()=>start('save');
        document.getElementById('pgsLoad').onclick=()=>start('load');
        updateAuthUI();
        if(pending){
            const label=document.createElement('p');
            label.textContent=msg('Kopia: ','Backup: ')+summary(pending.save)+'. '+msg('Zgodne zapisy połączymy. Jeśli różnią się plansze, wybierzemy wskazaną kopię. Obecny zapis zachowamy lokalnie. Brakujące kraje pozostaną bez zmian.','Compatible saves merge. If board layouts differ, the selected backup is used. The current save is preserved locally. Missing countries remain unchanged.');
            status.after(label);
            const restore=document.createElement('button');restore.className='key gold';restore.disabled=!!discard||!!handoff||state.active!==null;restore.textContent=msg('Przywróć wybraną kopię','Restore chosen backup');
            restore.onclick=()=>{try{apply(pending.save,pending.before,pending.recoveryIndex??null,pending.previousSource??null);autoBlocked=false;autoFingerprint=null;pending=null;notice=msg('Przywrócono postępy.','Progress restored.');opened=false;dismiss();render();}catch(e){notice=e.message==='pause_old_backup'?msg('Najpierw wstrzymaj kopię na serwerze gry.','Pause the game server backup first.'):msg('Nie zmieniono kopii. Sprawdź bieżący zapis i miejsce na urządzeniu.','Backup unchanged. Check current progress and device storage.');if(e.message==='recovery_storage'){notice=msg('Cztery kopie lokalne zajęte. Wybierz kopię do usunięcia przed przywróceniem.','Four local recovery copies are stored. Choose one to discard before restoring.');}else pending=null;render();}};
            label.after(restore);
        }
        let recovery=[];
        try{recovery=JSON.parse(localStorage.getItem(recoveryKey)||'[]')}catch{}
        if(discard){
            const warning=document.createElement('p');warning.textContent=msg('Trwale usunąć lokalną kopię #','Permanently discard local recovery copy #')+(discard.index+1)+'?';
            const yes=document.createElement('button');yes.className='key';yes.textContent=msg('Tak, usuń kopię','Yes, discard copy');
            const no=document.createElement('button');no.className='key gold';no.textContent=msg('Anuluj usunięcie','Cancel discard');
            yes.onclick=()=>{
                try{
                    const latest=JSON.parse(localStorage.getItem(recoveryKey)||'[]');
                    if(!equal(latest,discard.copies))throw Error('changed');
                    localStorage.setItem(recoveryKey,JSON.stringify(latest.filter((_,index)=>index!==discard.index)));
                    if(pending?.recoveryIndex!==undefined)pending=null;
                    notice=msg('Usunięto wybraną kopię lokalną.','Selected local copy discarded.');
                }catch{notice=msg('Nie usunięto kopii.','Copy was not discarded.');}
                discard=null;render();
            };
            no.onclick=()=>{discard=null;render();};
            document.getElementById('content').append(warning,yes,no);
        }
        if(Array.isArray(recovery)&&recovery.length){
            const node=document.createElement('p');node.textContent=msg('Lokalne kopie odzyskiwania','Local recovery copies');document.getElementById('content').append(node);
            recovery.forEach((v,i)=>{
                const btn=document.createElement('button');btn.className='key';btn.textContent=msg('Podgląd kopii #','Preview copy #')+(i+1);btn.disabled=!!task||!!discard||!!handoff;
                btn.onclick=()=>{try{pending={save:parse(JSON.stringify(v)),before:rawStorage(),recoveryIndex:i};render()}catch{notice=msg('Nieprawidłowa kopia','Invalid backup');render()}};
                document.getElementById('content').append(btn);
                const remove=document.createElement('button');remove.className='key';
                remove.textContent=msg('Usuń kopię #','Discard copy #')+(i+1);remove.disabled=!!task||!!discard||!!handoff;
                remove.onclick=()=>{discard={index:i,copies:recovery};render();};
                document.getElementById('content').append(remove);
            });
        }
    }
    function open(){if(!window.SwitchyardGame?.cloudSafe?.()||opened)return;pending=null;notice=bridge?'':msg('Pilot bez konfiguracji Google. Możesz grać bez konta.','Pilot without Google configuration. You can play without an account.');render();}
    function start(op){
        if(!bridge||!opened||task||discard||handoff||(op==='connect'&&authenticated===true)||!window.SwitchyardGame?.cloudSafe?.())return;
        try{
            if(op==='load'&&autoCapable)localStorage.setItem(pauseKey,'yes');
            const payload=op==='save'?JSON.stringify(current()):null;
            if(payload)parse(payload);
            const id=++seq;task={id,op,before:rawStorage()};
            bridge.postMessage(JSON.stringify({id,op,payload}));
            notice=msg('Czekam na Google Play Games…','Waiting for Google Play Games…');pending=null;render();
        }catch{task=null;notice=msg('Nie udało się przygotować kopii.','Could not prepare backup.');render();}
    }
    window.addEventListener('message',event=>{
        if(location.origin!=='https://appassets.androidplatform.net'||(event.origin!=='https://appassets.androidplatform.net'&&event.origin!=='')||event.data!=='switchyard-play-games-pilot'||event.ports.length!==1)return;
        if(bridge)bridge.close();
        bridge=event.ports[0];seq=crypto.getRandomValues(new Uint32Array(1))[0];task=null;pending=null;authenticated='checking';developerAllowed=false;window.SwitchyardGame?.developerAccessChanged?.();autoCapable=false;autoFingerprint=null;autoBlocked=false;autoStatus='';
        const incomingPort=bridge;
        bridge.onmessage=({data})=>{
            if(bridge!==incomingPort)return;
            let r;try{r=JSON.parse(data)}catch{return}
            if(r?.type==='developerState'&&typeof r.authorized==='boolean'){
                const next=r.authorized===true&&authenticated===true&&storeBuild;
                if(next!==developerAllowed){developerAllowed=next;window.SwitchyardGame?.developerAccessChanged?.();}
                return;
            }
            if(r?.type==='authState'&&(r.authenticated===null||typeof r.authenticated==='boolean')){
                const was=authenticated;authenticated=r.authenticated;autoCapable=r.automatic===true;storeBuild=r.store===true;if((authenticated!==true||!storeBuild)&&developerAllowed){developerAllowed=false;window.SwitchyardGame?.developerAccessChanged?.();}if(was!==authenticated){autoFingerprint=null;if(authenticated!==true){autoBlocked=false;autoStatus='';}}updateAuthUI();if(authenticated===true&&was!==true)setTimeout(()=>autoTick(true),50);return;
            }
            if(!task||r.id!==task.id)return;
            const finished=task;task=null;
            if(finished.op==='autoRead'||finished.op==='autoWrite'){autoFinish(r,finished);if(opened)render();return;}
            if(r.status==='connected'&&finished.op==='connect'){authenticated=true;updateAuthUI();if(autoCapable){if(opened){opened=false;dismiss();}setTimeout(()=>autoTick(true),50);return;}}
            if(!opened)return;
            if(r.status==='connected'&&finished.op==='connect')notice='';
            else if(r.status==='queued'&&finished.op==='save')notice=msg('Kopia przyjęta przez Play Games. Synchronizacja nastąpi w tle.','Play Games accepted the backup. It will sync in the background.');
            else if(r.status==='loaded'&&finished.op==='load'){
                try{pending={save:parse(r.payload),before:finished.before};notice=msg('Kopia pobrana. Wybierz, czy przywrócić.','Backup loaded. Choose whether to restore.');}catch{notice=msg('Kopia nieprawidłowa. Niczego nie zmieniono.','Invalid backup. Nothing changed.');}
            }else notice=msg('Nie wykonano operacji. Sprawdź profil, zgodę i połączenie.','Operation not completed. Check profile, approval and connection.');
            render();
        };
        updateAuthUI();
        if(opened)render();
    });
    // Shared settings reset must not race an in-flight native operation. The
    // caller persists pauseKey before committing new empty campaign progress.
    window.SwitchyardPlayGamesBackup={
        developerAuthorized:()=>developerAllowed&&authenticated===true&&storeBuild,
        developerPairAvailable:()=>!!bridge&&authenticated===true&&storeBuild&&!developerAllowed,
        developerPair:()=>{if(bridge&&authenticated===true&&storeBuild&&!developerAllowed)bridge.postMessage(JSON.stringify({type:'developerPair'}));},
        progressResetReady:()=>!task&&!opened&&!pending&&!discard&&!handoff,progressResetCommitted:()=>{autoFingerprint=null;autoStatus='';updateAuthUI();}};
    card.onclick=open;
    setInterval(()=>autoTick(),2000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoTick(true)});
    updateAuthUI();
})();
