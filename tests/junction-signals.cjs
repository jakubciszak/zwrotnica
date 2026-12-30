'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const {chromium}=require('playwright');
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const root=path.join(__dirname,'..');
async function source(){return (await Promise.all(['levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFile(path.join(root,x),'utf8')))).join('\n')}
test('Late campaign junction maps have stable separate starts, real merges, signals and original progress',async()=>{
    const cases=vm.runInNewContext(await source()+`\n(()=>{
        const cases=[];for(const country of countryList){selectCampaignCountry(country.id);
            for(let seed=1;seed<=24;seed++){const save=createCampaignProgress(null,3,3);save.layoutSeed=seed*7199;
                const round=createCampaignProgress(JSON.parse(JSON.stringify(save)));
                for(const [index,c] of campaignList.entries())for(let stage=0;stage<8;stage++){
                    const board=campaignBoard(c.id,stage,save).board,again=campaignBoard(c.id,stage,round).board;
                    if(JSON.stringify(board)!==JSON.stringify(again))throw Error('replay changed');
                    if(!board.signals)continue;
                    if(index<Math.floor(campaignList.length/2)||stage<4||c.tiers[stage]<10)throw Error('too early');
                    const task=campaignOperation(board,c.id,stage),reference=campaignScoreReference(board,timetable(c.tiers[stage],'normal').limit,{operation:task});
                    if(campaignOperationKind(c.id,stage)&&!task)throw Error('missing task');
                    const named=junctionRouteInfo(campaignRouteInfo(country.id,c.id,stage),board,country.id,c.id);
                    cases.push({board,task,reference,named});
                }
            }
            const prior=createCampaignProgress(null,3,2);prior.layoutSeed=729;
            for(const c of campaignList.slice(0,-1))for(let j=0;j<c.tiers.length;j++)awardCampaign(prior,c.id,j,3,300);
            const c=campaignList.at(-1);for(let j=0;j<5;j++)awardCampaign(prior,c.id,j,2,200);
            const next=createCampaignProgress(prior,3,3);
            if(JSON.stringify(next.routes)!==JSON.stringify(prior.routes)||next.legacyJunctionCounts[c.id]!==6)throw Error('lost progress');
            for(let j=0;j<6;j++)if(JSON.stringify(campaignBoard(c.id,j,next).board)!==JSON.stringify(campaignBoard(c.id,j,prior).board))throw Error('old geometry changed');
        }return cases;
    })()`);
    const types=new Set(),counts=new Set();
    for(const {board:b,reference,task,named} of cases){
        types.add(b.junctionVariant);counts.add(b.services.length);
        assert.equal(new Set(b.services.map(r=>r.start)).size,b.services.length);
        assert.equal(new Set(b.signals.map(s=>s.tile)).size,b.services.length);
        assert.equal(new Set(named.origins.map(s=>s.name)).size,b.services.length);
        assert.equal(new Set(named.destinations.map(s=>s.name)).size,new Set(b.services.map(s=>s.end)).size);
        assert.equal(new Set(b.services.map(r=>r.end)).size,b.junctionVariant==='common'?1:b.junctionVariant==='mixed'?2:b.services.length);
        assert.ok(reference.total>0);if(task)assert.ok(b.services[task.train].path.includes(task.tile));
        for(const [id,r] of b.services.entries()){
            const sig=b.signals[id],k=r.path.indexOf(sig.tile);
            assert.ok(k>=2);assert.equal(r.path[k+1],sig.junction);assert.equal(r.path[0],r.start*b.w);assert.equal(r.path.at(-1),r.end*b.w+b.w-1);
            assert.ok(b.services.filter(other=>other.path.includes(sig.tile)).length===1);
            assert.ok(b.services.filter(other=>other.path.includes(sig.junction)).length>1);
            for(let j=0;j<r.path.length;j++){
                const i=r.path[j],t=Number(r.turns[j]),offset=[-b.w,1,b.w,-1],from=j?offset.indexOf(r.path[j-1]-i):3,out=j<r.path.length-1?offset.indexOf(r.path[j+1]-i):1,a=t%4,c=(a+(t>=4?2:1))%4;
                assert.ok(from===a&&out===c||from===c&&out===a);
                assert.ok(b.sw[i]?b.sw[i].includes(t):(Number(b.grid[i])<4)===(t<4));
            }
        }
    }
    assert.ok(cases.length>=500,cases.length);assert.deepEqual([...types].sort(),['common','mixed','separate']);assert.deepEqual([...counts].sort(),[2,3]);
});
test('Phone junction exercise: simultaneous departures, red holds and safe manual sequencing, real collision, retry and Tourist',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html|webp)$/.test(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':f.endsWith('.webp')?'image/webp':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const locale of ['pl-PL','en-GB']){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await experiencedMechanics(page);
        await page.goto(url+'/?country=pl');await page.locator('#home:not([hidden])').waitFor();
        const fixture=await page.evaluate(()=>{
            // Practice board taken from the very same generator, without other regional tasks.
            startClassic(15);reset(15,false,generateJunctionLevel(15,seededRandom(511),'mixed'));
            const alignFor=f=>{for(let k=f.cursor;k<f.route.path.length;k++){
                const i=f.route.path[k],need=Number(f.route.turns[k]);if(occupied.has(i))continue;
                for(let j=0;j<4&&tiles[i]!==need;j++)rotate(i);
            }};
            window.testAlign=alignFor;for(const f of [...fleet].reverse())alignFor(f);
            return {board:l,starts:fleet.map(f=>locate(f,-1).y)};
        });
        assert.equal(new Set(fixture.starts).size,3);
        assert.equal(await page.locator('#signalControls .rail-signal').count(),3);
        await page.locator('#go').tap();
        // Drive this scenario via deterministic physics ticks. The real touch
        // controls still dispatch normally; avoid a RAF consuming a green
        // signal between two Playwright observations.
        await page.evaluate(()=>{last=performance.now()+1e8;});
        let held=await page.evaluate(()=>{for(let j=0;j<1500&&mode==='run'&&!fleet.every(f=>f.signalWaiting);j++)advance(.025);return {mode,wait:fleet.map(f=>f.signalWaiting),launched:fleet.map(f=>f.launched),released:fleet.map(f=>f.release)};});
        assert.deepEqual(held,{mode:'run',wait:[true,true,true],launched:[true,true,true],released:[0,0,0]});
        assert.match(await page.locator('[data-signal-train="0"]').innerText(),/STOP/);
        for(const view of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){
            await page.setViewportSize(view);
            await page.waitForFunction(()=>[...document.querySelectorAll('#signalControls button')].every(b=>{const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1;}));
        }
        if(process.env.JUNCTION_SCREEN)await page.screenshot({path:process.env.JUNCTION_SCREEN+'-'+locale+'.png'});
        // Real UI for the signal; each consist must clear before releasing next.
        for(const id of locale==='pl-PL'?[0,1,2]:[1,2,0]){
            await page.evaluate(id=>window.testAlign(fleet[id]),id);
            await page.locator('[data-signal-train="'+id+'"]').tap();
            assert.equal(await page.evaluate(id=>fleet[id].signalGreen,id),true);
            assert.equal(await page.evaluate(id=>plan().get(l.signals[id].junction)?.owner,id),id);
            const result=await page.evaluate(id=>{for(let j=0;j<3000&&mode==='run'&&!fleet[id].arrived;j++)advance(.025);return {mode,arrived:fleet[id].arrived};},id);
            assert.equal(result.arrived,true,JSON.stringify(result));assert.notEqual(result.mode,'lost');
        }
        assert.equal(await page.evaluate(()=>mode),'won');
        await page.evaluate(()=>retry());assert.deepEqual(await page.evaluate(()=>l),fixture.board);
        assert.equal(await page.locator('[data-signal-train="0"]').getAttribute('data-state'),'red');
        // Wrongly releasing two trains into the same shared section is not
        // protected by an invisible automatic interlock.
        const danger=await page.evaluate(()=>{
            const b=generateJunctionLevel(15,seededRandom(511),'common');reset(15,false,b);
            for(const f of [...fleet].reverse())window.testAlign(f);
            depart();for(let j=0;j<1500&&mode==='run'&&!fleet.every(f=>f.signalWaiting);j++)advance(.025);
            // Put a real train on their shared trunk and send another into it.
            const A=fleet.find(f=>f.route.start===f.route.end),B=fleet.find(f=>f!==A);
            const conflict=b.signals[B.id].junction;
            window.testAlign(A);toggleRailSignal(A.id);
            for(let j=0;j<1500&&mode==='run'&&!occupied.has(conflict);j++)advance(.025);
            // A has entered the junction; freezing it models a waiting train.
            if(occupied.get(conflict)?.train!==A.id)throw Error("Fixture missing occupied junction");
            A.touristStopped=true;window.testAlign(B);toggleRailSignal(B.id);
            for(let j=0;j<1200&&mode==='run';j++)advance(.025);
            return {mode,issue};
        });
        assert.equal(danger.mode,'lost');assert.equal(danger.issue,'collision',JSON.stringify(danger));
        const tourist=await page.evaluate(()=>{difficulty='tourist';reset(15,false,generateJunctionLevel(15,seededRandom(511),'mixed'));depart();advance(.025);return {ready:portDispatchStatus(fleet[1]).ready,launched:fleet.map(f=>f.launched),clock:remaining};});
        assert.deepEqual(tourist,{ready:true,launched:[true,false,false],clock:0});
        // Enter through the actual later campaign picker. Geometry migration
        // does not change any completed route or the existing frontier.
        await page.evaluate(()=>{
            difficulty='normal';selectCampaignCountry('pl');campaignProgress=createCampaignProgress(null,3,2);campaignProgress.layoutSeed=729;
            const id='malopolska';
            for(const c of campaignList){if(c.id===id)break;for(let j=0;j<c.tiers.length;j++)awardCampaign(campaignProgress,c.id,j,3,150);}
            startCampaign(id,0);
            for(let j=0;j<7;j++)awardCampaign(campaignProgress,id,j,3,150);
            saveCampaignProgress(campaignProgress);showHome();
        });
        await page.locator('#homeCampaigns').tap();
        await page.locator('[data-region="malopolska"]').tap();
        await page.locator('[data-stage="7"]').tap();
        if(await page.locator('#postcard-play').count())await page.locator('#postcard-play').tap();
        if(await page.locator('#route-play').count())await page.locator('#route-play').tap();
        assert.equal(await page.evaluate(()=>l.signals?.length),3);
        assert.equal(await page.evaluate(()=>operation?.kind),'station');
        assert.equal(await page.locator('#namedRoute').isVisible(),true);
        const actual=await page.evaluate(()=>({b:l,n:currentRouteInfo(),count:campaignProgress.legacyJunctionCounts.malopolska}));
        assert.equal(actual.count,1);assert.equal(actual.n.origins.length,3);
        if(process.env.JUNCTION_SCREEN)await page.screenshot({path:process.env.JUNCTION_SCREEN+'-campaign-'+locale+'.png'});
        await page.locator('#namedRoute').tap();
        assert.equal(await page.locator('.route-origin').count(),3);
        await page.locator('#route-back').tap();
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.deepEqual(await page.evaluate(()=>l),actual.b);
        await page.locator('#homePlay').tap();
        // Complete the combined junction + passenger mission. Doors must
        // still respect their own green windows while other trains wait.
        const combined=await page.evaluate(()=>{
            let active=0;
            const align=f=>{for(let k=f.cursor;k<f.route.path.length;k++){
                const i=f.route.path[k],need=Number(f.route.turns[k]);if(occupied.has(i))continue;
                for(let j=0;j<4&&tiles[i]!==need;j++)rotate(i);
            }};
            for(const f of [...fleet].reverse())align(f);depart();toggleRailSignal(0);
            for(let j=0;j<10000&&mode==='run';j++){
                if(operation.phase==='waiting'&&elapsed>=operation.openFrom)operationAction();
                if(operation.phase==='ready')operationAction();
                if(fleet[active].arrived&&active<fleet.length-1){active++;align(fleet[active]);toggleRailSignal(active);}
                advance(.025);
            }
            return {mode,phase:operation.phase,penalty:operation.penalty,arrived:fleet.every(f=>f.arrived)};
        });
        assert.deepEqual(combined,{mode:'won',phase:'done',penalty:false,arrived:true});
        await page.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r))}
});
test('Junction save format is distinct and earlier server formats fail closed',async()=>{
    const api=require('../online-server/cloud-campaign.cjs');
    const base=vm.runInNewContext(await source()+'\ncreateCampaignProgress({version:1,layoutSeed:729},3,2)');
    const upgraded=api.modernBackup('pl',JSON.parse(JSON.stringify(base)),5);
    assert.ok(upgraded);assert.equal(api.backupFormat(upgraded),5);
    assert.equal(api.canonical('pl',upgraded,4),null);
    assert.equal(api.modernBackup('pl',upgraded,4),null);
    assert.deepEqual(api.canonical('pl',upgraded,5),upgraded);
    assert.equal(api.canonical('pl',{...upgraded,legacyJunctionCounts:{city:99}},5),null);
});
