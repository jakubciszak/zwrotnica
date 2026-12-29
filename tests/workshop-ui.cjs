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
async function browseTo(page,id){
    await page.locator('#workshop-track').press('Home');
    for(let i=0;i<40&&await page.locator('#workshop-current').getAttribute('data-model')!==id;i++){
        assert.equal(await page.locator('#workshop-next').isEnabled(),true,'locomotive must be unlocked');
        await page.locator('#workshop-next').tap();
    }
    assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),id);
}
async function touchSwipe(page,session,dx,dy=0){
    const track=page.locator('#workshop-track');
    await track.scrollIntoViewIfNeeded();
    const box=await track.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=5;i++)await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y:y+dy*i/5}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
test('Workshop mobile entry, persistent loadout, abilities and online isolation',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(name)){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
        res.end(await readFile(join(__dirname,'..',name)));
    });await new Promise(r=>server.listen(0,'127.0.0.1',r));
    let browser;const errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [language,locale] of [['pl','pl-PL'],['en','en-GB']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            await context.addInitScript(()=>{
                localStorage.setItem('zwrotnica:country:v1','pl');
                if(!localStorage.getItem('switchyard:online:profile:1'))localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-0123456789AB',token:'a'.repeat(64)}));
            });
            const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
            await page.goto('http://127.0.0.1:'+server.address().port+'/?lang='+language+'&country=pl');
            await page.locator('#home:not([hidden])').waitFor();
            await page.locator('#homeWorkshop').tap();
            assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'classic');
            assert.equal(await page.locator('#workshop-prev').isDisabled(),true);
            assert.equal(await page.locator('#workshop-next').isDisabled(),true);
            assert.equal(await page.locator('#content select').count(),0);
            await page.locator('#workshop-back').tap();
            await page.evaluate(()=>{for(const id of ['city','mountain'])for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,id,stage,3,200);saveCampaignProgress(campaignProgress);showHome()});
            await page.locator('#homeWorkshop').tap();
            assert.match(await page.locator('#modalName').innerText(),language==='pl'?/Warsztat/:/Workshop/);
            const layout=await page.evaluate(()=>{
                const rect=selector=>document.querySelector(selector).getBoundingClientRect();
                const stage=rect('#workshop-track'),sprite=rect('.workshop-model canvas'),caption=rect('#workshop-current');
                return {stage:stage.width,sprite:sprite.width,stacked:caption.top>=stage.bottom};
            });
            assert.ok(layout.stage>=125&&layout.sprite>=90&&layout.stacked,JSON.stringify(layout));
            const plain=await page.locator('.workshop-model canvas').evaluate(c=>c.toDataURL());
            assert.match(await page.locator('#workshop-swipe-hint').innerText(),language==='pl'?/Przesuń palcem/:/Swipe left or right/);
            const cdp=await context.newCDPSession(page);
            await touchSwipe(page,cdp,-85);
            assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'ty2');
            assert.notEqual(await page.locator('.workshop-model canvas').evaluate(c=>c.toDataURL()),plain);
            assert.equal(await page.evaluate(()=>campaignProgress.skin),'pt47');
            assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),560);
            await touchSwipe(page,cdp,85);
            assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'pt47');
            await touchSwipe(page,cdp,3,-90);
            assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'pt47');
            await cdp.detach();
            await page.locator('#workshop-next').tap();
            assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'ty2');
            await page.locator('#workshop-prev').tap();
            assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'pt47');
            await page.locator('[data-buy-upgrade="precision"]').tap();
            assert.match(await page.locator('.workshop-purchase-success').innerText(),language==='pl'?/Ulepszenie kupione!/:/Upgrade purchased!/);
            const tx=await page.locator('.workshop-transaction').innerText();
            assert.ok(tx.includes(await page.evaluate(()=> '−'+formatGameCurrency(45))));
            assert.ok(tx.includes(await page.evaluate(()=>formatGameCurrency(560)+' → '+formatGameCurrency(515))));
            assert.notEqual(await page.locator('.workshop-model canvas').evaluate(c=>c.toDataURL()),plain);
            assert.match(await page.locator('.workshop-fitted').innerText(),/1\/3/);
            assert.equal(await page.locator('[data-equip-upgrade]').count(),0);
            await page.locator('#workshop-next').tap();
            assert.match(await page.locator('.workshop-fitted').innerText(),/1\/3/);
            await page.locator('#workshop-prev').tap();
            for(const id of ['precision','departure','switchman','brake'])await page.locator('[data-buy-upgrade="'+id+'"]').tap();
            const all=['precision','switchman','brake','departure'];
            assert.deepEqual(await page.evaluate(()=>workshopEquipment(campaignProgress,'pt47')),all);
            assert.deepEqual(await page.evaluate(()=>workshopEquipment(campaignProgress,'ty2')),all);
            assert.equal(await page.locator('[data-equip-upgrade]').count(),0);
            await page.reload();await page.locator('#home:not([hidden])').waitFor();
            assert.deepEqual(await page.evaluate(()=>workshopEquipment(campaignProgress,'pt47')),all);
            // Deterministic two-train puzzle, with the canonical route and real UI controls.
            await page.evaluate(()=>{startClassic(7);reset(7,false,generateLevel(7,seededRandom(23)));});
            const snapshot=await page.evaluate(()=>{
                const prior=campaignProgress,rank=workshopRank('precision');
                const bought=workshopPurchase(prior,'pt47','precision');
                if(!bought)throw Error('fixture cannot buy another rank');
                campaignProgress=bought;
                const during=workshopRank('precision'),newRank=workshopRanks(bought,'ty2').precision;
                campaignProgress=prior;
                return {rank,during,newRank};
            });
            assert.deepEqual(snapshot,{rank:2,during:2,newRank:3});
            const initial=await page.evaluate(()=>{
                const entry=[...plan()].find(([i,g])=>l.sw?.[i]&&g.owner===0);
                if(!entry)throw Error('missing switch');const [i,{need}]=entry;
                function alignExcept(){for(let j=0;j<200;j++){const fix=corrections().find(([k])=>k!==i);if(!fix)break;document.querySelector('[data-i="'+fix[0]+'"]').click()}}
                alignExcept();
                if(tiles[i]===need)document.querySelector('[data-i="'+i+'"]').click();
                return {i,need,old:tiles[i],left:workshopRemaining('switchman'),moves};
            });
            assert.notEqual(initial.old,initial.need);assert.equal(initial.left,1);
            // The panel is informational, not required for activation.
            await page.locator('#workshopToggle').tap();assert.equal(await page.locator('#workshopClose').getAttribute('aria-label'),language==='pl'?'Zamknij':'Close');
            assert.equal(await page.locator('[data-workshop-action]').count(),0);
            assert.match(await page.locator('[data-workshop-status="switchman"]').innerText(),/1\/1/);
            await page.keyboard.press('Escape');assert.equal(await page.locator('#workshopPanel').isHidden(),true);
            await page.locator('#workshopToggle').tap();await page.evaluate(()=>closeWorkshopPanel());assert.equal(await page.locator('#workshopPanel').isHidden(),true);
            await page.locator('#workshopToggle').tap();await page.locator('#workshopClose').tap();assert.equal(await page.locator('#workshopPanel').isHidden(),true);
            const auto=await page.evaluate(({i,need})=>{
                document.querySelector('#go').click();
                for(let j=0;j<2000&&mode==='run'&&workshopRemaining('switchman');j++)advance(.025);
                return {tile:tiles[i],left:workshopRemaining('switchman'),hints,moves,passed:fleet[0].passed.has(i)};
            },initial);
            assert.deepEqual(auto,{tile:initial.need,left:0,hints:3,moves:initial.moves,passed:true});
            // Create a real disconnected tile immediately ahead of moving B.
            // A keeps advancing while B stops, with its blocks held.
            const brake=await page.evaluate(()=>{
                startClassic(7);reset(7,false,generateLevel(7,seededRandom(23)));
                function align(){for(let j=0;j<200&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
                align();document.querySelector('#go').click();
                const A=fleet[0],B=fleet[1];
                for(let j=0;j<2000&&mode==='run'&&!(B.launched&&B.pos>=0&&!A.arrived&&!A.exiting&&!l.sw?.[B.next.i]&&B.next.i>=0&&!occupied.has(B.next.i)&&B.edge-B.pos<.12);j++){align();advance(.025)}
                const tile=B.next.i,from=B.next.from;
                if(tile<0||occupied.has(tile)||l.sw?.[tile]||A.arrived||A.exiting)throw Error('no concurrent brake opportunity');
                const need=tiles[tile];for(let j=0;j<4&&trackConnects(tile,from);j++)document.querySelector('[data-i="'+tile+'"]').click();
                if(trackConnects(tile,from))throw Error('fixture cannot make a gap');
                for(let j=0;j<100&&mode==='run'&&workshopRemaining('brake');j++)advance(.025);
                const before=[A.pos,B.pos],locks=[...occupied].filter(([i,block])=>block.train===1).map(([i])=>i);
                advance(.1);const after=[A.pos,B.pos];
                return {before,after,left:workshopRemaining('brake'),paused,locks:locks.every(i=>occupied.get(i)?.train===1),mode,need};
            });
            assert.ok(brake.after[0]>brake.before[0],JSON.stringify(brake));assert.equal(brake.before[1],brake.after[1]);assert.equal(brake.left,0);assert.equal(brake.paused,false);assert.ok(brake.locks);
            // The real local age screen now guards even seeded online profiles.
            await page.evaluate(()=>showHome());await page.locator('#homeOnline').tap();
            const labels=language==='pl'?['Dzień','Miesiąc','Rok','Dalej']:['Day','Month','Year','Continue'];
            await page.getByLabel(labels[0],{exact:true}).fill('10');
            await page.getByLabel(labels[1],{exact:true}).fill('4');
            await page.getByLabel(labels[2],{exact:true}).fill('1980');
            await page.getByRole('button',{name:labels[3],exact:true}).tap();
            await page.waitForFunction(()=>window.SwitchyardOnline.externalAllowed());
            await page.evaluate(()=>window.SwitchyardOnline.closeIfOpen());
            // Online challenge physics/replay protocol stays unchanged, and practice earns nothing.
            const isolation=await page.evaluate(()=>{
                const gold=workshopBalance(campaignProgress);
                startChallenge({kind:'daily',level:7,seed:23,difficulty:'normal',id:'d:workshop-fixture'});
                const challenge={bonus:points().workshop,rank:workshopRank('precision'),time:limit,expected:timetable(7,'normal').limit,active:workshopAutoBrake(fleet[0],fleet[0].next.i,fleet[0].next.from)};
                startTraining(7);
                return {challenge,gold,after:workshopBalance(campaignProgress),practiceRank:workshopRank('precision')};
            });
            assert.deepEqual(isolation.challenge,{bonus:0,rank:0,time:isolation.challenge.expected,expected:isolation.challenge.expected,active:false});
            assert.equal(isolation.gold,isolation.after);assert.equal(isolation.practiceRank,0);
            if(language==='pl'){
                // Extend the verified progression fixture, then choose a new loadout through the mobile shop.
                await page.evaluate(()=>{for(const id of ['port','mazury'])for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,id,stage,3,200);saveCampaignProgress(campaignProgress);showHome()});
                await page.locator('#homeWorkshop').tap();
                for(const id of ['undo','undo','shield','shield','perfect'])await page.locator('[data-buy-upgrade="'+id+'"]').tap();
                assert.deepEqual(await page.evaluate(()=>workshopEquipment(campaignProgress,'pt47')),['precision','switchman','brake','departure','undo','shield','perfect']);
                // The last wrong manual rotation is automatically restored
                // on approach; it must not count as a player's second move.
                const undo=await page.evaluate(()=>{
                    const setup=()=>{startClassic(0);reset(0,false,generateLevel(0,seededRandom(23)))};
                    setup();
                    function align(){for(let j=0;j<200&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
                    align();const i=l.services[0].path[0],before=tiles[i];
                    document.querySelector('[data-i="'+i+'"]').click();
                    const changed=tiles[i],m=moves,beforeEntry=workshopUndoable();
                    document.querySelector('#go').click();
                    for(let j=0;j<300&&mode==='run'&&(!fleet[0].passed.has(i)||occupied.has(i));j++)advance(.025);
                    return {before,changed,restored:tiles[i],left:workshopRemaining('undo'),counted:moves===m,beforeEntry,entered:fleet[0].passed.has(i),occupied:occupied.has(i),afterEntry:workshopUndoable()};
                });
                assert.notEqual(undo.before,undo.changed);assert.equal(undo.restored,undo.before);assert.equal(undo.left,1);assert.ok(undo.counted&&undo.beforeEntry&&undo.entered&&!undo.occupied&&!undo.afterEntry,JSON.stringify(undo));
                // Shield holds the consist before exactly the faulty tile and retains its prior blocks.
                const safety=await page.evaluate(()=>{
                    reset(0,false,generateLevel(0,seededRandom(23)));
                    function align(){for(let j=0;j<200&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
                    align();const route=fleet[0].route,idx=2,i=route.path[idx],previous=route.path[idx-1],need=Number(route.turns[idx]);
                    const from=[-l.w,1,l.w,-1].indexOf(previous-i);
                    for(let j=0;j<4&&trackConnects(i,from);j++)document.querySelector('[data-i="'+i+'"]').click();
                    if(trackConnects(i,from))throw Error('fixture cannot make a gap');
                    runWorkshop.lastTurn=null; // simulate an earlier error, not the last rotation
                    document.querySelector('#go').click();
                    for(let j=0;j<1000&&mode==='run'&&!fleet[0].shieldStopped;j++)advance(.025);
                    const f=fleet[0],stopped=f.shieldStopped,before=f.pos,left=workshopRemaining('shield'),locked=occupied.get(previous)?.train===0;
                    advance(.5);
                    const stationary=f.pos===before,oneCharge=workshopRemaining('shield')===left;
                    for(let j=0;j<4&&tiles[i]!==need;j++)document.querySelector('[data-i="'+i+'"]').click();
                    for(let j=0;j<2000&&mode==='run';j++)advance(.025);
                    return {stopped,left,locked,stationary,oneCharge,mode,issue,bonus:points().perfect};
                });
                assert.deepEqual(safety,{stopped:true,left:1,locked:true,stationary:true,oneCharge:true,mode:'won',issue:'',bonus:0});
                // A genuine clean three-star route pays the perfect bonus exactly once.
                const perfect=await page.evaluate(()=>{
                    reset(0,false,generateLevel(0,seededRandom(23)));
                    for(let j=0;j<200&&corrections().length;j++){
                        const [i,{need}]=corrections()[0],cell=document.querySelector('[data-i="'+i+'"]');
                        if(!l.sw?.[i]&&tiles[i]<4&&(need-tiles[i]+4)%4===3)cell.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
                        else cell.click();
                    }
                    document.querySelector('#go').click();for(let j=0;j<2000&&mode==='run';j++)advance(.025);
                    const p=points(),base=p.fields*fieldPoints+p.station+p.bridge;
                    return {mode,stars:rating(),bonus:p.perfect,want:Math.floor(base/10)};
                });
                assert.equal(perfect.mode,'won');assert.equal(perfect.stars,3);assert.equal(perfect.bonus,perfect.want);assert.ok(perfect.bonus>0);
                // Buy a warning from the actual shop. No warning is spent while
                // planning; it triggers once on approach and then expires.
                await page.evaluate(()=>showHome());await page.locator('#homeWorkshop').tap();
                await page.locator('[data-buy-upgrade="warning"]').tap();
                const warning=await page.evaluate(()=>{
                    startClassic(0);reset(0,false,generateLevel(0,seededRandom(23)));
                    for(let j=0;j<200&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();
                    const path=fleet[0].route.path,i=path[1],need=tiles[i];
                    document.querySelector('[data-i="'+i+'"]').click();
                    const before=workshopRemaining('warning');document.querySelector('#go').click();
                    for(let j=0;j<600&&mode==='run'&&workshopRemaining('warning');j++)advance(.025);
                    const marked=runWorkshop.warning?.cells.includes(i),left=workshopRemaining('warning');
                    // Repair and let the next four seconds elapse; no second charge.
                    while(tiles[i]!==need&&!occupied.has(i))document.querySelector('[data-i="'+i+'"]').click();
                    for(let j=0;j<200&&mode==='run';j++)advance(.025);
                    return {before,marked,left,after:workshopRemaining('warning'),panel:document.querySelector('#workshopPanel').hidden};
                });
                assert.deepEqual(warning,{before:1,marked:true,left:0,after:0,panel:true});
                // Freight works on any locomotive on cargo routes. Cargo enters
                // the port manifest, and only actual arrivals award the cargo bonus.
                await page.evaluate(()=>{while(!locomotiveProgress(locomotiveById('et22'),campaignProgress).unlocked){const {id,stage}=campaignResume(campaignProgress);awardCampaign(campaignProgress,id,stage,3,200)}saveCampaignProgress(campaignProgress);showHome()});await page.locator('#homeWorkshop').tap();
                assert.equal(await page.locator('[data-buy-upgrade="freight"]').count(),1);
                await page.locator('[data-buy-upgrade="freight"]').tap();await page.locator('[data-buy-upgrade="freight"]').tap();
                assert.equal(await page.evaluate(()=>campaignProgress.skin),'pt47');
                const cargo=await page.evaluate(()=>{
                    startCampaign('port',0);
                    const manifest=fleet.every(f=>f.cargo),before=points().cargo;
                    const fix=()=>{for(let n=0;n<300&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()};
                    fix();document.querySelector('#go').click();let partial=false;
                    for(let j=0;j<12000&&mode==='run';j++){
                        fix();const next=nextPortDispatch();
                        if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)document.querySelector('#portDispatch').click();
                        advance(.025);
                        if(fleet.some(f=>f.arrived)&&!fleet.every(f=>f.arrived))partial=partial||points().cargo===fleet.reduce((sum,f)=>sum+(f.arrived?f.passed.size*2:0),0);
                    }
                    const result={manifest,before,partial,mode,issue,bonus:points().cargo,want:fleet.reduce((sum,f)=>sum+2*f.passed.size,0)};
                    startClassic(0);
                    result.classic=fleet.some(f=>f.cargo)||points().cargo!==0;
                    return result;
                });
                assert.ok(cargo.manifest&&cargo.partial);assert.equal(cargo.before,0);assert.equal(cargo.mode,'won',JSON.stringify(cargo));assert.equal(cargo.bonus,cargo.want);assert.equal(cargo.classic,false);
            }
            await context.close();
        }
        // Desktop: keyboard arrows, Home/End, mouse drag, and explicit
        // selection of an already-unlocked model all share the same picker.
        const desktop=await browser.newContext({locale:'en-GB',viewport:{width:1280,height:800}});
        await desktop.addInitScript(()=>localStorage.setItem('zwrotnica:country:v1','pl'));
        const page=await desktop.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
        await page.goto('http://127.0.0.1:'+server.address().port+'/?lang=en&country=pl');
        await page.locator('#home:not([hidden])').waitFor();
        await page.evaluate(()=>{for(const id of ['city','mountain'])for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,id,stage,3,200);saveCampaignProgress(campaignProgress);showHome()});
        await page.locator('#homeWorkshop').click();
        await page.locator('#workshop-track').press('ArrowRight');
        assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'ty2');
        await page.locator('#workshop-track').press('End');
        assert.ok(await page.locator('#workshop-next').isDisabled());
        await page.locator('#workshop-track').press('Home');
        assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'pt47');
        const box=await page.locator('#workshop-track').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
        await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-85,y,{steps:5});await page.mouse.up();
        assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),'ty2');
        assert.equal(await page.evaluate(()=>campaignProgress.skin),'pt47');
        assert.equal(await page.evaluate(()=>workshopRanks(campaignProgress,'ty2').precision),undefined);
        await page.locator('#workshop-equip').click();
        assert.equal(await page.evaluate(()=>campaignProgress.skin),'ty2');
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>campaignProgress.skin),'ty2');
        await desktop.close();
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
