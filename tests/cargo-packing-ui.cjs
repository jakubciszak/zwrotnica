'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const {chromium}=require('playwright');const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const root=path.join(__dirname,'..');
test('Cargo manifests grow across stages, are deterministic exact covers and reject invalid or duplicate containers',async()=>{
    const source=await fs.readFile(path.join(root,'levels.js'),'utf8');
    const result=vm.runInNewContext(source+`\n(()=>{let cases=0,areas=[],counts=[];for(let stage=2;stage<8;stage++){let area,count;for(let seed=0;seed<100;seed++){const b={grid:'seed:'+seed},p=cargoLayout(b,'port',stage);if(JSON.stringify(p)!==JSON.stringify(cargoLayout(b,'port',stage)))throw Error('not deterministic');let placed=[];for(const s of p.solution){const next=cargoTryPlace(p,placed,s.id,s.x,s.y,s.turn);if(!next)throw Error('invalid witness');placed=next;if(cargoTryPlace(p,placed,s.id,s.x,s.y,s.turn))throw Error('duplicate');if(cargoTryPlace(p,[],s.id,-1,0,s.turn))throw Error('negative');if(cargoTryPlace(p,[],s.id,p.w,0,s.turn))throw Error('out of bounds');}if(!cargoComplete(p,placed)||cargoComplete(p,placed.slice(0,-1)))throw Error('invalid completion');if(cargoComplete(p,placed.map((q,i)=>i===1?{...q,x:placed[0].x,y:placed[0].y}:q)))throw Error('overlap');area=p.w*p.h;count=p.pieces.length;cases++;}areas.push(area);counts.push(count)}return {cases,areas,counts}})()`);
    assert.equal(result.cases,600);assert.deepEqual([...result.areas],[8,12,15,18,24,24]);assert.ok(result.counts.at(-1)>result.counts[0]);
});
test('Actual PL/EN mobile freight terminal: move crane, grab, lower, rotate, invalid fit, undo, resume and dispatch in Normal and Tourist',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const locale of ['pl-PL','en-GB']){
        const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const tourist=locale==='en-GB',stage=tourist?7:2;
        await page.evaluate(({tourist,stage})=>{
            selectCampaignCountry('pl');campaignProgress=createCampaignProgress(null);campaignProgress.layoutSeed=12345;
            for(const c of campaignList){for(let i=0;i<8;i++)awardCampaign(campaignProgress,c.id,i,3,200);}
            touristProgress=loadTouristProgress();if(tourist){difficulty='tourist';for(let i=0;i<stage;i++)awardTourist(touristProgress,'port',i,1,100);}
            startCampaign('port',stage);
            if(operation.branchRequired&&l.optionalLoop){const d=l.optionalLoop;for(let j=0;j<4&&tiles[d.left]!==5;j++)rotate(d.left,1);for(let j=0;j<4&&tiles[d.right]!==d.exit;j++)rotate(d.right,1);}
            function fix(){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1);}
            fix();depart();
            for(let t=0;t<24000&&mode==='run'&&operation.phase!=='waiting';t++){fix();const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)manualDispatch();advance(.025);}
            if(operation.phase!=='waiting')throw Error('did not reach terminal '+mode+' '+issue);
        },{tourist,stage});
        const before=await page.evaluate(()=>({elapsed,pos:fleet[operation.train].pos,score:points().operation,normal:JSON.stringify(campaignProgress)}));
        await page.locator('#operationAction').tap();await page.locator('#cargoLoading').waitFor();
        assert.equal(await page.locator('#cargoDispatch').isDisabled(),true);
        assert.match(await page.locator('#modalName').innerText(),tourist?/Container terminal/:/Terminal kontenerowy/);
        const snapshot=await page.evaluate(()=>{const initialElapsed=elapsed,initialPos=fleet[operation.train].pos;for(let i=0;i<2400;i++)advance(.025);return {initialElapsed,initialPos,elapsed,pos:fleet[operation.train].pos,phase:operation.phase,score:points().operation,loading:operation.loading.layout}});
        assert.equal(snapshot.elapsed,snapshot.initialElapsed);assert.equal(snapshot.pos,snapshot.initialPos);assert.equal(snapshot.phase,'working');assert.equal(snapshot.score,0);
        const layout=snapshot.loading;assert.equal(layout.pieces.length,tourist?8:3);
        // Every yard crate uses the same pixels per cell; a small square must not be scaled up to fill its tile.
        const sizes=await page.locator('[data-cargo-art]').evaluateAll(canvases=>canvases.map(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=0,y1=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(a[(y*c.width+x)*4+3]){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return {id:Number(c.dataset.cargoArt),w:x1-x0+1,h:y1-y0+1};}));
        const unit=Math.min(20,Math.floor(42/Math.max(...layout.pieces.map(p=>Math.max(p.w,p.h)))));
        for(const a of sizes){const p=layout.pieces.find(x=>x.id===a.id);assert.ok(Math.abs(a.w-p.w*unit)<=2&&Math.abs(a.h-p.h*unit)<=2,JSON.stringify({a,p,unit}));}

        // Touch first piece, intentionally try an out-of-bounds anchor if it cannot fit.
        const first=layout.solution.find(p=>{const d=layout.pieces.find(c=>c.id===p.id);return d.w>1||d.h>1});
        await page.locator('[data-cargo-piece="'+first.id+'"]').tap();
        assert.equal(await page.evaluate(()=>operation.loading.held),null);
        await page.locator('#cargoGrab').tap();assert.equal(await page.evaluate(()=>operation.loading.held),first.id);
        await page.locator('#close').tap();await page.locator('#operationAction').tap();await page.locator('#cargoLoading').waitFor();
        assert.equal(await page.evaluate(()=>operation.loading.held),first.id);
        await page.locator('[data-cargo-slot="'+(layout.w*layout.h-1)+'"]').tap();
        await page.locator('#cargoGrab').tap();
        assert.equal(await page.locator('[data-cargo-placed]').count(),0);
        assert.match(await page.locator('#cargoStatus').innerText(),tourist?/does not fit/:/Nie mieści/);
        if(first.turn)await page.locator('#cargoRotate').tap();
        // An actual touchscreen drag moves the crane to the intended anchor, without dropping.
        const last=page.locator('[data-cargo-slot="'+(layout.w*layout.h-1)+'"]'),target=page.locator('[data-cargo-slot="'+(first.y*layout.w+first.x)+'"]');
        await target.scrollIntoViewIfNeeded();const a=await last.boundingBox(),b=await target.boundingBox(),cdp=await page.context().newCDPSession(page);
        const point=(r)=>({x:r.x+r.width/2,y:r.y+r.height/2});const from=point(a),to=point(b);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]});
        for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*i/8,y:from.y+(to.y-from.y)*i/8}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
        assert.deepEqual(await page.evaluate(()=>operation.loading.crane),{zone:'deck',x:first.x,y:first.y});
        assert.equal(await page.locator('[data-cargo-placed]').count(),0);
        assert.ok(await page.locator('#cargoHeld').isVisible());
        const heldSize=await page.locator('#cargoHeld').evaluate(c=>({w:parseFloat(c.style.width),h:parseFloat(c.style.height)}));const heldPiece=layout.pieces.find(p=>p.id===first.id);assert.deepEqual(heldSize,{w:(first.turn?heldPiece.h:heldPiece.w)*unit,h:(first.turn?heldPiece.w:heldPiece.h)*unit});
        if(process.env.CARGO_SCREEN_DIR)await page.screenshot({path:path.join(process.env.CARGO_SCREEN_DIR,'carrying-'+locale+'.png')});
        // Wait for the visible trolley/hook transition; CDP drag completion is not a painted frame.
        await page.locator('.cargo-hook').evaluate(el=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>Promise.allSettled(el.getAnimations().map(a=>a.finished)).then(resolve)))));
        // The separately injected touchscreen gesture must finish before the next physical tap.
        // Allow the browser's touch-to-click settling window after the 160 ms crane movement.
        await page.waitForTimeout(250);
        await page.locator('#cargoGrab').tap();
        await page.locator('[data-cargo-placed]').first().waitFor({state:'visible',timeout:3000});
        assert.equal(await page.locator('[data-cargo-placed]').count(),1);
        // Undo is real, then reload the same manifest from the operation button.
        await page.locator('#cargoUndo').tap();assert.equal(await page.locator('[data-cargo-placed]').count(),0);
        await page.locator('#cargoGrab').tap();if(first.turn)await page.locator('#cargoRotate').tap();await page.locator('[data-cargo-slot="'+(first.y*layout.w+first.x)+'"]').tap();await page.locator('#cargoGrab').tap();assert.equal(await page.locator('[data-cargo-placed]').count(),1);
        await page.locator('#close').tap();assert.equal(await page.evaluate(()=>operation.phase),'waiting');assert.equal(await page.evaluate(()=>points().operation),0);
        await page.locator('#operationAction').tap();await page.locator('#cargoLoading').waitFor();assert.equal(await page.locator('[data-cargo-placed]').count(),1);
        await page.locator('#cargoReset').tap();assert.equal(await page.locator('[data-cargo-placed]').count(),0);
        // Check true handset and landscape sizes; deck remains fully contained and cells usable.
        for(const size of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){
            await page.setViewportSize(size);
            const g=await page.locator('.cargo-deck').evaluate(node=>{const r=node.getBoundingClientRect(),d=document.querySelector('#modal').getBoundingClientRect(),c=node.querySelector('button').getBoundingClientRect();return {left:r.left,right:r.right,dl:d.left,dr:d.right,w:c.width,h:c.height}});
            assert.ok(g.left>=g.dl-1&&g.right<=g.dr+1&&g.w>=28&&g.h>=28,JSON.stringify(g));
        }
        if(process.env.CARGO_SCREEN_DIR)await page.screenshot({path:path.join(process.env.CARGO_SCREEN_DIR,'cargo-'+locale+'.png')});
        for(const p of layout.solution){await page.locator('[data-cargo-piece="'+p.id+'"]').tap();await page.locator('#cargoGrab').tap();if(p.turn)await page.locator('#cargoRotate').tap();await page.locator('[data-cargo-slot="'+(p.y*layout.w+p.x)+'"]').tap();await page.locator('#cargoGrab').tap();}
        assert.equal(await page.locator('#cargoDispatch').isDisabled(),false);assert.equal(await page.evaluate(()=>points().operation),0);
        assert.equal(await page.evaluate(()=>operation.phase),'ready');
        await page.locator('#cargoDispatch').tap();assert.equal(await page.evaluate(()=>operation.phase),'done');
        const result=await page.evaluate(()=>{function fix(){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1)}for(let t=0;t<24000&&mode==='run';t++){fix();const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)manualDispatch();advance(.025);}return {mode,issue,bonus:points().operation,loaded:fleet[operation.train].missionCargo,normal:JSON.stringify(campaignProgress)};});
        assert.equal(result.mode,'won',JSON.stringify(result));assert.equal(result.bonus,150);assert.ok(result.loaded);
        if(tourist)assert.equal(result.normal,before.normal);
        await page.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
