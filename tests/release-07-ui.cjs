'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],['online.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('0.7 integration: legacy progress, real regional routes, new freight and shield play while age-restricted offline',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(name)){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https://switchyard.srv1201847.hstgr.cloud; base-uri 'none'; form-action 'none'"});
        res.end(await readFile(join(__dirname,'..',name)));
    });await new Promise(r=>server.listen(0,'127.0.0.1',r));
    let browser;const external=[],errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        const context=await browser.newContext({locale:'en-GB',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
        await context.route('https://**',route=>{external.push(route.request().url());return route.abort()});
        await context.addInitScript(()=>{
            if(!localStorage.getItem('zwrotnica:campaigns:v1')){
                const routes=Object.fromEntries(['city','mountain','port'].map(id=>[id,Array.from({length:8},()=>({stars:3,points:123}))]));
                localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify({version:1,routes,last:{id:'port',stage:7},skin:'et22'}));
                localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-0123456789AB',token:'a'.repeat(64)}));
            }
        });
        const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
        await page.goto('http://127.0.0.1:'+server.address().port+'/?lang=en');await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homeRoutes').innerText(),'24/88');assert.equal(await page.locator('#homeCollection').innerText(),'12/12');
        assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),840);
        assert.equal(await page.evaluate(()=>campaignProgress.skin),'et22');
        await page.locator('#homeOnline').tap();await page.getByRole('heading',{name:'Play online'}).waitFor();
        assert.equal(await page.locator('#switchyard-online-dialog input').count(),0);
        await page.getByRole('button',{name:'Rankings and Google profile'}).tap();await page.getByRole('heading',{name:'Choose age group'}).waitFor();
        assert.equal(await page.locator('#switchyard-online-dialog input').count(),0);
        await page.getByRole('button',{name:'Under 18',exact:true}).tap();await page.getByRole('heading',{name:'Play without an account'}).waitFor();
        assert.equal(await page.evaluate(()=>window.SwitchyardOnline.externalAllowed()),false);
        assert.equal(await page.getByRole('button',{name:'Continue with Google'}).count(),0);
        assert.equal(await page.evaluate(()=>{try{window.SwitchyardOnline.board({kind:'daily',id:'d:integration',level:0,seed:1,difficulty:'normal'});return false}catch{return true}}),true);
        assert.deepEqual(external,[]);await page.getByRole('button',{name:'Return to game'}).tap();
        // Expanded catalogue + migrated gold and equipment are used on an actual new Polish route.
        await page.locator('#homeWorkshop').tap();
        await page.locator('#workshop-track').press('Home');
        for(let i=0;i<40&&await page.locator('#workshop-current').getAttribute('data-model')!=='ty51';i++){
            assert.ok(await page.locator('#workshop-next').isEnabled());await page.locator('#workshop-next').tap();
        }
        assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'ty51');
        for(const id of ['shield','departure','freight','freight'])await page.locator('[data-buy-upgrade="'+id+'"]').tap();
        await page.locator('#workshop-equip').tap();await page.locator('#workshop-back').tap();
        assert.deepEqual(await page.evaluate(()=>workshopEquipment(campaignProgress,'ty51')),['departure','shield','freight']);
        const balance=await page.evaluate(()=>workshopBalance(campaignProgress));assert.equal(balance,575);
        await page.locator('#homeCampaigns').tap();
        assert.equal(await page.locator('[data-region="mazury"]').isEnabled(),true);
        assert.equal(await page.locator('[data-region="podlasie"]').isDisabled(),true);
        await page.locator('[data-region="mazury"]').tap();await page.locator('[data-stage="0"]').tap();await page.locator('#postcard-play').tap();
        const newRegion=await page.evaluate(()=>{
            const initial={campaignId,time:limit,want:timetable(level,difficulty).limit+3,cargo:fleet.some(f=>f.cargo)};
            const fix=()=>{for(let j=0;j<300&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()};
            fix();const route=fleet[0].route,idx=2,i=route.path[idx],previous=route.path[idx-1],need=Number(route.turns[idx]);
            const from=[-l.w,1,l.w,-1].indexOf(previous-i);
            for(let j=0;j<4&&trackConnects(i,from);j++)document.querySelector('[data-i="'+i+'"]').click();
            if(trackConnects(i,from))throw Error('fixture cannot make a gap');
            document.querySelector('#go').click();for(let j=0;j<1200&&mode==='run'&&!fleet[0].shieldStopped;j++)advance(.025);
            const f=fleet[0],stopped=f.shieldStopped,locked=occupied.get(previous)?.train===f.id,before=f.pos;
            advance(.5);const stationary=f.pos===before,left=workshopRemaining('shield');
            for(let j=0;j<4&&tiles[i]!==need;j++)document.querySelector('[data-i="'+i+'"]').click();
            for(let j=0;j<4000&&mode==='run';j++){fix();advance(.025)}
            return {initial,stopped,locked,stationary,left,mode,issue,stars:rating(),gain:runWorkshop.goldGain,old:campaignProgress.routes.city[0],next:campaignProgress.routes.mazury[0]};
        });
        assert.equal(newRegion.initial.campaignId,'mazury');assert.equal(newRegion.initial.time,newRegion.initial.want);assert.equal(newRegion.initial.cargo,false);
        assert.ok(newRegion.stopped&&newRegion.locked&&newRegion.stationary);assert.equal(newRegion.left,0);assert.equal(newRegion.mode,'won',JSON.stringify(newRegion));
        assert.equal(newRegion.gain,(newRegion.next.reward??20)+5*newRegion.stars);assert.deepEqual(newRegion.old,{stars:3,points:123});assert.equal(newRegion.next.stars,newRegion.stars);
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homeRoutes').innerText(),'25/88');assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),balance+newRegion.gain);
        // Fixture unlocks intervening regions only; West Pomerania is genuinely played twice.
        await page.evaluate(()=>{
            for(const c of campaignList){if(c.id==='zachodnie-pomorze')break;for(let j=campaignRoutes(campaignProgress,c.id).length;j<c.tiers.length;j++)awardCampaign(campaignProgress,c.id,j,3,200)}
            saveCampaignProgress(campaignProgress);showHome();
        });
        await page.locator('#homeCampaigns').tap();await page.locator('[data-region="zachodnie-pomorze"]').tap();await page.locator('[data-stage="0"]').tap();await page.locator('#postcard-play').tap();
        const port=await page.evaluate(()=>{
            const play=()=>{
                const fix=()=>{for(let j=0;j<300&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()};
                const manifest=fleet.every(f=>f.cargo),before=points().cargo,manual=portDispatchMode();
                fix();document.querySelector('#go').click();
                for(let j=0;j<12000&&mode==='run';j++){
                    fix();const next=nextPortDispatch();
                    if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)document.querySelector('#portDispatch').click();
                    advance(.025);
                }
                return {manifest,before,manual,mode,issue,bonus:points().cargo,want:fleet.reduce((sum,f)=>sum+2*f.passed.size,0),stars:rating(),reward:campaignProgress.routes[campaignId][campaignStage].reward??20,gold:workshopBalance(campaignProgress),gain:runWorkshop.goldGain};
            };
            const first=play();retry();const replay=play();return {first,replay};
        });
        for(const run of [port.first,port.replay]){assert.ok(run.manifest&&run.manual);assert.equal(run.before,0);assert.equal(run.mode,'won',JSON.stringify(run));assert.equal(run.bonus,run.want)}
        assert.equal(port.first.gain,port.first.reward+5*port.first.stars);assert.equal(port.replay.gain,0);assert.equal(port.replay.gold,port.first.gold);
        await page.evaluate(()=>showHome());await page.locator('#homeCountry').tap();await page.locator('[data-country="gb"]').tap();
        assert.equal(await page.locator('#homeRoutes').innerText(),'0/88');assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),0);
        await page.locator('#homeCountry').tap();await page.locator('[data-country="pl"]').tap();assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),port.first.gold);
        await page.locator('#homeOnline').tap();await page.getByRole('heading',{name:'Play without an account'}).waitFor();
        assert.deepEqual(external,[]);assert.deepEqual(errors,[]);await context.close();
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
