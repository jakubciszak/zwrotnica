'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');

test('Operations use safe private straight track on every available choice, across 24 seeded worlds',async()=>{
    const source=(await Promise.all(['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFile(path.join(root,x),'utf8')))).join('\n');
    const result=vm.runInNewContext(source+`\n(()=>{const found=[];for(let i=1;i<=24;i++)for(const country of countryList){selectCampaignCountry(country.id);for(const c of campaignList)for(let stage=0;stage<8;stage++){const b=campaignLoopBoard(campaignBoard(c.id,stage,{layoutSeed:i*7919,legacyRouteCounts:{}}).board),op=campaignOperation(b,c.id,stage);if(op)found.push({b,op,id:c.id,stage})}}return found})()`);
    assert.ok(result.length>1600);const types=new Set();let terminals=0;
    for(const {b,op,stage} of result){
        types.add(op.kind);assert.ok(stage>=2);assert.ok(!b.sw?.[op.tile]);assert.notEqual(op.tile,b.gate?.key);assert.notEqual(op.tile,b.gate?.bridge);assert.notEqual(op.tile,b.bonus);
        const paths=s=>[s.path,s.alternative?.path,s.loopAlternative?.path].filter(Boolean);
        for(const [id,s] of b.services.entries())for(const p of paths(s)){
            if(id!==op.train||(op.branchRequired&&p===s.path))assert.ok(!p.includes(op.tile));else{assert.ok(p.indexOf(op.tile)>=4&&p.indexOf(op.tile)<=p.length-4);assert.equal(p.indexOf(op.tile),p.lastIndexOf(op.tile));}
        }
        const own=b.services[op.train],route=op.branchRequired?own.alternative:own;assert.ok(Number(route.turns[route.path.indexOf(op.tile)])>=4);if(op.branchRequired){assert.equal(op.kind,'cargo');terminals++;}
        const other=new Set(b.services.flatMap((s,id)=>id===op.train?[]:paths(s).flat()));for(const p of paths(own).filter(p=>p.includes(op.tile))){const j=p.indexOf(op.tile);assert.ok(!other.has(p[j-1])&&!other.has(p[j-2]));}
    }
    assert.deepEqual([...types].sort(),['cargo','crossing','station']);assert.ok(terminals>20,terminals);
});

test('Real mobile operations: early/late gates, safe wait, reopen, timed passenger and spatial cargo stops, pause, fast-forward and PL/EN UI',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];try{for(const locale of ['pl-PL','en-GB']){
      const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
      await page.evaluate(()=>{selectCampaignCountry('pl');campaignProgress=createCampaignProgress(null);campaignProgress.layoutSeed=12345;for(const c of campaignList){if(c.id==='podlasie'){for(let i=0;i<2;i++)awardCampaign(campaignProgress,c.id,i,3,200);break}for(let i=0;i<8;i++)awardCampaign(campaignProgress,c.id,i,3,200)}startCampaign('podlasie',2)});
      assert.equal(await page.locator('#operationBar').isVisible(),true);assert.match(await page.locator('#operationName').innerText(),locale==='pl-PL'?/Rogatki/:/Crossing gates/);assert.equal(await page.locator('#operationAction').isDisabled(),true);
      const marker=await page.evaluate(()=>operation.tile);assert.match(await page.locator('[data-i="'+marker+'"]').getAttribute('aria-label'),locale==='pl-PL'?/Zadanie kolejowe/:/Railway operation/);
      for(const size of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){
        await page.setViewportSize(size);await page.waitForFunction(()=>{const r=document.querySelector('#operationAction').getBoundingClientRect();return r.width>=38&&r.height>=34&&r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1});
      }
      if(process.env.OPERATION_SCREEN)await page.screenshot({path:process.env.OPERATION_SCREEN});
      const crossing=await page.evaluate(()=>{
        function fix(){for(let n=0;n<300&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
        function click(){if(!document.querySelector('#operationAction').disabled)document.querySelector('#operationAction').click()}
        function run(kind){fix();document.querySelector('#go').click();document.querySelector('#fastForward').click();document.querySelector('#fastForward').click();if(kind==='early')click();let blocked=false,slow=false,closed=false,reopened=false,held=false;
          for(let t=0;t<12000&&mode==='run';t++){
            fix();if(operationUrgent()&&playbackRate===1)slow=true;
            if(operation.phase==='open'&&['correct','lateOpen'].includes(kind)&&operationDistance()>=operation.window.near&&operationDistance()<=operation.window.far){click();closed=true;}
            if(operation.phase==='blocked'){
                blocked=true;const f=fleet[operation.train],pos=f.pos;advance(.25);held=!f.passed.has(operation.tile)&&Math.abs(pos-f.pos)<.002;click();closed=true;
            }
            if(operation.phase==='clear'){if(kind==='lateOpen'&&elapsed<=operation.deadline){advanceOfflineFrame(.025);continue;}click();reopened=true;}
            advanceOfflineFrame(.025);
          }return {mode,issue,bonus:points().operation,phase:operation.phase,penalty:operation.penalty,blocked,closed,reopened,slow,held};
        }
        const correct=run('correct');retry();const early=run('early');retry();const late=run('late');retry();const lateOpen=run('lateOpen');return {correct,early,late,lateOpen};
      });
      assert.equal(crossing.correct.mode,'won',JSON.stringify(crossing));assert.equal(crossing.correct.bonus,120);assert.ok(crossing.correct.closed&&crossing.correct.reopened&&crossing.correct.slow);assert.equal(crossing.correct.penalty,false);
      assert.equal(crossing.early.mode,'won');assert.equal(crossing.early.bonus,0);assert.equal(crossing.early.penalty,true);
      assert.equal(crossing.late.mode,'won');assert.equal(crossing.late.bonus,0);assert.ok(crossing.late.blocked&&crossing.late.held&&crossing.late.reopened);assert.equal(crossing.lateOpen.mode,'won');assert.equal(crossing.lateOpen.bonus,0);assert.equal(crossing.lateOpen.penalty,true);
      const stops=await page.evaluate(()=>{
        function setup(id,stage){startCampaign(id,stage);}
        function align(){for(let n=0;n<300&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
        function loadCargo(){const layout=operation.loading.layout;for(const p of layout.solution){document.querySelector('[data-cargo-piece="'+p.id+'"]').click();document.querySelector('#cargoGrab').click();if(p.turn)document.querySelector('#cargoRotate').click();document.querySelector('[data-cargo-slot="'+(p.y*layout.w+p.x)+'"]').click();document.querySelector('#cargoGrab').click();}if(!cargoComplete(layout,operation.loading.placed))throw Error('Cargo packing failed');requestModalClose();}
        function play(){align();document.querySelector('#go').click();let waiting=false,working=false,ready=false,held=false,pauseHeld=false;
          for(let t=0;t<16000&&mode==='run';t++){
            align();const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)document.querySelector('#portDispatch').click();
            if(operation.phase==='waiting'){
                waiting=true;const f=fleet[operation.train],pos=f.pos;advance(.2);held=pos===f.pos&&occupied.has(operation.tile);if(operation.kind==='station'&&elapsed+1e-8<operation.openFrom){advance(.025);continue;}document.querySelector('#operationAction').click();
                // Pause must not consume dwell time or move the stopped train.
                const prior=elapsed;paused=true;syncPlayback();advance(.5);pauseHeld=elapsed===prior&&f.pos===pos&&document.querySelector('#operationAction').disabled;if(operation.kind==='cargo'){working=true;loadCargo();}else {paused=false;syncPlayback();}
            }else if(operation.phase==='working')working=true;
            else if(operation.phase==='ready'){ready=true;document.querySelector('#operationAction').click();}
            advance(.025);
          }return {mode,issue,kind:operation.kind,bonus:points().operation,waiting,working,ready,held,pauseHeld,cargo:!!fleet[operation.train].missionCargo,arrived:fleet.every(f=>f.arrived)};
        }
        setup('mountain',3);const station=play();setup('port',4);const cargo=play();startTraining(10);return {station,cargo,classic:!operation&&document.querySelector('#operationBar').hidden};
      });
      for(const key of ['station','cargo']){const r=stops[key];assert.equal(r.mode,'won',JSON.stringify(stops));assert.ok(r.waiting&&r.working&&r.ready&&r.held&&r.pauseHeld&&r.arrived);assert.equal(r.kind,key)}
      assert.equal(stops.station.bonus,100);assert.equal(stops.cargo.bonus,150);assert.ok(stops.cargo.cargo&&stops.classic);
      if(locale==='pl-PL'){
        const branch=await page.evaluate(()=>{
          for(let seed=1;seed<1000;seed++){campaignProgress.layoutSeed=seed;const b=campaignLoopBoard(campaignBoard('port',7,campaignProgress).board);if(campaignOperation(b,'port',7)?.branchRequired)break;}
          startCampaign('port',7);if(!operation?.branchRequired)throw Error('Missing side terminal');
          function to(i,want){for(let j=0;j<4&&tiles[i]!==want;j++)rotate(i);}
          function loadCargo(){const layout=operation.loading.layout;for(const p of layout.solution){document.querySelector('[data-cargo-piece="'+p.id+'"]').click();document.querySelector('#cargoGrab').click();if(p.turn)document.querySelector('#cargoRotate').click();document.querySelector('[data-cargo-slot="'+(p.y*layout.w+p.x)+'"]').click();document.querySelector('#cargoGrab').click();}if(!cargoComplete(layout,operation.loading.placed))throw Error('Cargo packing failed');requestModalClose();}
        function play(kind){const d=l.optionalLoop;to(d.left,5);to(d.right,kind==='loop'?d.exit:5);
            function fix(){for(const [i,{need}] of corrections()){if(kind==='direct'&&(i===d.left||i===d.right))continue;to(i,need)}}
            fix();depart();let stopped=false;for(let i=0;i<20000&&mode==='run';i++){
              fix();const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)manualDispatch();
              if(['waiting','ready'].includes(operation.phase)){stopped=true;document.querySelector('#operationAction').click();if(operation.kind==='cargo'&&operation.phase==='working')loadCargo();}
              advance(.025);
            }
            const f=fleet[operation.train];return {mode,issue,bonus:points().operation,stopped,loaded:!!f.missionCargo,returned:f.log.length>f.passed.size,loop:f.chosen===f.route.loopAlternative,terminal:f.passed.has(operation.tile)};
          }
          const direct=play('direct');retry();const loop=play('loop');return {direct,loop};
        });
        assert.equal(branch.direct.mode,'lost',JSON.stringify(branch));assert.equal(branch.direct.issue,'operation-missed');assert.equal(branch.direct.terminal,false);
        assert.equal(branch.loop.mode,'won',JSON.stringify(branch));assert.ok(branch.loop.stopped&&branch.loop.loaded&&branch.loop.returned&&branch.loop.loop&&branch.loop.terminal);assert.equal(branch.loop.bonus,150);
      }
      await page.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r))}
});
