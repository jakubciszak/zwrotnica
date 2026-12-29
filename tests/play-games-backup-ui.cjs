'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const origin='https://appassets.androidplatform.net';
test('Play Games pilot works with mock native channel, keeps family identity private, validates and previews before restoring', {timeout:60000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const external=[],errors=[];
    try{
        await context.route('**/*',async route=>{
            const url=new URL(route.request().url());
            if(url.origin!==origin){external.push(url.origin);return route.abort();}
            const f=url.pathname.split('/').pop();
            if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(f))return route.abort();
            const pgs=f.startsWith('play-games-');
            let content=await fs.readFile(pgs?path.join(__dirname,'../android/play-games-pilot/src/main/assets',f):path.join(__dirname,'..',f));
            if(f==='index.html')content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
            return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:content});
        });
        await context.addInitScript(()=>{
            localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-AAAAAAAAAAAA',token:'a'.repeat(64)}));
            localStorage.setItem('private-test-marker','never-export');
        });
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.goto(origin+'/assets/index.html');
        await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homePgsBackup').isVisible(),true);
        assert.equal(await page.locator('#homeGoogle').isHidden(),true);
        await page.locator('#homeOnline').tap();
        await page.getByRole('heading',{name:'Play online',exact:true}).waitFor();
        await page.getByRole('button',{name:'Play daily challenge',exact:true}).waitFor();
        assert.equal(await page.getByRole('button',{name:'New duel',exact:true}).count(),1);
        assert.equal(await page.getByRole('button',{name:'Live co-op',exact:true}).count(),1);
        assert.deepEqual(external,[]);
        assert.equal(await page.getByLabel('Date of birth').count(),0);
        await page.getByRole('button',{name:'Return to game'}).tap();
        await page.locator('#homePgsBackup').tap();
        assert.equal(await page.locator('#pgsConnect').isDisabled(),true);
        await page.locator('#close').tap();
        assert.equal(await page.evaluate(()=>localStorage.getItem('switchyard:online:restriction:1')),null);
        assert.equal(await page.evaluate(()=>window.SwitchyardOnline.externalAllowed()),false);
        await page.evaluate(()=>{
            const demo=cloudNormalizeCampaign('pl',{version:1,layoutSeed:729,locomotiveUnlockVersion:2,routes:{city:[{stars:3,points:100}]},retainedLocomotives:[],legacyRouteCounts:{},last:{id:'city',stage:1},skin:'classic',equipment:{},upgrades:[]});
            localStorage.setItem(campaignStorageKey('pl'),JSON.stringify(demo));
            window.SwitchyardGame.cloudReload();
            window.mockRequests=[];
            const channel=new MessageChannel();
            window.mockPort=channel.port1;
            channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
            window.dispatchEvent(new MessageEvent('message',{origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));
        });
        await page.locator('#homePgsBackup').waitFor({state:'visible'});
        await page.locator('#homePgsBackup').tap();
        await page.getByText('Pilot: manual copies, not automatic sync.',{exact:false}).waitFor();
        assert.equal(await page.locator('#pgsLegacyHandoff').count(),0);
        assert.deepEqual(await page.evaluate(()=>window.mockRequests),[]);
        await page.locator('#pgsConnect').tap();
        await page.waitForFunction(()=>window.mockRequests.length===1);
        let auth=await page.evaluate(()=>window.mockRequests[0]);
        assert.equal(auth.op,'connect');
        assert.equal(auth.payload,null);
        await page.evaluate(id=>window.mockPort.postMessage(JSON.stringify({id,status:'denied'})),auth.id);
        await page.getByText('Operation not completed.',{exact:false}).waitFor();
        await page.locator('#pgsConnect').tap();
        await page.waitForFunction(()=>window.mockRequests.length===2);
        auth=await page.evaluate(()=>window.mockRequests[1]);
        await page.evaluate(id=>window.mockPort.postMessage(JSON.stringify({id,status:'connected'})),auth.id);
        await page.getByText('Connected to Play Games. You can create a backup.',{exact:true}).waitFor();
        assert.equal(await page.locator('#pgsConnect').isHidden(),true);
        assert.equal(await page.locator('#pgsSave').isEnabled(),true);
        assert.equal(await page.locator('#pgsLoad').isEnabled(),true);
        await page.locator('#close').tap();
        assert.equal(await page.locator('#pgsBackupTitle').textContent(),'Campaign backup');
        assert.equal(await page.locator('#pgsBackupHint').textContent(),'Connected to Play Games');
        // A newly bound native port must not reuse a stale login result.
        await page.evaluate(()=>{
            const channel=new MessageChannel();
            window.mockPort=channel.port1;
            channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
            window.dispatchEvent(new MessageEvent('message',{origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));
        });
        assert.equal(await page.locator('#pgsBackupTitle').textContent(),'Sign in to Play Games');
        // Passive native authentication (app restart/resume) updates the menu
        // without any interactive sign-in request or stored identity.
        await page.evaluate(()=>window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated:true})));
        await page.waitForFunction(()=>document.getElementById('pgsBackupTitle').textContent==='Campaign backup');
        assert.equal(await page.locator('#pgsBackupTitle').textContent(),'Campaign backup');
        await page.locator('#homePgsBackup').tap();
        assert.equal(await page.locator('#pgsConnect').isHidden(),true);
        await page.evaluate(()=>window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated:false})));
        await page.locator('#pgsConnect').waitFor({state:'visible'});
        assert.equal(await page.locator('#pgsBackupTitle').textContent(),'Sign in to Play Games');
        await page.evaluate(()=>window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated:null})));
        await page.getByText('Could not confirm connection.',{exact:true}).waitFor();
        assert.equal(await page.locator('#pgsConnect').isVisible(),true);
        await page.evaluate(()=>window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated:true})));
        await page.locator('#pgsConnect').waitFor({state:'hidden'});
        assert.equal(await page.evaluate(()=>window.mockRequests.length),2);
        await page.evaluate(()=>window.mockRequests=[]);
        await page.locator('#pgsSave').tap();
        await page.waitForFunction(()=>window.mockRequests.length===1);
        let sent=await page.evaluate(()=>window.mockRequests[0]);
        assert.equal(sent.op,'save');
        const snapshot=JSON.parse(sent.payload);
        assert.equal(snapshot.countries.pl.layoutSeed,729);
        assert.equal(snapshot.countries.pl.routes.city[0].stars,3);
        assert.deepEqual(Object.keys(snapshot),['format','version','countries']);
        assert.doesNotMatch(sent.payload,/never-export|Rail-AAAA|aaaaaaaaaaaa|profile|ageMode/);
        await page.evaluate(id=>window.mockPort.postMessage(JSON.stringify({id,status:'queued'})),sent.id);
        await page.getByText('Play Games accepted the backup.',{exact:false}).waitFor();
        await page.locator('#pgsLoad').tap();
        await page.waitForFunction(()=>window.mockRequests.length===2);
        sent=await page.evaluate(()=>window.mockRequests[1]);
        const before=await page.evaluate(()=>localStorage.getItem(campaignStorageKey('pl')));
        await page.evaluate(id=>window.mockPort.postMessage(JSON.stringify({id,status:'loaded',payload:'{"invalid":true}'})),sent.id);
        await page.getByText('Invalid backup. Nothing changed.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>localStorage.getItem(campaignStorageKey('pl'))),before);
        // Same protocol but different world. Explicit choice only; preserve local recovery.
        const newSnapshot=await page.evaluate(raw=>{
            const data=JSON.parse(raw);data.countries.pl=cloudNormalizeCampaign('pl',{...data.countries.pl,layoutSeed:1908,routes:{city:[{stars:2,points:250},{stars:3,points:300}]}});return JSON.stringify(data);
        },JSON.stringify(snapshot));
        await page.locator('#pgsLoad').tap();
        await page.waitForFunction(()=>window.mockRequests.length===3);
        sent=await page.evaluate(()=>window.mockRequests[2]);
        await page.evaluate(({id,payload})=>window.mockPort.postMessage(JSON.stringify({id,status:'loaded',payload})),{id:sent.id,payload:newSnapshot});
        await page.getByRole('button',{name:'Restore chosen backup'}).waitFor();
        assert.equal(await page.evaluate(()=>localStorage.getItem(campaignStorageKey('pl'))),before);
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByRole('button',{name:'Preview copy #1'}).waitFor();
        assert.equal(await page.evaluate(()=>campaignProgress.layoutSeed),1908);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1'))[0].countries.pl.layoutSeed),729);
        // Recovery can swap versions without evicting any earlier checkpoint.
        await page.getByRole('button',{name:'Preview copy #1'}).tap();
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByRole('button',{name:'Preview copy #1'}).waitFor();
        assert.equal(await page.evaluate(()=>campaignProgress.layoutSeed),729);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1'))[0].countries.pl.layoutSeed),1908);
        // Full local recovery quota: an identical save must not require eviction.
        await page.evaluate(()=>{
            let copies=JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1'));
            while(copies.length<4)copies.push(structuredClone(copies[0]));
            localStorage.setItem('switchyard:play-games-recovery:1',JSON.stringify(copies));
        });
        await page.locator('#pgsLoad').tap();
        await page.waitForFunction(()=>window.mockRequests.length===4);
        sent=await page.evaluate(()=>window.mockRequests[3]);
        await page.evaluate(({id,payload})=>window.mockPort.postMessage(JSON.stringify({id,status:'loaded',payload})),{id:sent.id,payload:JSON.stringify(snapshot)});
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Progress restored.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1')).length),4);
        // New incompatible world cannot silently evict any copy.
        await page.locator('#pgsLoad').tap();
        await page.waitForFunction(()=>window.mockRequests.length===5);
        sent=await page.evaluate(()=>window.mockRequests[4]);
        await page.evaluate(({id,payload})=>window.mockPort.postMessage(JSON.stringify({id,status:'loaded',payload})),{id:sent.id,payload:newSnapshot});
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Four local recovery copies are stored.',{exact:false}).waitFor();
        assert.equal(await page.evaluate(()=>campaignProgress.layoutSeed),729);
        await page.getByRole('button',{name:'Discard copy #4'}).tap();
        await page.getByRole('button',{name:'Cancel discard'}).tap();
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1')).length),4);
        await page.getByRole('button',{name:'Discard copy #4'}).tap();
        await page.getByRole('button',{name:'Yes, discard copy'}).tap();
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1')).length),3);
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Progress restored.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>campaignProgress.layoutSeed),1908);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1')).length),4);
        assert.deepEqual(external,[]);
        assert.deepEqual(errors,[]);
    }finally{await context.close();await browser.close();}
});

