'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const root=path.join(__dirname,'..');
test('Tourist is local, all regions open, safe manual trains, missions retained, no timer or rewards, isolated online and normal progression',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const locale of ['pl-PL','en-GB']){
      const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
      await experiencedMechanics(page);await page.addInitScript(()=>{if(!localStorage.getItem('zwrotnica:campaigns:v1'))localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify({version:1,routes:{city:[{stars:3,points:100}]},last:{id:'city',stage:0},layoutSeed:1323}));localStorage.setItem('zwrotnica:country:v1','pl');localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-0123456789AB',token:'a'.repeat(64)}))});
      page.on('pageerror',err=>errors.push(String(err)));
      await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
      const normal=await page.evaluate(()=>JSON.stringify(campaignProgress));
      await page.locator('#homeCampaigns').tap();
      assert.equal(await page.locator('[data-region="mountain"]').isDisabled(),true);
      await page.locator('#mapMode').tap();await page.locator('[data-pace="tourist"]').tap();
      assert.match(await page.locator('#mapMode').innerText(),locale==='pl-PL'?/Turysta/:/Tourist/);
      assert.equal(await page.locator('[data-region]:disabled').count(),0);
      assert.equal(await page.locator('[data-region]:enabled').count(),11);
      await page.locator('[data-region="mountain"]').tap();
      assert.equal(await page.locator('[data-stage="0"]').isEnabled(),true);
      assert.equal(await page.locator('[data-stage="1"]').isDisabled(),true);
      await page.evaluate(()=>startCampaign('city',0));
      const initial=await page.evaluate(()=>{
        function align(){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1)}
        const grid=JSON.stringify(l);align();advance(300);
        return {mode,remaining,limit,reference:scoreReference.timeBonus,grid,manual:touristMode(),owned:Object.keys(runWorkshop.owned),normal:JSON.stringify(campaignProgress),position:fleet[0].pos};
      });
      assert.equal(initial.mode,'ready');assert.equal(initial.remaining,0);assert.equal(initial.limit,0);assert.equal(initial.reference,0);assert.equal(initial.position,-.58);assert.deepEqual(initial.owned,[]);assert.equal(initial.normal,normal);
      assert.equal(await page.locator('#time').isHidden(),true);
      assert.match(await page.locator('#caption').innerText(),locale==='pl-PL'?/Ręczny odjazd/i:/Manual departure/i);
      await page.locator('#go').tap();await page.locator('[data-tourist-train="0"]').tap();
      const single=await page.evaluate(()=>{const pos=fleet[0].pos;advance(15);return {same:pos===fleet[0].pos,paused,stopped:fleet[0].touristStopped,bonus:workshopRemaining('brake')}});
      assert.deepEqual(single,{same:true,paused:false,stopped:true,bonus:0});
      for(let i=0;i<5;i++){await page.locator('[data-tourist-train="0"]').tap();await page.locator('[data-tourist-train="0"]').tap();}
      await page.locator('[data-tourist-train="0"]').tap();
      const first=await page.evaluate(()=>{for(let j=0;j<8000&&mode==='run';j++)advance(.025);return {mode,stars:rating(),score:points(),normal:JSON.stringify(campaignProgress),tourist:touristProgress.routes.city[0],stage:playUnlocked('city'),gain:runWorkshop.goldGain,unlocks:newRewards.length,board:JSON.stringify(l)}});
      assert.equal(first.mode,'won');assert.equal(first.score.timeBonus,0);assert.equal(first.stage,1);assert.equal(first.gain,0);assert.equal(first.unlocks,0);assert.equal(first.normal,normal);assert.ok(first.tourist.stars>=1);
      await page.evaluate(()=>{retry();});assert.equal(await page.evaluate(()=>JSON.stringify(l)),initial.grid);
      // A late region opens at its first stage even when normal gates are locked.
      await page.evaluate(()=>startCampaign('port',0));assert.equal(await page.evaluate(()=>fleet.length),2);
      for(const size of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){
        await page.setViewportSize(size);await page.waitForFunction(()=>{const p=document.querySelector('[data-tourist-train="0"]').getBoundingClientRect();return p.width>=44&&p.height>=44&&p.top>=0&&p.bottom<=innerHeight+1&&p.left>=0&&p.right<=innerWidth+1});
      }
      const multi=await page.evaluate(()=>{
        function fix(){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1)}
        fix();depart();
        const sentEarly=manualDispatch();
        for(let i=0;i<1000&&!portDispatchStatus().ready;i++){fix();advance(.025);}
        const ready=portDispatchStatus().ready&&!fleet[1].launched;
        const launched=manualDispatch();
        // Wait until A has cleared the shared approach; stop B while A runs.
        for(let i=0;i<1000&&!(fleet[1].launched&&fleet[1].pos>=0&&!fleet[0].arrived);i++){fix();advance(.025);}
        const A=fleet[0],B=fleet[1];const stopped=toggleTouristTrain(1),pos=B.pos,aPos=A.pos,locks=[...occupied].filter(([i,b])=>b.train===1).map(([i])=>i);
        advance(.1);const independent=B.pos===pos&&A.pos>aPos&&!paused,retained=locks.every(i=>occupied.get(i)?.train===1);
        toggleTouristTrain(1);
        for(let i=0;i<16000&&mode==='run';i++){fix();advance(.025);}
        return {sentEarly,ready,launched,stopped,independent,retained,mode,issue,normal:JSON.stringify(campaignProgress)};
      });
      assert.equal(multi.sentEarly,false);assert.ok(multi.ready&&multi.launched&&multi.stopped&&multi.independent&&multi.retained,JSON.stringify(multi));assert.equal(multi.mode,'won',JSON.stringify(multi));assert.equal(multi.normal,normal);
      // Tourist still requires operational actions, but taking time while
      // stopped is not penalized. Non-port multi-train station dispatch is manual.
      const missions=await page.evaluate(()=>{
        function setup(id,stage){for(let i=0;i<stage;i++)awardTourist(touristProgress,id,i,1,100);startCampaign(id,stage);}
        function fix(){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1)}
        function play(id,stage){
            setup(id,stage);fix();depart();let stopped=false,reopened=false,manual=portDispatchMode(),waited=false;
            for(let t=0;t<24000&&mode==='run';t++){
                fix();
                const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)manualDispatch();
                if(operation.kind==='crossing'){
                    const distance=operationDistance();
                    if(operation.phase==='open'&&distance>=operation.window.near&&distance<=operation.window.far){
                        operationAction();
                        const f=fleet[operation.train];toggleTouristTrain(f.id);const before=f.pos;
                        for(let i=0;i<1600&&mode==='run';i++)advance(.025);
                        stopped=f.pos===before&&!operation.penalty;
                        toggleTouristTrain(f.id);
                    }
                    if(operation.phase==='clear'){for(let i=0;i<280;i++)advance(.025);reopened=operationAction();waited=true;}
                }else if(operation.phase==='waiting'){operationAction();waited=true;if(operation.kind==='cargo'){const layout=operation.loading.layout;for(const p of layout.solution){document.querySelector('[data-cargo-piece="'+p.id+'"]').click();document.querySelector('#cargoGrab').click();if(p.turn)document.querySelector('#cargoRotate').click();document.querySelector('[data-cargo-slot="'+(p.y*layout.w+p.x)+'"]').click();document.querySelector('#cargoGrab').click();}if(!cargoComplete(layout,operation.loading.placed))throw Error('Cargo packing failed');requestModalClose();}}
                else if(operation.phase==='ready'){operationAction();reopened=true;}
                advance(.025);
            }
            return {kind:operation.kind,mode,issue,bonus:points().operation,penalty:operation.penalty,manual,stopped,reopened,waited,phase:operation.phase};
        }
        const crossing=play('podlasie',2),station=play('mountain',3),cargo=play('port',4);
        return {crossing,station,cargo,normal:JSON.stringify(campaignProgress)};
      });
      assert.equal(missions.crossing.mode,'won',JSON.stringify(missions));assert.equal(missions.crossing.bonus,120);assert.ok(missions.crossing.stopped&&missions.crossing.waited&&missions.crossing.reopened&&!missions.crossing.penalty);
      assert.equal(missions.station.mode,'won',JSON.stringify(missions));assert.equal(missions.station.bonus,100);assert.ok(missions.station.manual&&missions.station.reopened&&missions.station.waited);
      assert.equal(missions.cargo.mode,'won',JSON.stringify(missions));assert.equal(missions.cargo.bonus,150);assert.ok(missions.cargo.manual&&missions.cargo.reopened&&missions.cargo.waited);
      assert.equal(missions.normal,normal);
      // Non-port multi-train training also waits for manual release and never persists.
      const training=await page.evaluate(()=>{
        const before=JSON.stringify(touristProgress);startTraining(10);for(let n=0;n<300&&corrections().length;n++)rotate(corrections()[0][0],1);depart();for(let i=0;i<1300&&mode==='run';i++){for(let n=0;n<200&&corrections().length;n++)rotate(corrections()[0][0],1);advance(.025);}
        return {manual:portDispatchMode(),unlaunched:!fleet[1].launched,same:JSON.stringify(touristProgress)===before};
      });assert.deepEqual(training,{manual:true,unlaunched:true,same:true});
      // Switch to online config: no tourist controls, ordinary countdown, no override allowed.
      await page.evaluate(()=>showHome());await page.locator('#homeOnline').tap();
      const labels=locale==='pl-PL'?['Dzień','Miesiąc','Rok','Dalej']:['Day','Month','Year','Continue'];
      await page.getByLabel(labels[0],{exact:true}).fill('10');await page.getByLabel(labels[1],{exact:true}).fill('4');await page.getByLabel(labels[2],{exact:true}).fill('1980');
      await page.getByRole('button',{name:labels[3],exact:true}).tap();await page.waitForFunction(()=>window.SwitchyardOnline.externalAllowed());await page.evaluate(()=>window.SwitchyardOnline.closeIfOpen());
      const isolation=await page.evaluate(()=>{
        startChallenge({kind:'daily',level:7,seed:23,difficulty:'normal',id:'d:tourist-fixture'});
        const online={mode:touristMode(),limit,manual:portDispatchMode(),hidden:document.querySelector('#touristControls').hidden,stop:toggleTouristTrain(0),rejected:false};
        try{startChallenge({kind:'daily',level:7,seed:23,difficulty:'tourist',id:'d:invalid'});}catch{online.rejected=true;}
        SwitchyardGame.exitChallenge();return {online,restored:difficulty};
      });assert.equal(isolation.online.mode,false);assert.ok(isolation.online.limit>0);assert.equal(isolation.online.manual,false);assert.equal(isolation.online.hidden,true);assert.equal(isolation.online.stop,false);assert.equal(isolation.online.rejected,true);assert.equal(isolation.restored,'tourist');
      await page.evaluate(()=>{startCampaign('mountain',0);showHome()});
      await page.reload();await page.locator('#home:not([hidden])').waitFor();
      assert.equal(await page.evaluate(()=>difficulty),'tourist');
      assert.equal(await page.evaluate(()=>touristProgress.routes.city.length),1);
      // Toggle out while playing in a normal-locked region. Explicit confirmation and no gate bypass.
      await page.evaluate(()=>{startCampaign('mountain',0);depart();chooseDifficulty()});
      await page.locator('[data-pace="normal"]').tap();await page.locator('#switch-mode').tap();
      assert.equal(await page.evaluate(()=>difficulty),'normal');assert.equal(await page.evaluate(()=>campaignId),'city');
      assert.equal(await page.evaluate(()=>campaignAvailable(campaignProgress,'mountain')),false);
      assert.equal(await page.evaluate(()=>JSON.stringify(campaignProgress.routes)),JSON.stringify(JSON.parse(normal).routes));
      assert.equal(await page.locator('#touristControls').isHidden(),true);
      await page.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
