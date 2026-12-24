'use strict';
// Experimental, native-only Saved Games bridge. The normal Android and web
// versions do not connect a port and never call Google Play Games Services.
(() => {
    const countries=['pl','gb','us'], maxBytes=100000;
    const recoveryKey='switchyard:play-games-recovery:1';
    const msg=(pl,en)=>document.documentElement.lang==='en'?en:pl;
    const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
    let bridge=null, task=null, pending=null, opened=false, seq=0, notice='';
    const card=document.getElementById('homePgsBackup');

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
            if(!validLayoutSeed(parsed.layoutSeed)){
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
            if(progress?.version!==1||!validLayoutSeed(progress.layoutSeed)||!equal(cloudNormalizeCampaign(country,progress),progress))throw Error('invalid_backup');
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
    function apply(save,before,recoveryIndex=null){
        if(!window.SwitchyardGame?.cloudSafe?.())throw Error('return_to_menu');
        if(localStorage.getItem('switchyard:campaign-cloud:1')!==null)throw Error('pause_old_backup');
        if(!equal(rawStorage(),before))throw Error('local_changed');
        const existing=current(), recovery=JSON.parse(localStorage.getItem(recoveryKey)||'[]');
        if(!Array.isArray(recovery)||recovery.length>=4&&recoveryIndex===null)throw Error('recovery_storage');
        if(recoveryIndex!==null&&!equal(recovery[recoveryIndex],save))throw Error('recovery_changed');
        // Validate and archive first. Never auto-merge unrelated worlds,
        // overwrite remote snapshots, or evict local recovery copies.
        const merged={...existing.countries};
        for(const [c,remote] of Object.entries(save.countries)){
            const local=existing.countries[c];
            merged[c]=recoveryIndex===null&&local?mergeCloudCampaign(c,local,remote)||remote:remote;
        }
        if(equal(existing.countries,merged))return;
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
    function render(){
        const buttons='<p>'+msg('Opcjonalny zapis postępów w usługach Google Play Games. Google może poprosić o zalogowanie lub zatwierdzenie profilu przez rodzica. Do Google trafiają tylko dane kampanii; nie tworzymy profilu rankingowego na serwerze gry.','Optional backup with Google Play Games. Google may ask for sign-in or parent approval. Only campaign data is sent to Google; no ranked profile is created on the game server.')+'</p>'+
        '<p>'+msg('Wersja pilotażowa: ręczne kopie, nie automatyczna synchronizacja. Możesz nadal grać bez konta.','Pilot: manual copies, not automatic sync. You can still play without an account.')+'</p>'+
        '<p id="pgsNotice" role="status"></p>'+
        choice('pgsSave',msg('Utwórz kopię w Google','Create Google backup'))+
        choice('pgsLoad',msg('Wybierz kopię z Google','Choose Google backup'),false);
        if(!opened){opened=true;show(msg('Google Play Games – kopia kampanii','Google Play Games – campaign backup'),buttons,()=>{opened=false;pending=null;dismiss();});}
        else document.getElementById('content').innerHTML=buttons;
        const status=document.getElementById('pgsNotice');
        status.textContent=notice;
        document.getElementById('pgsSave').disabled=!!task;
        document.getElementById('pgsLoad').disabled=!!task;
        document.getElementById('pgsSave').onclick=()=>start('save');
        document.getElementById('pgsLoad').onclick=()=>start('load');
        if(pending){
            const label=document.createElement('p');
            label.textContent=msg('Kopia: ','Backup: ')+summary(pending.save)+'. '+msg('Zgodne zapisy połączymy. Jeśli różnią się plansze, wybierzemy wskazaną kopię. Obecny zapis zachowamy lokalnie. Brakujące kraje pozostaną bez zmian.','Compatible saves merge. If board layouts differ, the selected backup is used. The current save is preserved locally. Missing countries remain unchanged.');
            status.after(label);
            const restore=document.createElement('button');restore.className='key gold';restore.textContent=msg('Przywróć wybraną kopię','Restore chosen backup');
            restore.onclick=()=>{try{apply(pending.save,pending.before,pending.recoveryIndex??null);pending=null;notice=msg('Przywrócono postępy.','Progress restored.');opened=false;dismiss();open();}catch(e){notice=e.message==='pause_old_backup'?msg('Najpierw wstrzymaj kopię na serwerze gry.','Pause the game server backup first.'):msg('Nie zmieniono kopii. Sprawdź bieżący zapis i miejsce na urządzeniu.','Backup unchanged. Check current progress and device storage.');pending=null;render();}};
            label.after(restore);
        }
        let recovery=[];
        try{recovery=JSON.parse(localStorage.getItem(recoveryKey)||'[]')}catch{}
        if(Array.isArray(recovery)&&recovery.length){
            const node=document.createElement('p');node.textContent=msg('Lokalne kopie odzyskiwania','Local recovery copies');document.getElementById('content').append(node);
            recovery.forEach((v,i)=>{
                const btn=document.createElement('button');btn.className='key';btn.textContent=msg('Podgląd kopii #','Preview copy #')+(i+1);btn.disabled=!!task;
                btn.onclick=()=>{try{pending={save:parse(JSON.stringify(v)),before:rawStorage(),recoveryIndex:i};render()}catch{notice=msg('Nieprawidłowa kopia','Invalid backup');render()}};
                document.getElementById('content').append(btn);
            });
        }
    }
    function open(){if(!bridge||!window.SwitchyardGame?.cloudSafe?.()||opened)return;pending=null;notice='';render();}
    function start(op){
        if(!bridge||!opened||task||!window.SwitchyardGame?.cloudSafe?.())return;
        try{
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
        bridge=event.ports[0];seq=crypto.getRandomValues(new Uint32Array(1))[0];task=null;pending=null;
        bridge.onmessage=({data})=>{
            let r;try{r=JSON.parse(data)}catch{return}
            if(!task||r.id!==task.id)return;
            const finished=task;task=null;
            if(!opened)return;
            if(r.status==='queued'&&finished.op==='save')notice=msg('Kopia przyjęta przez Play Games. Synchronizacja nastąpi w tle.','Play Games accepted the backup. It will sync in the background.');
            else if(r.status==='loaded'&&finished.op==='load'){
                try{pending={save:parse(r.payload),before:finished.before};notice=msg('Kopia pobrana. Wybierz, czy przywrócić.','Backup loaded. Choose whether to restore.');}catch{notice=msg('Kopia nieprawidłowa. Niczego nie zmieniono.','Invalid backup. Nothing changed.');}
            }else notice=msg('Nie wykonano operacji. Sprawdź profil, zgodę i połączenie.','Operation not completed. Check profile, approval and connection.');
            render();
        };
        card.hidden=false;
        document.getElementById('pgsBackupTitle').textContent=msg('Kopia w Play Games','Play Games backup');
        document.getElementById('pgsBackupHint').textContent=msg('Zapis i odzyskiwanie kampanii','Save and restore campaigns');
        card.onclick=open;
    });
})();