test('Same-storage 0.8.8 upgrade pauses and resumes only the legacy opt-in; regular, Tourist and previous local copies survive', {timeout:90000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const external=[],errors=[];
    const legacyKey='switchyard:campaign-cloud:1',parkedKey='switchyard:play-games-parked-legacy:1';
    let pilot=false;
    try{
        await context.route('**/*',async route=>{
            const url=new URL(route.request().url());
            if(url.origin!==origin){external.push(url.origin+url.pathname);return route.abort();}
            const f=url.pathname.split('/').pop();
            if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(f))return route.abort();
            const pgs=f.startsWith('play-games-');
            let content=await fs.readFile(pgs?path.join(__dirname,'../android/play-games-pilot/src/main/assets',f):path.join(__dirname,'..',f));
            if(f==='index.html'&&pilot)content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
            return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:content});
        });
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.goto(origin+'/assets/index.html');
        await page.locator('#home:not([hidden])').waitFor();
        // The unmodified ordinary entry point has no pilot features. Test a
        // real same-origin storage upgrade, not a separate fresh app.
        assert.equal(await page.locator('#homePgsBackup').count(),0);
        const initial=await page.evaluate(()=>{
            const alias='Rail-BBBBBBBBBBBB',key='switchyard:campaign-cloud:1',all=['pl','gb','us'];
            const save=(c,seed,score)=>withCampaignCountry(c,()=>{
                const first=campaignList[0].id;
                return createCampaignProgress({version:1,layoutSeed:seed,geometryVersion:2,legacyGeometryCounts:{},workshopVersion:3,locomotiveUnlockVersion:2,retainedLocomotives:[],routes:{[first]:[{stars:2,points:score}]},last:{id:first,stage:1},skin:'classic',equipment:{},upgrades:[],legacyRouteCounts:{}});
            });
            const values={
                [key]:JSON.stringify(alias),
                'switchyard:online:profile:1':JSON.stringify({alias,token:'b'.repeat(64),googleSession:true,googleLinked:true}),
                'switchyard:online:pending:1':JSON.stringify([{token:'b'.repeat(64),id:'old-pending-score'}]),
                'switchyard:online:google-native:1':JSON.stringify({pollSecret:'c'.repeat(43),originalToken:'b'.repeat(64)}),
                'legacy-unrelated-marker':'must-remain-local',
                ['switchyard:campaign-cloud-recovery:1:'+alias+':gb']:JSON.stringify([save('gb',4108,111)])
            };
            for(const [i,c] of all.entries()){
                values[campaignStorageKey(c)]=JSON.stringify(save(c,4100+i,(i+1)*100));
                values['switchyard:tourist:v1:'+c]=JSON.stringify(withCampaignCountry(c,()=>{
                    const first=campaignList[0].id;
                    return createTouristProgress({version:1,routes:{[first]:[{stars:3,points:1000+i}]},classic:[{stars:1,points:5+i}],last:{id:first,stage:1},layout:{layoutSeed:9000+i,geometryVersion:2,legacyRouteCounts:{},legacyGeometryCounts:{}}});
                }));
            }
            for(const [k,v] of Object.entries(values))localStorage.setItem(k,v);
            return {values,campaignKeys:all.map(c=>campaignStorageKey(c))};
        });
        const state=()=>page.evaluate(({keys,legacyKey,parkedKey})=>({values:Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),active:localStorage.getItem(legacyKey),parked:localStorage.getItem(parkedKey)}),{keys:Object.keys(initial.values),legacyKey,parkedKey});
        const expected={values:initial.values,active:initial.values[legacyKey],parked:null};
        const paused={values:{...initial.values,[legacyKey]:null},active:null,parked:initial.values[legacyKey]};
        pilot=true;await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homePgsBackup').isVisible(),true);
        assert.equal(await page.locator('#homeGoogle').isHidden(),true);
        assert.equal(await page.evaluate(()=>window.SwitchyardOnline.externalAllowed()),false);
        assert.deepEqual(await state(),expected);
        await page.evaluate(()=>{
            window.mockRequests=[];const channel=new MessageChannel();
            window.mockPort=channel.port1;
            channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
            window.dispatchEvent(new MessageEvent('message',{origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));
        });
        await page.locator('#homePgsBackup').tap();
        await page.getByText('Previous backup handoff',{exact:true}).waitFor();
        assert.deepEqual(await page.evaluate(()=>window.mockRequests),[]);
        const pause=page.getByRole('button',{name:'Pause previous backup on this device'});
        const confirmPause=page.getByRole('button',{name:'Yes, pause on this device'});
        const resume=page.getByRole('button',{name:'Restore previous backup setting'});
        const confirmResume=page.getByRole('button',{name:'Yes, restore setting'});
        const cancel=page.getByRole('button',{name:'Cancel handoff'});
        await pause.tap();await cancel.tap();assert.deepEqual(await state(),expected);
        // Failing to park (e.g. quota exhausted) must never erase the old opt-in.
        await page.evaluate(key=>{
            const set=Storage.prototype.setItem;
            window.restoreStorageSet=()=>{Storage.prototype.setItem=set;};
            Storage.prototype.setItem=function(k,v){if(k===key)throw Error('quota');return set.call(this,k,v);};
        },parkedKey);
        await pause.tap();await confirmPause.tap();
        await page.getByText('Could not finish the handoff.',{exact:false}).waitFor();
        assert.deepEqual(await state(),expected);
        await page.evaluate(()=>window.restoreStorageSet());
        // A setting changed after preview must never be overwritten.
        await pause.tap();
        const changedRaw=JSON.stringify('Rail-CCCCCCCCCCCC');
        await page.evaluate(({legacyKey,changedRaw})=>localStorage.setItem(legacyKey,changedRaw),{legacyKey,changedRaw});
        await confirmPause.tap();
        assert.deepEqual(await state(),{...expected,values:{...expected.values,[legacyKey]:changedRaw},active:changedRaw});
        await page.evaluate(({legacyKey,value})=>localStorage.setItem(legacyKey,value),{legacyKey,value:initial.values[legacyKey]});
        await page.locator('#close').tap();await page.locator('#homePgsBackup').tap();
        await page.getByRole('button',{name:'Preview previous copy GB #1'}).tap();
        assert.equal(await page.getByRole('button',{name:'Restore chosen backup'}).isDisabled(),true);
        await pause.tap();await confirmPause.tap();assert.deepEqual(await state(),paused);
        assert.equal(await page.getByRole('button',{name:'Restore chosen backup'}).isEnabled(),true);
        // Across process/page restart the saved handoff is still reversible.
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.deepEqual(await state(),paused);
        await page.evaluate(()=>{
            window.mockRequests=[];const channel=new MessageChannel();
            window.mockPort=channel.port1;
            channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
            window.dispatchEvent(new MessageEvent('message',{origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));
        });
        await page.locator('#homePgsBackup').tap();
        await page.getByRole('button',{name:'Preview previous copy GB #1'}).tap();
        assert.equal(await page.getByRole('button',{name:'Restore chosen backup'}).isEnabled(),true);
        // Resuming only restores the old preference; the pilot does not sync.
        await resume.tap();await cancel.tap();assert.deepEqual(await state(),paused);
        await resume.tap();await confirmResume.tap();assert.deepEqual(await state(),expected);
        assert.equal(await page.getByRole('button',{name:'Restore chosen backup'}).isDisabled(),true);
        await pause.tap();await confirmPause.tap();assert.deepEqual(await state(),paused);
        assert.deepEqual(await page.evaluate(()=>window.mockRequests),[]);
        // The player's old local conflict copy is recoverable; no remote
        // account or Tourist data is read, sent, edited or deleted.
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Progress restored.',{exact:true}).waitFor();
        let now=await state();
        assert.equal(JSON.parse(now.values[initial.campaignKeys[1]]).layoutSeed,4108);
        for(const [k,v] of Object.entries(paused.values))if(k!==initial.campaignKeys[1])assert.equal(now.values[k],v,k);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:play-games-recovery:1'))[0].countries.gb.layoutSeed),4101);
        await page.getByRole('button',{name:'Preview copy #1'}).tap();
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Progress restored.',{exact:true}).waitFor();
        assert.deepEqual(await state(),paused);
        // Subsequent optional Play Games checkpoint stays canonical, only
        // regular PL/GB/US progress and no alias/token/old settings/Tourist.
        await page.locator('#pgsSave').tap();
        await page.waitForFunction(()=>window.mockRequests.length===1);
        let sent=await page.evaluate(()=>window.mockRequests[0]);
        const snapshot=JSON.parse(sent.payload);
        assert.deepEqual(Object.keys(snapshot.countries),['pl','gb','us']);
        assert.deepEqual(Object.values(snapshot.countries).map(x=>x.layoutSeed),[4100,4101,4102]);
        assert.doesNotMatch(sent.payload,/Rail-BBBB|bbbbbbbb|cccccccc|tourist|must-remain-local|old-pending-score/);
        await page.evaluate(id=>window.mockPort.postMessage(JSON.stringify({id,status:'queued'})),sent.id);
        await page.getByText('Play Games accepted the backup.',{exact:false}).waitFor();
        const incoming=await page.evaluate(raw=>{
            const selected=JSON.parse(raw);
            for(const [c,save] of Object.entries(selected.countries))selected.countries[c]=cloudNormalizeCampaign(c,{...save,layoutSeed:save.layoutSeed+1000});
            return JSON.stringify(selected);
        },sent.payload);
        await page.locator('#pgsLoad').tap();
        await page.waitForFunction(()=>window.mockRequests.length===2);
        sent=await page.evaluate(()=>window.mockRequests[1]);
        await page.evaluate(({id,payload})=>window.mockPort.postMessage(JSON.stringify({id,status:'loaded',payload})),{id:sent.id,payload:incoming});
        assert.deepEqual(await state(),paused);
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Progress restored.',{exact:true}).waitFor();
        now=await state();
        assert.deepEqual(initial.campaignKeys.map(k=>JSON.parse(now.values[k]).layoutSeed),[5100,5101,5102]);
        for(const [k,v] of Object.entries(paused.values))if(!initial.campaignKeys.includes(k))assert.equal(now.values[k],v,k);
        await page.getByRole('button',{name:'Preview copy #2'}).tap();
        await page.getByRole('button',{name:'Restore chosen backup'}).tap();
        await page.getByText('Progress restored.',{exact:true}).waitFor();
        assert.deepEqual(await state(),paused);
        assert.deepEqual(external,[]);
        assert.deepEqual(errors,[]);
    }finally{await context.close();await browser.close();}
});
test('release APK intentionally excludes the experimental SDK and its Activity',async()=>{
    const base=await fs.readFile(path.join(__dirname,'../android/src/main/AndroidManifest.xml'),'utf8');
    const build=await fs.readFile(path.join(__dirname,'../android/build.sh'),'utf8');
    const pilot=await fs.readFile(path.join(__dirname,'../android/play-games-pilot/build.gradle'),'utf8');
    assert.doesNotMatch(base,/PlayGamesPilot|com.google.android.gms.games/);
    assert.doesNotMatch(build,/play-games-pilot|gradle|play-services-games-v2|play-games-backup/);
    const html=await fs.readFile(path.join(__dirname,'../index.html'),'utf8');
    assert.doesNotMatch(html,/play-games-pilot-mode|play-games-backup|homePgsBackup/);
    assert.match(pilot,/applicationId storeBuild \? 'pl\.zwrotnica\.game' : 'pl\.zwrotnica\.game\.pgspilot'/);
    assert.match(pilot,/22\.1\.0/);
});

