'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
test('Private rectangular campaign loop preserves the original board and gives a third legal path',async()=>{
    const source=await fs.readFile(path.join(root,'levels.js'),'utf8');
    const cases=vm.runInNewContext(source+`\n(()=>{let seed=1234567;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);return Array.from({length:16},(_,i)=>Array.from({length:100},()=>{const base=generateLevel(i+4,rng);return {base,expanded:campaignLoopBoard(base)}})).flat()})()`);
    for(const {base,expanded} of cases){
        const d=base.detour,service=expanded.services[d.train],loop=service.loopAlternative;
        assert.equal(expanded.grid,base.grid);assert.equal(expanded.m,base.m);assert.equal(expanded.services.length,base.services.length);
        assert.ok(loop);assert.ok(new Set(loop.path).size>new Set(service.alternative.path).size);assert.ok(new Set(service.alternative.path).size>new Set(service.path).size);
        assert.equal(new Set(expanded.sw[d.left]).size,3);assert.equal(new Set(expanded.sw[d.right]).size,3);
        assert.equal(loop.path.at(-1),service.path.at(-1));assert.equal(loop.turns.length,loop.path.length);
        const offsets=[-base.w,1,base.w,-1];const next=loop.path.slice(1);
        for(let k=0;k<loop.path.length;k++){
            const i=loop.path[k],t=Number(loop.turns[k]),from=k?offsets.indexOf(loop.path[k-1]-i):3,out=k+1<loop.path.length?offsets.indexOf(next[k]-i):1;
            const a=t%4,b=(a+(t>=4?2:1))%4;
            assert.ok((from===a&&out===b)||(from===b&&out===a));
            if(expanded.sw?.[i])assert.ok(expanded.sw[i].includes(t));
            else assert.equal(Number(base.grid[i])<4,t<4);
        }
        assert.equal(JSON.stringify(campaignRoundTrip(expanded)),JSON.stringify(expanded));
    }
    function campaignRoundTrip(b){return JSON.parse(JSON.stringify(b))}
});
test('Actual campaign board: shortcut, forward detour and full loop are playable; loops work with manual port dispatch',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];try{const page=await browser.newPage({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
      const outcomes=await page.evaluate(()=>{
        function to(i,need){for(let j=0;j<5&&tiles[i]!==need;j++){const opts=l.sw?.[i];const sign=opts&&opts[(opts.indexOf(tiles[i])+opts.length-1)%opts.length]===need?-1:1;rotate(i,sign)}if(tiles[i]!==need&&!occupied.has(i))throw Error('wrong turn '+i)}
        function solve(kind,repeat=false,assist,repairGap=false){let gapIntroduced=false;if(assist)runWorkshop.owned={...assist};const d=l.optionalLoop,s=l.services[d.train];if(kind==='loop'){to(d.left,5);to(d.right,d.exit)}else if(kind==='detour'){to(d.left,Number(s.alternative.turns[s.alternative.path.indexOf(d.left)]));to(d.right,Number(s.alternative.turns[s.alternative.path.indexOf(d.right)]))}else{to(d.left,5);to(d.right,5)}
          for(const [i,{need}] of corrections())to(i,need);depart();
          for(let step=0;step<16000&&mode==='run';step++){
            for(const [i,{need}] of corrections())if(!(gapIntroduced&&i===d.right))to(i,need);
            const train=fleet[d.train];
            // A disconnected alternate at a loop endpoint is still a real
            // error. The signalman must repair it before physical entry.
            if(repairGap&&!gapIntroduced&&train.next.i===d.right&&!occupied.has(d.right)){
                const wrong=l.sw[d.right].find(t=>{const a=t%4,b=(a+(t>=4?2:1))%4;return train.next.from!==a&&train.next.from!==b;});
                if(wrong===undefined)throw Error('missing disconnected switch setting');
                to(d.right,wrong);gapIntroduced=true;
            }
            if(repeat){const laps=fleet[d.train].log.filter(e=>e.i===d.right).length;if(laps===1&&!occupied.has(d.right))to(d.right,d.exit);}
            const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)manualDispatch();
            if(operation&&['waiting','ready'].includes(operation.phase)&&(operation.kind!=='station'||operation.phase==='ready'||elapsed+1e-8>=operation.openFrom)){
                                    document.querySelector('#operationAction').click();
                                    if(operation.kind==='cargo'&&operation.phase==='working'){const manifest=operation.loading.layout;for(const p of manifest.solution){document.querySelector('[data-cargo-piece="'+p.id+'"]').click();document.querySelector('#cargoGrab').click();if(p.turn)document.querySelector('#cargoRotate').click();document.querySelector('[data-cargo-slot="'+(p.y*manifest.w+p.x)+'"]').click();document.querySelector('#cargoGrab').click();}if(!cargoComplete(manifest,operation.loading.placed))throw Error('Cargo packing failed');requestModalClose();}
                                }
            advance(.025);
          }
          const f=fleet[d.train];return {mode,issue,fields:f.passed.size,points:points().total,grade:rating(),reference:scoreReference.total,base:basePoints().total,chosen:f.chosen===f.route.loopAlternative?'loop':f.chosen===f.route.alternative?'detour':'direct',expected:f.route.loopAlternative.path.length,visited:f.log.length,used:{...runWorkshop.used},gapIntroduced};
        }
        // Play all three options on exactly the same legacy geometry.
        delete campaignProgress.geometryVersion;delete campaignProgress.legacyGeometryCounts;
        for(let i=0;i<4;i++)awardCampaign(campaignProgress,'city',i,1,100);startCampaign('city',4);const direct=solve('direct');retry();const detour=solve('detour');retry();const loop=solve('loop');retry();const twice=solve('loop',true);retry();const twiceSignalman=solve('loop',true,{switchman:3});retry();const twiceUndo=solve('loop',true,{undo:3});retry();const twiceBoth=solve('loop',true,{switchman:3,undo:3,warning:1});retry();const directWithAssist=solve('direct',false,{switchman:3,undo:3});retry();const detourWithAssist=solve('detour',false,{switchman:3,undo:3});retry();const rescued=solve('direct',false,{switchman:3},true);
        for(let i=4;i<8;i++)awardCampaign(campaignProgress,'city',i,1,100);for(let i=0;i<8;i++)awardCampaign(campaignProgress,'mountain',i,1,100);startCampaign('port',0);const port=solve('loop');for(let i=1;i<7;i++)awardCampaign(campaignProgress,'port',i,1,100);startCampaign('port',7);const threeTrains=solve('loop');
        startTraining(10);return {direct,detour,loop,twice,twiceSignalman,twiceUndo,twiceBoth,directWithAssist,detourWithAssist,rescued,port,threeTrains,classicUnchanged:!l.optionalLoop};
      });
      for(const key of ['direct','detour','loop','twice','port','threeTrains'])assert.equal(outcomes[key].mode,'won',key+': '+JSON.stringify(outcomes[key]));assert.equal(outcomes.loop.chosen,'loop');assert.equal(outcomes.port.chosen,'loop');assert.ok(outcomes.direct.fields<outcomes.detour.fields&&outcomes.detour.fields<outcomes.loop.fields,JSON.stringify(outcomes));assert.ok(outcomes.loop.visited>outcomes.loop.fields);assert.equal(outcomes.twice.fields,outcomes.loop.fields);assert.ok(outcomes.twice.visited>outcomes.loop.visited);assert.equal(outcomes.direct.reference,outcomes.loop.reference);assert.equal(outcomes.detour.reference,outcomes.loop.reference);assert.equal(outcomes.twice.reference,outcomes.loop.reference);assert.ok(outcomes.loop.base>outcomes.direct.base);assert.ok(outcomes.twice.base<=outcomes.loop.base);assert.ok(outcomes.loop.grade>=outcomes.direct.grade);assert.equal(outcomes.loop.grade,3);assert.equal(outcomes.port.grade,3);assert.equal(outcomes.threeTrains.grade,3);assert.ok(outcomes.classicUnchanged);for(const key of ['twiceSignalman','twiceUndo','twiceBoth']){const run=outcomes[key];assert.equal(run.mode,'won',key+': '+JSON.stringify(run));assert.equal(run.visited,outcomes.twice.visited,key+' must preserve an extra lap');assert.equal(run.fields,outcomes.twice.fields);assert.equal(run.used.switchman||0,0);assert.equal(run.used.undo||0,0);assert.equal(run.used.warning||0,0);}for(const [key,base] of [['directWithAssist','direct'],['detourWithAssist','detour']]){assert.equal(outcomes[key].mode,'won');assert.equal(outcomes[key].visited,outcomes[base].visited);assert.deepEqual(outcomes[key].used,{});}
      assert.equal(outcomes.rescued.mode,'won');assert.ok(outcomes.rescued.gapIntroduced);assert.equal(outcomes.rescued.visited,outcomes.direct.visited);assert.equal(outcomes.rescued.used.switchman,1);assert.deepEqual(errors,[]);
    }finally{await browser.close();await new Promise(r=>server.close(r))}
});

