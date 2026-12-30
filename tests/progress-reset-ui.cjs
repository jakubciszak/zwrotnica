'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const web='https://zwrotnica.miedzykodem.dev',native='https://appassets.androidplatform.net';
const token='a'.repeat(64),profile={token,alias:'Rail-AAAAAAAAAAAA',googleLinked:true,googleSession:true};
test('Confirmed bilingual local progress reset preserves settings and identities, pauses both cloud systems, and refuses in-flight operations',{timeout:90000},async t=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
    const errors=[];
    async function open(locale,pilot=false){
        const origin=pilot?native:web,ctx=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2}),calls=[];
        await ctx.route('**/*',async r=>{
            const u=new URL(r.request().url());if(u.origin!==origin){calls.push([r.request().method(),u.pathname]);return r.abort();}
            const f=u.pathname.split('/').pop()||'index.html';if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(f))return r.abort();
            const pgs=f.startsWith('play-games-');let content=await fs.readFile(pgs?path.join(__dirname,'../android/play-games-pilot/src/main/assets',f):path.join(__dirname,'..',f));
            if(pilot&&f==='index.html')content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
            return r.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:content});
        });
        const page=await ctx.newPage();page.on('pageerror',err=>errors.push(String(err)));const url=origin+(pilot?'/assets/index.html':'/');await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        await page.evaluate(({profile,pilot,locale})=>{
            for(const country of countryList.map(c=>c.id)){
                const id=campaignsForCountry(country)[0].id;
                const raw={version:1,layoutSeed:729,locomotiveUnlockVersion:2,routes:{[id]:Array.from({length:3},()=>({stars:3,points:100}))},retainedLocomotives:[],legacyRouteCounts:{},last:{id,stage:3},skin:'classic',equipment:{},upgrades:[{skin:'shared',id:'precision',rank:1,cost:45,priceVersion:2}],workshopVersion:3,geometryVersion:2,legacyGeometryCounts:{}};
                const p=cloudNormalizeCampaign(country,raw);const unlocked=withCampaignCountry(country,()=>locomotiveCollection.filter(m=>locomotiveProgress(m,p).unlocked).at(-1));if(unlocked)p.skin=unlocked.id;localStorage.setItem(campaignStorageKey(country),JSON.stringify(p));
                localStorage.setItem('switchyard:tourist:v1:'+country,JSON.stringify({version:1,routes:{[id]:[{stars:3,points:100}]},classic:[{stars:3,points:100}],last:{id,stage:1},layout:null}));
            }
            localStorage.setItem('zwrotnica:country:v1','gb');localStorage.setItem('zwrotnica:language',locale.startsWith('pl')?'pl':'en');
            localStorage.setItem('zwrotnica:1',JSON.stringify({stars:[3,3],records:[100,200],sound:false,difficulty:'hard',driverDifficulty:'hard'}));
            localStorage.setItem('zwrotnica:driver:v1',JSON.stringify({version:1,name:'Jamie',title:'female',uniform:'pl-steam',skin:'deep',hair:'braids',hairColor:'ginger',accessory:'glasses'}));
            localStorage.setItem('zwrotnica:tourist-profile:v1',JSON.stringify({version:1,name:'Local tourist',uniform:'tourist-hiker'}));
            localStorage.setItem('switchyard:online:profile:1',JSON.stringify(profile));localStorage.setItem('switchyard:online:restriction:1','true');localStorage.setItem('switchyard:online:pending:1','[]');
            if(!pilot)localStorage.setItem('switchyard:campaign-cloud:1',JSON.stringify(profile.alias));
            localStorage.setItem('switchyard:campaign-cloud-recovery:1:'+profile.alias+':pl','[{"existing":"recovery"}]');
            localStorage.setItem('switchyard:play-games-recovery:1','[{"existing":"recovery"}]');
            localStorage.setItem('zwrotnica:tutorial:v1','done');localStorage.setItem('zwrotnica:mechanics:seen:v1','["switch"]');localStorage.setItem('zwrotnica:postcards-seen:v2','["gb:campaign:city"]');localStorage.setItem('zwrotnica:real-route-facts:v1','["gb:city:0"]');
            localStorage.setItem('unrelated','unchanged');
        },{profile,pilot,locale});await page.reload();await page.locator('#home:not([hidden])').waitFor();return {ctx,page,calls};
    }
    const snapshot=page=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
    async function confirm(page){await page.locator('#homeSettings').tap();await page.locator('#resetProgress').tap();await page.locator('#confirmProgressReset').waitFor();}
    async function assertReset(page,pilot){
        const state=await page.evaluate(()=>({campaigns:countryList.map(c=>cloudNormalizeCampaign(c.id,JSON.parse(localStorage.getItem(campaignStorageKey(c.id))))),tourists:countryList.map(c=>JSON.parse(localStorage.getItem('switchyard:tourist:v1:'+c.id))),live:campaignTotals(campaignProgress).completed,inMemory:stamps.length,driver:driverProfile,tourist:touristProfile,setting:JSON.parse(localStorage.getItem('zwrotnica:1')),country:gameCountry,tutorial:tutorialDone,savedTutorial:localStorage.getItem('zwrotnica:tutorial:v1'),mechanics:localStorage.getItem('zwrotnica:mechanics:seen:v1'),postcards:localStorage.getItem('zwrotnica:postcards-seen:v2'),facts:localStorage.getItem('zwrotnica:real-route-facts:v1'),consent:localStorage.getItem('switchyard:campaign-cloud:1'),pause:localStorage.getItem('switchyard:pgs-sync-paused:1'),profile:JSON.parse(localStorage.getItem('switchyard:online:profile:1')),restriction:localStorage.getItem('switchyard:online:restriction:1'),pending:localStorage.getItem('switchyard:online:pending:1'),webRecovery:localStorage.getItem('switchyard:campaign-cloud-recovery:1:Rail-AAAAAAAAAAAA:pl'),pgsRecovery:localStorage.getItem('switchyard:play-games-recovery:1'),unrelated:localStorage.getItem('unrelated')}));
        assert.ok(state.campaigns.every(c=>cloudEmpty(c)));assert.ok(state.tourists.every(p=>!p||Object.values(p.routes).every(r=>!r.length)&&!p.classic.length));assert.equal(state.live,0);assert.equal(state.inMemory,0);
        assert.equal(state.driver.name,'Jamie');assert.equal(state.driver.title,'female');assert.equal(state.driver.hair,'braids');assert.equal(state.driver.skin,'deep');assert.equal(state.driver.uniform,'classic');assert.equal(state.tourist.name,'Local tourist');assert.equal(state.tourist.uniform,'tourist-hiker');
        assert.deepEqual(state.setting,{stars:[],sound:false,difficulty:'hard',driverDifficulty:'hard',records:[]});assert.equal(state.country,'gb');assert.equal(state.tutorial,false);assert.equal(state.savedTutorial,null);assert.equal(state.mechanics,null);assert.equal(state.postcards,null);assert.equal(state.facts,null);assert.equal(state.consent,null);if(pilot)assert.equal(state.pause,'yes');assert.deepEqual(state.profile,profile);assert.equal(state.restriction,'true');assert.equal(state.pending,'[]');assert.equal(state.webRecovery,'[{"existing":"recovery"}]');assert.equal(state.pgsRecovery,'[{"existing":"recovery"}]');assert.equal(state.unrelated,'unchanged');
    }
    function cloudEmpty(c){return Object.values(c.routes).every(r=>!r.length)&&!c.upgrades.length&&!c.retainedLocomotives.length&&Object.keys(c.equipment).length===0&&c.skin==='classic';}
    const pl=await open('pl-PL');const earned=await pl.page.evaluate(()=>countryList.map(c=>{const p=JSON.parse(localStorage.getItem(campaignStorageKey(c.id)));return {routes:Object.values(p.routes).flat().length,upgrades:p.upgrades.length,skin:p.skin};}));assert.ok(earned.every(x=>x.routes===3&&x.upgrades>0&&x.skin!=='classic'),JSON.stringify(earned));const before=await snapshot(pl.page);await confirm(pl.page);await pl.page.getByRole('heading',{name:'Zresetować postępy?'}).waitFor();assert.match(await pl.page.locator('#content').innerText(),/kopia w chmurze pozostanie bez zmian/);await pl.page.locator('#cancelProgressReset').tap();assert.deepEqual(await snapshot(pl.page),before);
    await pl.page.locator('#resetProgress').tap();await pl.page.locator('#confirmProgressReset').tap();await pl.page.getByRole('heading',{name:'Postępy zresetowane'}).waitFor();await assertReset(pl.page,false);await pl.page.locator('#progressResetDone').tap();await pl.page.reload();await pl.page.locator('#home:not([hidden])').waitFor();await assertReset(pl.page,false);assert.deepEqual(pl.calls,[]);await pl.ctx.close();
    const webSync=await open('en');
    await webSync.page.evaluate(()=>localStorage.removeItem('switchyard:online:restriction:1'));await webSync.page.reload();await webSync.page.locator('#home:not([hidden])').waitFor();
    const cloud=await webSync.page.evaluate(()=>Object.fromEntries(countryList.map(c=>[c.id,{revision:1,save:cloudNormalizeCampaign(c.id,JSON.parse(localStorage.getItem(campaignStorageKey(c.id)),null),3,2)}])));
    const cloudCalls=[];let releaseRead,readStarted;const started=new Promise(resolve=>readStarted=resolve),released=new Promise(resolve=>releaseRead=resolve);
    await webSync.ctx.route('https://switchyard.srv1201847.hstgr.cloud/api/**',async route=>{
        const req=route.request(),p=new URL(req.url()).pathname.slice(4),method=req.method();cloudCalls.push([method,p]);
        const answer=(value,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':web,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'},body:JSON.stringify(value)});
        if(method==='OPTIONS')return answer({});
        if(p==='/v1/me')return answer({alias:profile.alias,googleLinked:true,googleSession:true});
        if(p==='/v1/daily')return answer({date:'2026-12-01',season:'2026-12',config:{kind:'daily',id:'d:2026-12-01',level:0,seed:1,difficulty:'normal'},rows:[],standings:[]});
        if(p==='/v1/duels')return answer({duels:[]});
        if(p==='/v1/campaigns'&&method==='GET'){readStarted();await released;return answer({format:4,campaigns:cloud});}
        return answer({error:'unexpected'},500);
    });
    await webSync.page.locator('#homeGoogle').tap();await webSync.page.getByRole('button',{name:'18 or older',exact:true}).tap();await started;
    await webSync.page.getByRole('button',{name:'Close',exact:true}).tap();await confirm(webSync.page);await webSync.page.locator('#confirmProgressReset').tap();await webSync.page.getByText('Sync or recovery is in progress.',{exact:false}).waitFor();
    releaseRead();await webSync.page.waitForFunction(()=>window.SwitchyardOnline.progressResetReady());await webSync.page.locator('#confirmProgressReset').tap();await webSync.page.getByRole('heading',{name:'Progress reset'}).waitFor();await webSync.page.locator('#progressResetDone').tap();
    const requestCount=cloudCalls.filter(x=>x[1].startsWith('/v1/campaigns')).length;assert.equal(requestCount,1);await webSync.page.waitForTimeout(2000);assert.equal(cloudCalls.filter(x=>x[1].startsWith('/v1/campaigns')).length,requestCount);
    await webSync.page.reload();await webSync.page.locator('#home:not([hidden])').waitFor();await webSync.page.locator('#homeGoogle').tap();await webSync.page.getByRole('button',{name:'18 or older',exact:true}).tap();await webSync.page.getByText('Enabling backup may restore your earlier cloud progress.',{exact:false}).waitFor();assert.equal(cloudCalls.filter(x=>x[1].startsWith('/v1/campaigns')).length,requestCount);assert.equal(await webSync.page.evaluate(()=>campaignTotals(campaignProgress).completed),0);assert.ok(Object.values(cloud).every(c=>Object.values(c.save.routes).some(r=>r.length)));await webSync.ctx.close();
    const en=await open('en',true);await en.page.evaluate(()=>{
        window.mockRequests=[];const channel=new MessageChannel();window.mockPort=channel.port1;channel.port1.onmessage=e=>window.mockRequests.push(JSON.parse(e.data));
        window.dispatchEvent(new MessageEvent('message',{origin:location.origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));window.mockPort.postMessage(JSON.stringify({type:'authState',authenticated:true,automatic:true,store:true}));
    });await en.page.waitForFunction(()=>window.mockRequests.length===1);const request=await en.page.evaluate(()=>mockRequests[0]);assert.equal(request.op,'autoRead');
    await confirm(en.page);await en.page.getByRole('heading',{name:'Reset your progress?'}).waitFor();await en.page.locator('#confirmProgressReset').tap();await en.page.getByText('Sync or recovery is in progress.',{exact:false}).waitFor();assert.equal(await en.page.evaluate(()=>campaignTotals(campaignProgress).completed),3);
    // Finish read without changing progress. The dialog makes automatic retry
    // defer until a safe state; explicit reset now pauses all future requests.
    await en.page.evaluate(req=>mockPort.postMessage(JSON.stringify({id:req.id,status:'connection'})),request);await en.page.waitForFunction(()=>window.SwitchyardPlayGamesBackup.progressResetReady());
    await en.page.locator('#confirmProgressReset').tap();await en.page.getByRole('heading',{name:'Progress reset'}).waitFor();await assertReset(en.page,true);await en.page.locator('#progressResetDone').tap();await en.page.waitForTimeout(2500);assert.equal(await en.page.evaluate(()=>mockRequests.length),1);
    await en.page.reload();await en.page.locator('#home:not([hidden])').waitFor();await assertReset(en.page,true);await en.page.evaluate(()=>{window.mockRequests=[];const c=new MessageChannel();window.mockPort=c.port1;c.port1.onmessage=e=>mockRequests.push(JSON.parse(e.data));window.dispatchEvent(new MessageEvent('message',{origin:location.origin,data:'switchyard-play-games-pilot',ports:[c.port2]}));mockPort.postMessage(JSON.stringify({type:'authState',authenticated:true,automatic:true,store:true}));});await en.page.waitForTimeout(2300);assert.equal(await en.page.evaluate(()=>mockRequests.length),0);assert.deepEqual(en.calls,[]);assert.deepEqual(errors,[]);
});