test('Automatic Play Games sync restores a fresh device, writes new progress, and protects incompatible saves', {timeout:90000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const errors=[],external=[];
    try{
        await context.route('**/*',async route=>{
            const url=new URL(route.request().url());if(url.origin!==origin){external.push(url.origin);return route.abort();}
            const f=url.pathname.split('/').pop();if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(f))return route.abort();
            let content=await fs.readFile(f.startsWith('play-games-')?path.join(__dirname,'../android/play-games-pilot/src/main/assets',f):path.join(__dirname,'..',f));
            if(f==='index.html')content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
            return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:content});
        });
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.goto(origin+'/assets/index.html');await page.locator('#home:not([hidden])').waitFor();
        const snapshots=await page.evaluate(()=>{
            const backup=(seed,points)=>({format:'switchyard-campaign-backup',version:1,countries:{pl:cloudNormalizeCampaign('pl',{version:1,layoutSeed:seed,geometryVersion:2,legacyGeometryCounts:{},workshopVersion:3,locomotiveUnlockVersion:2,retainedLocomotives:[],routes:{city:[{stars:2,points}]},last:{id:'city',stage:1},skin:'classic',equipment:{},upgrades:[],legacyRouteCounts:{}})}});
            window.mockRequests=[];const channel=new MessageChannel();window.mockPort=channel.port1;
            channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
            window.dispatchEvent(new MessageEvent('message',{origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));
            // Irrelevant Tourist / identity state must never enter auto-sync.
            localStorage.setItem('test-unrelated','keep');
            return {existing:JSON.stringify(backup(729,600)),conflict:JSON.stringify(backup(1908,999))};
        });
        const respond=async(status,payload)=>page.evaluate(({status,payload})=>{const {id}=window.mockRequests.at(-1);window.mockPort.postMessage(JSON.stringify({id,status,payload}));},{status,payload});
        await page.evaluate(()=>window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated:true,automatic:true})));
        await page.waitForFunction(()=>window.mockRequests.at(-1)?.op==='autoRead');
        await respond('autoLoaded',snapshots.existing);
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem(campaignStorageKey('pl')))?.routes?.city?.[0]?.points===600);
        // A real canonical remote save was imported without opening a picker.
        assert.equal(await page.locator('dialog[open]').count(),0);
        if(await page.evaluate(()=>window.mockRequests.at(-1).op==='autoWrite'))await respond('autoQueued');
        await page.waitForFunction(()=>document.getElementById('pgsBackupHint').textContent!=='Syncing progress…');
        assert.equal(await page.locator('#pgsBackupTitle').textContent(),'Play Games');
        await page.locator('#homePgsBackup').tap();
        await page.getByRole('button',{name:'Pause sync',exact:true}).tap();
        assert.equal(await page.evaluate(()=>localStorage.getItem('switchyard:pgs-sync-paused:1')),'yes');
        await page.getByRole('button',{name:'Resume sync',exact:true}).tap();
        assert.equal(await page.evaluate(()=>localStorage.getItem('switchyard:pgs-sync-paused:1')),null);
        await page.locator('#close').tap();
        // Local progression is automatically written, but only after a read.
        let count=await page.evaluate(()=>window.mockRequests.length);
        await page.evaluate(()=>{const key=campaignStorageKey('pl'),save=JSON.parse(localStorage.getItem(key));save.routes.city[0].points=800;localStorage.setItem(key,JSON.stringify(save));});
        await page.waitForFunction(n=>window.mockRequests.length>n&&window.mockRequests.at(-1).op==='autoRead',count);
        await respond('autoLoaded',snapshots.existing);
        await page.waitForFunction(()=>window.mockRequests.at(-1).op==='autoWrite');
        const request=await page.evaluate(()=>window.mockRequests.at(-1));
        assert.equal(JSON.parse(request.payload).countries.pl.routes.city[0].points,800);
        assert.doesNotMatch(request.payload,/test-unrelated|keep|profile|ageMode/);
        await respond('autoQueued');
        await page.waitForFunction(()=>document.getElementById('pgsBackupHint').textContent==='Save accepted by Play Games');
        // Another local improvement, but a different remote world. Do not write or replace it.
        count=await page.evaluate(()=>window.mockRequests.length);
        await page.evaluate(()=>{const key=campaignStorageKey('pl'),save=JSON.parse(localStorage.getItem(key));save.routes.city[0].points=900;localStorage.setItem(key,JSON.stringify(save));});
        await page.waitForFunction(n=>window.mockRequests.length>n&&window.mockRequests.at(-1).op==='autoRead',count);
        await respond('autoLoaded',snapshots.conflict);
        await page.getByText('Different campaign worlds. Choose a recovery copy.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(campaignStorageKey('pl'))).routes.city[0].points),900);
        assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(campaignStorageKey('pl'))).layoutSeed),729);
        assert.equal(await page.evaluate(()=>window.mockRequests.at(-1).op),'autoRead');
        assert.equal(await page.evaluate(()=>localStorage.getItem('test-unrelated')),'keep');
        assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    }finally{await context.close();await browser.close();}
});
