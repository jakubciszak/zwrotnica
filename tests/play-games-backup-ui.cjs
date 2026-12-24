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
            if(!/^[a-z0-9-]+\.(js|css|html)$/.test(f))return route.abort();
            return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript'})[f.split('.').pop()],body:await fs.readFile(path.join(__dirname,'..',f))});
        });
        await context.addInitScript(()=>{
            localStorage.setItem('switchyard:online:restriction:1','true');
            localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-AAAAAAAAAAAA',token:'a'.repeat(64)}));
            localStorage.setItem('private-test-marker','never-export');
        });
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.goto(origin+'/assets/index.html');
        await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homePgsBackup').isHidden(),true);
        assert.equal(await page.locator('#homeGoogle').isHidden(),true);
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
        assert.deepEqual(await page.evaluate(()=>window.mockRequests),[]);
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
        assert.deepEqual(external,[]);
        assert.deepEqual(errors,[]);
    }finally{await context.close();await browser.close();}
});
test('release APK intentionally excludes the experimental SDK and its Activity',async()=>{
    const base=await fs.readFile(path.join(__dirname,'../android/src/main/AndroidManifest.xml'),'utf8');
    const build=await fs.readFile(path.join(__dirname,'../android/build.sh'),'utf8');
    const pilot=await fs.readFile(path.join(__dirname,'../android/play-games-pilot/build.gradle'),'utf8');
    assert.doesNotMatch(base,/PlayGamesPilot|com.google.android.gms.games/);
    assert.doesNotMatch(build,/play-games-pilot|gradle|play-services-games-v2/);
    assert.match(pilot,/applicationId 'pl.zwrotnica.game.pgspilot'/);
    assert.match(pilot,/22\.1\.0/);
});