test('campaign score UI is localized and old stars survive weaker replay; bonuses do not change star thresholds',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    try{
      for(const locale of ['pl-PL','en-GB']){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        await experiencedMechanics(page);await page.addInitScript(()=>localStorage.setItem('zwrotnica:country:v1','pl'));
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const results=await page.evaluate(()=>{
            difficulty='hard';
            awardCampaign(campaignProgress,'city',0,3,2000,2000);
            startCampaign('city',0);
            const firstReference=scoreReference.total,oldStars=campaignProgress.routes.city[0].stars;
            function solve(){for(let j=0;j<100&&corrections().length;j++){const [i,{need}]=corrections()[0],t=tiles[i],left=t<4&&(t-need+4)%4===1;rotate(i,left?-1:1)}}
            function finish(){depart();for(let j=0;j<5000&&mode==='run';j++)advance(.025);if(mode!=='won')throw Error('not won');}
            hint();solve();finish();
            const good={grade:rating(),base:basePoints().total,reference:scoreReference.total,hints,points:points().total};
            runWorkshop.owned.perfect=3;
            const improved={grade:rating(),base:basePoints().total,points:points().total};
            retry();solve();const i=l.services[0].path[0];
            for(let j=0;j<160;j++){rotate(i,1);rotate(i,-1)}
            remaining=.1;finish();
            const poor={grade:rating(),base:basePoints().total,reference:scoreReference.total,stored:campaignProgress.routes.city[0].stars,gain:runWorkshop.goldGain};
            return {firstReference,oldStars,good,improved,poor};
        });
        assert.equal(results.good.grade,3);assert.equal(results.good.hints,2);
        assert.equal(results.improved.grade,results.good.grade);
        assert.equal(results.improved.base,results.good.base);
        assert.ok(results.improved.points>results.good.points);
        assert.equal(results.poor.grade,1);assert.equal(results.poor.stored,results.oldStars);
        assert.equal(results.poor.reference,results.firstReference);assert.equal(results.poor.gain,0);
        const box=page.locator('.score-grade');
        assert.match(await box.innerText(),locale==='pl-PL'?/Idealny wynik tras wzorcowych/:/Ideal designed-route score/);
        assert.match(await box.innerText(),locale==='pl-PL'?/Wynik do oceny \(bez premii warsztatu\)/:/Grading score \(before workshop bonuses\)/);
        assert.match(await box.innerText(),new RegExp(results.poor.base+' / '+results.poor.reference));
        assert.match(await box.innerText(),/75%.*90%/);
        const offline=await page.evaluate(()=>{
            const before=JSON.stringify(campaignProgress),balance=workshopBalance(campaignProgress);
            const board=generateLevel(0,seededRandom(23));
            function play(training,waste){
                if(training)startTraining(0);else startClassic(0);
                reset(0,training,board);
                for(let j=0;j<100&&corrections().length;j++){const [i,{need}]=corrections()[0],t=tiles[i];rotate(i,t<4&&(t-need+4)%4===1?-1:1)}
                if(waste){const i=l.services[0].path[0];for(let j=0;j<160;j++){rotate(i,1);rotate(i,-1)}remaining=.1}
                depart();for(let j=0;j<5000&&mode==='run';j++)advance(.025);
                if(mode!=='won')throw Error('offline fixture failed');
                return {grade:rating(),reference:scoreReference.total,base:basePoints().total};
            }
            const classic=play(false,false),classicSaved=stamps[0],poorClassic=play(false,true);
            const beforeTraining=JSON.stringify(campaignProgress),oldStamps=JSON.stringify(stamps),oldRecords=JSON.stringify(records);
            const training=play(true,false),poorTraining=play(true,true);
            return {balance,after:workshopBalance(campaignProgress),classic,classicSaved,poorClassic,training,poorTraining,unchanged:JSON.stringify(campaignProgress)===beforeTraining&&JSON.stringify(stamps)===oldStamps&&JSON.stringify(records)===oldRecords,stored:stamps[0]};
        });
        assert.equal(offline.classic.grade,3);assert.equal(offline.classicSaved,3);assert.equal(offline.poorClassic.grade,1);assert.equal(offline.stored,3);
        assert.equal(offline.training.grade,3);assert.equal(offline.poorTraining.grade,1);assert.equal(offline.training.reference,offline.classic.reference);
        assert.equal(offline.balance,offline.after);assert.equal(offline.unchanged,true);
        await page.close();
      }
    }finally{await browser.close();await new Promise(r=>server.close(r))}
});
