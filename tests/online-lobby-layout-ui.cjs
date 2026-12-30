'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {createServer}=require('../online-server/server.cjs');
const {boardFor}=require('../online-server/replay.cjs');
const web='https://zwrotnica.itdomino.pl',native='https://appassets.androidplatform.net',host='https://switchyard.srv1201847.hstgr.cloud';
const types={html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'};

test('Railway lobby and dispatch desk fit mobile, landscape and desktop with real private co-op across web and Android origin',{timeout:90000},async()=>{
    let date=new Date('2026-12-01T10:00:00Z'),created;
    const backend=createServer({allowedOrigins:[web,native],clock:()=>date});await new Promise(r=>backend.listen(0,'127.0.0.1',r));
    const api='http://127.0.0.1:'+backend.address().port;
    let browser;const calls=[],errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        async function open(origin,locale){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
            await context.route('**/*',async route=>{
                const req=route.request(),u=new URL(req.url());
                if(u.origin===host){
                    calls.push({path:u.pathname,method:req.method(),headers:req.headers()});
                    const headers={...req.headers(),origin};delete headers.host;delete headers['content-length'];
                    const res=await fetch(api+u.pathname+u.search,{method:req.method(),headers,body:req.postDataBuffer()??undefined});
                    const data=Buffer.from(await res.arrayBuffer());
                    if(u.pathname.endsWith('/coop/create')&&res.ok)created=JSON.parse(data);
                    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:data});
                }
                assert.equal(u.origin,origin);const file=u.pathname.split('/').pop()||'index.html';
                assert.match(file,/^[a-z0-9._-]+\.(js|html|css|webp)$/);
                let content=await fs.readFile(file.startsWith('play-games-')?path.join(__dirname,'../android/play-games-pilot/src/main/assets',file):path.join(__dirname,'..',file));
                if(origin===native&&file==='index.html')content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
                return route.fulfill({contentType:types[file.split('.').pop()],body:content});
            });
            const p=await context.newPage();p.on('pageerror',e=>errors.push(String(e)));
            await p.goto(origin+(origin===native?'/assets/index.html':'/'));await p.locator('#home:not([hidden])').waitFor();
            await p.locator('#homeOnline').tap();
            if(origin===web){
                await p.getByRole('button',{name:'Tryb rodzinny online',exact:true}).tap();
                await p.getByRole('button',{name:'Rozpocznij grę online',exact:true}).tap();
            }
            await p.locator('.sw-family-lobby .sw-mode-card').first().waitFor();
            return p;
        }
        const pl=await open(web,'pl-PL'),en=await open(native,'en-GB');
        assert.ok(calls.every(x=>x.path.startsWith('/api/v1/family/')));assert.ok(calls.every(x=>x.headers.authorization===undefined));
        async function lobbyLayout(p,width,height){
            await p.setViewportSize({width,height});
            const data=await p.locator('.sw-family-lobby').evaluate(dialog=>{
                const bounds=dialog.getBoundingClientRect(),left=bounds.left+dialog.clientLeft,right=left+dialog.clientWidth;
                const cards=[...dialog.querySelectorAll('.sw-mode-card')];
                const art=cards.map(card=>card.querySelector('canvas').toDataURL());
                // The online controls share the original game key's bevel,
                // solid colors and typeface, not flat rounded gradients.
                const buttons=[...dialog.querySelectorAll('.sw-online-button:not(.sw-google-button)')].filter(el=>el.getBoundingClientRect().width>0);
                const styleIssues=buttons.filter(el=>{const s=getComputedStyle(el),heel=getComputedStyle(el,'::before');return s.backgroundImage!=='none'||!s.fontFamily.includes('Trebuchet MS')||!s.boxShadow.includes('inset')||parseFloat(s.borderRadius)>3||parseFloat(s.minHeight)<44||heel.content==='none'||heel.backgroundColor==='rgba(0, 0, 0, 0)'}).map(el=>el.textContent);
                const primary=getComputedStyle(dialog.querySelector('.sw-mode-daily .sw-online-primary')).backgroundColor;
                const coop=getComputedStyle(dialog.querySelector('.sw-mode-coop .sw-online-primary')).backgroundColor;
                const fields=[...dialog.querySelectorAll('input,select')].filter(el=>el.getBoundingClientRect().width>0).map(el=>{const s=getComputedStyle(el);return s.boxShadow.includes('inset')&&parseFloat(s.borderRadius)<=2&&s.fontFamily.includes('Trebuchet MS')&&parseFloat(s.minHeight)>=44;});
                const out=[...dialog.querySelectorAll('.sw-mode-card button,.sw-mode-card select,.sw-mode-card input,.sw-mode-heading h3,.sw-lobby-intro,.sw-room-form')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.left<left-1||r.right>right+1)}).map(el=>el.textContent.slice(0,40));
                const rectangles=cards.map(c=>{const r=c.getBoundingClientRect();return {className:c.className,x:r.x,y:r.y,right:r.right,width:r.width}});
                return {width:bounds.width,art:[...new Set(art)].length,cards:rectangles,inside:out,scroll:dialog.scrollWidth<=dialog.clientWidth+1,styleIssues,primary,coop,fields};
            });
            assert.equal(data.cards.length,3);assert.equal(data.art,3);assert.deepEqual(data.inside,[]);assert.ok(data.scroll,JSON.stringify(data));assert.deepEqual(data.styleIssues,[]);assert.ok(data.fields.every(Boolean));assert.equal(data.primary,'rgb(255, 186, 41)');assert.equal(data.coop,'rgb(111, 225, 174)');
            if(width>=1000){assert.ok(data.width>=900&&data.cards[1].y>data.cards[0].y&&data.cards[2].x>data.cards[0].right,JSON.stringify(data));}
            else assert.ok(data.cards.every((c,i)=>!i||c.y>data.cards[i-1].y),JSON.stringify(data));
            if(process.env.LOBBY_SHOTS){const locale=await p.evaluate(()=>document.documentElement.lang);const kind=new URL(p.url()).origin===native?'android':'web';await p.screenshot({path:path.join(process.env.LOBBY_SHOTS,'online-lobby-'+kind+'-'+locale+'-'+width+'.png')});if(kind==='android'&&locale==='pl'&&width===393){const dialog=p.locator('.sw-family-lobby');await dialog.evaluate(d=>d.scrollTop=d.scrollHeight);await p.screenshot({path:path.join(process.env.LOBBY_SHOTS,'online-lobby-android-pl-393-bottom.png')});await dialog.evaluate(d=>d.scrollTop=0);}}
        }
        const androidPL=await open(native,'pl-PL');
        for(const [w,h] of [[393,873],[873,393],[1366,800]])await lobbyLayout(androidPL,w,h);
        await androidPL.context().close();
        for(const p of [pl,en]){
            for(const [w,h] of [[320,720],[393,873],[873,393],[1366,800]])await lobbyLayout(p,w,h);
            await p.setViewportSize({width:393,height:873});
            await p.getByRole('button',{name:p===pl?'Kooperacja na żywo':'Live co-op',exact:true}).tap();
            await p.locator('.sw-coop-setup .sw-create-form').waitFor();
            assert.ok(await p.locator('.sw-coop-setup .sw-join-form').isVisible());
            if(process.env.LOBBY_SHOTS)await p.screenshot({path:path.join(process.env.LOBBY_SHOTS,'coop-setup-'+(p===pl?'pl':'en')+'.png')});
        }
        await en.getByLabel('Co-op level').selectOption('0');
        await en.getByRole('button',{name:'New co-op room',exact:true}).tap();
        const code=await en.getByLabel('Co-op code').inputValue();assert.equal(code,created.code);
        assert.ok(await en.locator('.coop-invite').isVisible());
        if(process.env.LOBBY_SHOTS)await en.screenshot({path:path.join(process.env.LOBBY_SHOTS,'coop-invite-en.png')});
        await pl.getByLabel('Kod zaproszenia do kooperacji').fill(code);
        await pl.getByRole('button',{name:'Dołącz do kooperacji',exact:true}).tap();
        await pl.locator('#coopBoard').waitFor();
        await Promise.all([pl.locator('#coopReady').tap(),en.locator('#coopReady').tap()]);
        await pl.getByText('Odjazd za:',{exact:false}).waitFor();await en.getByText('Departure in:',{exact:false}).waitFor();
        async function roomLayout(p,w,h){
            await p.setViewportSize({width:w,height:h});
            await p.waitForFunction(orientation=>document.querySelector('#coopBoard')?.dataset.orientation===orientation,h>w?'portrait':'landscape');
            const metric=await p.locator('#coopBoard').evaluate(grid=>{
                const bounds=grid.getBoundingClientRect(),dialog=grid.closest('dialog').getBoundingClientRect(),heading=document.querySelector('.sw-online-heading').getBoundingClientRect();
                const tile=grid.querySelector('button.coop-cell.owned:enabled'),r=tile.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                const controls=document.querySelector('.coop-controls').getBoundingClientRect();
                return {board:{x:bounds.x,y:bounds.y,w:bounds.width,h:bounds.height},tile:r.width,square:Math.abs(r.width-r.height)<.3,hit:tile.contains(at),fits:bounds.left>=dialog.left&&bounds.right<=dialog.right&&bounds.top>=heading.bottom-1&&bounds.bottom<=dialog.bottom+1,controls:controls.top>=heading.bottom-1&&controls.bottom<=dialog.bottom+1,
                    separated:innerWidth>innerHeight?bounds.right<controls.left:bounds.top>=controls.bottom-1};
            });
            assert.ok(metric.fits&&metric.controls&&metric.separated&&metric.hit&&metric.square&&metric.tile>=28,JSON.stringify({w,h,metric}));
            if(process.env.LOBBY_SHOTS)await p.screenshot({path:path.join(process.env.LOBBY_SHOTS,'coop-room-'+(p===pl?'pl':'en')+'-'+w+'.png')});
        }
        for(const p of [pl,en]){
            assert.equal(await p.locator('.coop-invite').isHidden(),true);
            assert.equal(await p.locator('.coop-player.is-you').count(),1);
            for(const [w,h] of [[320,720],[393,873],[873,393],[1366,800]])await roomLayout(p,w,h);
            await p.setViewportSize({width:393,height:873});
        }
        // A genuine team completion with the authoritative server, not a
        // mocked result: each player rotates only their own actual zone.
        const board=boardFor({seed:created.seed,level:0,difficulty:'easy'}),service=board.services[0],owner=i=>i%board.w<Math.ceil(board.w/2)?en:pl;
        for(let k=0;k<service.path.length;k++){
            const i=service.path[k],p=owner(i),need=Number(service.turns[k]),tile=p.locator('[data-coop-tile="'+i+'"]');let tries=0;
            while(Number(await tile.getAttribute('data-value'))!==need){
                assert.ok(tries++<4);const previous=await tile.getAttribute('data-value');await tile.tap();
                await p.waitForFunction(({i,previous})=>document.querySelector('[data-coop-tile="'+i+'"]').dataset.value!==previous,{i,previous});
            }
        }
        await en.locator('#coopDepart').tap();await pl.getByText('Odjazd 1/2',{exact:true}).waitFor();await pl.locator('#coopDepart').tap();
        await en.getByText('Trains underway!',{exact:true}).waitFor();
        for(let i=0;i<27;i++){
            date=new Date(date.getTime()+3000);await en.waitForTimeout(1000);
            if(await en.locator('#coopGame[data-phase=won]').count())break;
        }
        await en.locator('#coopGame[data-phase=won]').waitFor();await pl.locator('#coopGame[data-phase=won]').waitFor();
        assert.match(await en.locator('#coopState').innerText(),/Team victory/);assert.match(await pl.locator('#coopState').innerText(),/Wspólne zwycięstwo/);
        const a=await en.locator('#coopResult').innerText(),b=await pl.locator('#coopResult').innerText();assert.equal(a.match(/\d+/)[0],b.match(/\d+/)[0]);
        if(process.env.LOBBY_SHOTS){await en.screenshot({path:path.join(process.env.LOBBY_SHOTS,'coop-victory-en.png')});await pl.screenshot({path:path.join(process.env.LOBBY_SHOTS,'coop-victory-pl.png')});}
        assert.ok(calls.every(x=>x.path.startsWith('/api/v1/family/')));assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>backend.close(r))}
});
