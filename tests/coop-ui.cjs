'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createServer}=require('../online-server/server.cjs');const {boardFor}=require('../online-server/replay.cjs');
const {readFile}=require('node:fs/promises');const {join}=require('node:path');const http=require('node:http');
const {chromium}=require('playwright');
const root=join(__dirname,'..');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','locomotive-art.js','land.js','art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
test('Two actual mobile browsers share a private co-op board and complete a team journey', {timeout:90000}, async()=>{
    const frontend=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(name)){res.writeHead(404);res.end();return;}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https://switchyard.srv1201847.hstgr.cloud; base-uri 'none'; form-action 'none'"});res.end(await readFile(join(root,name)));
    });await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+frontend.address().port;
    let date=new Date('2026-12-01T10:00:00Z'),created=null;
    const backend=createServer({allowedOrigins:[url],clock:()=>date});await new Promise(r=>backend.listen(0,'127.0.0.1',r));const api='http://127.0.0.1:'+backend.address().port;
    let browser;const network=[],errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        async function newPage(locale){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
            await page.route('https://switchyard.srv1201847.hstgr.cloud/**',async route=>{
                const path=new URL(route.request().url()).pathname;network.push([route.request().method(),path,route.request().headers().authorization||null]);
                const headers={...route.request().headers(),origin:url};delete headers.host;delete headers['content-length'];
                const response=await fetch(api+path+new URL(route.request().url()).search,{method:route.request().method(),headers,body:route.request().postDataBuffer()??undefined});
                const data=Buffer.from(await response.arrayBuffer());if(path.endsWith('/coop/create')&&response.ok)created=JSON.parse(data);
                await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:data});
            });await page.goto(url);await page.locator('#home:not([hidden])').waitFor();return page;
        }
        const a=await newPage('en'),b=await newPage('pl-PL');assert.equal(network.length,0);
        async function family(page,pl){
            await page.locator('#homeOnline').tap();
            await page.getByLabel(pl?'Dzień':'Day',{exact:true}).fill('10');await page.getByLabel(pl?'Miesiąc':'Month',{exact:true}).fill('4');await page.getByLabel(pl?'Rok':'Year',{exact:true}).fill(String(new Date().getFullYear()-10));
            await page.getByRole('button',{name:pl?'Dalej':'Continue',exact:true}).tap();await page.getByRole('button',{name:pl?'Graj online bez konta':'Play online without an account'}).tap();
            await page.getByRole('button',{name:pl?'Rozpocznij grę online':'Start online play'}).tap();
            await page.getByRole('button',{name:pl?'Kooperacja na żywo':'Live co-op',exact:true}).tap();
        }
        await Promise.all([family(a,false),family(b,true)]);
        await a.getByLabel('Co-op level').selectOption('0');await a.getByRole('button',{name:'New co-op room'}).tap();
        const code=await a.getByLabel('Co-op code').inputValue();assert.equal(code,created.code);
        await b.getByLabel('Kod zaproszenia do kooperacji').fill(code);await b.getByRole('button',{name:'Dołącz do kooperacji'}).tap();await b.locator('#coopBoard').waitFor();
        await a.locator('#coopReady').tap();await b.locator('#coopReady').tap();await a.getByText('Departure in:',{exact:false}).waitFor();await b.getByText('Odjazd za:',{exact:false}).waitFor();
        // Both directions use the same authoritative tile mapping. Check the
        // board is fully within the dialog, with large portrait touch targets.
        async function artLayout(p,orientation){
            const geometry=await p.locator('#coopBoard').evaluate(grid=>{
                const rect=grid.getBoundingClientRect(),dialog=document.querySelector('#switchyard-online-dialog').getBoundingClientRect();
                const tiles=[...grid.querySelectorAll('button[data-coop-tile]')],first=tiles[0].getBoundingClientRect(),canvas=tiles[0].querySelector('canvas'),pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
                return {orientation:grid.dataset.orientation,rect:{left:rect.left,right:rect.right,width:rect.width},dialog:{left:dialog.left,right:dialog.right},tile:first.width,art:pixels.some(v=>v>0),rows:new Set(tiles.map(t=>t.style.gridRow)).size,cols:new Set(tiles.map(t=>t.style.gridColumn)).size};
            });
            assert.equal(geometry.orientation,orientation,JSON.stringify(geometry));assert.ok(geometry.rect.left>=geometry.dialog.left&&geometry.rect.right<=geometry.dialog.right,JSON.stringify(geometry));assert.ok(geometry.tile>=28,JSON.stringify(geometry));assert.ok(geometry.art);
        }
        await artLayout(a,'portrait');await artLayout(b,'portrait');
        await a.setViewportSize({width:873,height:393});await a.waitForFunction(()=>document.querySelector('#coopBoard').dataset.orientation==='landscape');await artLayout(a,'landscape');
        await a.setViewportSize({width:393,height:873});await a.waitForFunction(()=>document.querySelector('#coopBoard').dataset.orientation==='portrait');
        if(process.env.COOP_SCREEN_DIR){await a.screenshot({path:join(process.env.COOP_SCREEN_DIR,'coop-en-planning.png')});await b.screenshot({path:join(process.env.COOP_SCREEN_DIR,'coop-pl-planning.png')});}

        const board=boardFor({seed:created.seed,level:0,difficulty:'easy'}),service=board.services[0],owner=i=>i%board.w<Math.ceil(board.w/2)?a:b;
        const left=service.path.find(i=>owner(i)===a),right=service.path.find(i=>owner(i)===b);
        const tile=(p,i)=>p.locator('[data-coop-tile="'+i+'"]');
        assert.equal(await tile(b,left).isDisabled(),true);assert.equal(await tile(a,right).isDisabled(),true);
        // Long hold reuses the actual game gesture and must send exactly one
        // counterclockwise rotation. A subsequent ordinary tap remains clockwise.
        const holdIndex=created.state.tiles.findIndex((v,i)=>v>=0&&v<4&&owner(i)===a);
        assert.ok(holdIndex>=0);
        const heldTile=tile(a,holdIndex);await heldTile.scrollIntoViewIfNeeded();
        const holdBefore=Number(await heldTile.getAttribute('data-value')),box=await heldTile.boundingBox();
        const cdp=await a.context().newCDPSession(a),actionCount=network.filter(x=>x[0]==='POST'&&x[1].endsWith('/coop/action')).length;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
        await a.waitForTimeout(600);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await a.waitForFunction(({i,v})=>Number(document.querySelector('[data-coop-tile="'+i+'"]').dataset.value)===v,{i:holdIndex,v:(holdBefore+3)%4});
        await a.waitForTimeout(100);
        assert.equal(network.filter(x=>x[0]==='POST'&&x[1].endsWith('/coop/action')).length,actionCount+1);
        await b.waitForFunction(({i,v})=>Number(document.querySelector('[data-coop-tile="'+i+'"]').dataset.value)===v,{i:holdIndex,v:(holdBefore+3)%4});
        await heldTile.tap();
        await a.waitForFunction(({i,v})=>Number(document.querySelector('[data-coop-tile="'+i+'"]').dataset.value)===v,{i:holdIndex,v:holdBefore});
        await b.waitForFunction(({i,v})=>Number(document.querySelector('[data-coop-tile="'+i+'"]').dataset.value)===v,{i:holdIndex,v:holdBefore});

        const lv=await tile(a,left).getAttribute('data-value'),rv=await tile(b,right).getAttribute('data-value');
        await Promise.all([tile(a,left).tap(),tile(b,right).tap()]);
        await a.waitForFunction(({i,v})=>document.querySelector('[data-coop-tile="'+i+'"]').dataset.value!==v,{i:right,v:rv});
        await b.waitForFunction(({i,v})=>document.querySelector('[data-coop-tile="'+i+'"]').dataset.value!==v,{i:left,v:lv});
        assert.equal(await tile(a,left).getAttribute('data-value'),await tile(b,left).getAttribute('data-value'));
        assert.equal(await tile(a,right).getAttribute('data-value'),await tile(b,right).getAttribute('data-value'));
        // Manual pause and two-seat resume are visible, and do not change the board.
        await a.locator('#coopPause').tap();await b.getByText('Oboje potwierdźcie gotowość.',{exact:false}).waitFor();assert.equal(await tile(b,right).isDisabled(),true);
        await Promise.all([a.locator('#coopReady').tap(),b.locator('#coopReady').tap()]);await a.getByText('Departure in:',{exact:false}).waitFor();await b.getByText('Odjazd za:',{exact:false}).waitFor();
        // Both actual devices solve their own portions using touch controls.
        for(let k=0;k<service.path.length;k++){
            const i=service.path[k],p=owner(i),need=Number(service.turns[k]);let guard=0;
            while(Number(await tile(p,i).getAttribute('data-value'))!==need){
                assert.ok(guard++<4);const previous=await tile(p,i).getAttribute('data-value');await tile(p,i).tap();
                await p.waitForFunction(({i,previous})=>document.querySelector('[data-coop-tile="'+i+'"]').dataset.value!==previous,{i,previous});
            }
        }
        await a.locator('#coopDepart').tap();
        await b.getByText('Odjazd 1/2',{exact:true}).waitFor();assert.ok((await a.locator('#coopState').innerText()).includes('Departure in:'));
        await b.locator('#coopDepart').tap();
        await a.getByText('Trains underway!',{exact:true}).waitFor();await b.getByText('Pociągi w trasie!',{exact:true}).waitFor();
        // Server-controlled time, both clients see actual trains moving as the room advances.
        let renderedTrain=false,priorPose=null,movedTrain=false;
        for(let i=0;i<27;i++){
            date=new Date(date.getTime()+3000);await a.waitForTimeout(1000);
            const train=a.locator('[data-train-id="0"]:not([hidden])');
            if(await train.count()){const pose=await train.getAttribute('data-pose');if(priorPose&&pose!==priorPose)movedTrain=true;priorPose=pose;if(!renderedTrain&&process.env.COOP_SCREEN_DIR)await a.screenshot({path:join(process.env.COOP_SCREEN_DIR,'coop-en-running.png')});renderedTrain=true;}

            if((await a.locator('#coopState').innerText()).includes('Team victory'))break;
        }
        assert.ok(renderedTrain&&movedTrain,'authoritative locomotive visibly moved');await a.getByText('Team victory!',{exact:false}).waitFor();await b.getByText('Wspólne zwycięstwo!',{exact:false}).waitFor();
        const scoreA=await a.locator('#coopResult').innerText(),scoreB=await b.locator('#coopResult').innerText();assert.equal(scoreA.match(/\d+/)[0],scoreB.match(/\d+/)[0]);
        assert.equal(await a.evaluate(code=>Object.values(localStorage).some(v=>v.includes(code)),code),false);
        assert.equal(await b.evaluate(code=>Object.values(localStorage).some(v=>v.includes(code)),code),false);
        assert.ok(network.every(x=>x[1].startsWith('/api/v1/family/')));assert.equal(errors.length,0,errors.join('\n'));
        await a.getByRole('button',{name:'End room for both players'}).tap();await b.getByRole('button',{name:'Nowy pokój kooperacji'}).waitFor();
    }finally{if(browser)await browser.close();await new Promise(r=>frontend.close(r));await new Promise(r=>backend.close(r));}
});
