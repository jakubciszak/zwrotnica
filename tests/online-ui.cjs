'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createServer,dailyConfig}=require('../online-server/server.cjs');
const {readFile}=require('node:fs/promises');const {join}=require('node:path');const http=require('node:http');
const {chromium}=require('playwright');
const root=process.env.ONLINE_WEB_ROOT||join(__dirname,'..');
const ownRoot=join(__dirname,'..');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','locomotive-art.js','land.js','art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('Actual mobile game: explicit opt-in, real replay submission and two-player duel', {timeout:90000}, async()=>{
    const frontend=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(name)){res.writeHead(404);res.end();return;}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https://switchyard.srv1201847.hstgr.cloud; base-uri 'none'; form-action 'none'"});
        res.end(await readFile(join(name.startsWith('online.')?ownRoot:root,name)));
    });await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+frontend.address().port;
    let date=new Date('2026-12-01T10:00:00Z');while(dailyConfig(date.toISOString().slice(0,10)).level!==0)date=new Date(date.getTime()+86400000);
    const backend=createServer({allowedOrigins:[url],clock:()=>date});await new Promise(r=>backend.listen(0,'127.0.0.1',r));const api='http://127.0.0.1:'+backend.address().port;
    let browser;
    const errors=[],network=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        async function newPage(locale){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
            await page.route('https://switchyard.srv1201847.hstgr.cloud/**',async route=>{
                const path=new URL(route.request().url()).pathname;network.push([route.request().method(),path,route.request().headers().authorization||null]);
                const headers={...route.request().headers(),origin:url};delete headers.host;delete headers['content-length'];
                const response=await fetch(api+path+new URL(route.request().url()).search,{method:route.request().method(),headers,body:route.request().postDataBuffer()??undefined});
                await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
            });
            await page.goto(url);await page.locator('#home:not([hidden])').waitFor();return {context,page};
        }
        const a=await newPage('en'),b=await newPage('pl-PL');assert.equal(network.length,0);
        async function panel(page){if(await page.locator('#home').isVisible())await page.locator('#homeOnline').click();else{await page.locator('#levels').click();await page.locator('#online').click();}await page.locator('#switchyard-online-dialog[open]').waitFor();}
        async function declareAdult(page,pl=false){await page.getByLabel(pl?'Dzień':'Day',{exact:true}).fill('10');await page.getByLabel(pl?'Miesiąc':'Month',{exact:true}).fill('4');await page.getByLabel(pl?'Rok':'Year',{exact:true}).fill('1980');await page.getByRole('button',{name:pl?'Dalej':'Continue',exact:true}).click();}
        await panel(a.page);assert.equal(network.length,0);await declareAdult(a.page);assert.equal(network.length,0);await a.page.getByRole('button',{name:'Enable rankings and duels'}).click();await a.page.getByRole('button',{name:'Play daily challenge'}).waitFor();
        await panel(b.page);await declareAdult(b.page,true);await b.page.getByRole('button',{name:'Włącz ranking i pojedynki'}).click();await b.page.getByRole('button',{name:'Zagraj wyzwanie dnia'}).waitFor();
        // Guard actual panel geometry against the game's global section flex
        // rule. A clipped overflow is still a failure, even with no scrollbar.
        async function onlineLayout(page, width, height, count=3){
            await page.setViewportSize({width,height});
            const geometry=await page.locator('#switchyard-online-dialog').evaluate(dialog=>{
                const outer=dialog.getBoundingClientRect(), left=outer.left+dialog.clientLeft, right=left+dialog.clientWidth;
                const sections=[...dialog.querySelectorAll('section')];
                const controls=[...dialog.querySelectorAll('section h3, section p, section input, section select, section button, section table, section td, section th')];
                const out=controls.filter(node=>{const r=node.getBoundingClientRect();return r.width>0&&(r.left<left-1||r.right>right+1||node.scrollWidth>node.clientWidth+1&&node.tagName!=='INPUT'&&node.tagName!=='SELECT');}).map(n=>n.tagName+':'+n.textContent.slice(0,40));
                return {width:outer.width,left:outer.left,right:outer.right,viewport:innerWidth,scrollWidth:dialog.scrollWidth,clientWidth:dialog.clientWidth,sections:sections.length,stacked:sections.every(s=>getComputedStyle(s).display==='block'&&s.getBoundingClientRect().width>=dialog.clientWidth*.8),out};
            });
            assert.ok(geometry.width>0&&geometry.left>=-1&&geometry.right<=geometry.viewport+1,JSON.stringify(geometry));
            assert.equal(geometry.sections,count,JSON.stringify(geometry));assert.ok(geometry.stacked,JSON.stringify(geometry));
            assert.ok(geometry.scrollWidth<=geometry.clientWidth+1,JSON.stringify(geometry));assert.deepEqual(geometry.out,[],JSON.stringify(geometry));
        }
        await onlineLayout(a.page,393,873);await onlineLayout(a.page,873,393);await onlineLayout(a.page,393,873);
        await onlineLayout(b.page,393,873);await onlineLayout(b.page,873,393);await onlineLayout(b.page,393,873);
        // Solve via the actual game rotate and drive controls, without assigning tile state.
        async function complete(page,long=false,local=false,wasted=0,penalty=0,observer=null){
            await page.waitForFunction(()=>SwitchyardOnline.config()?.rules===3&&!document.querySelector('#switchyard-online-dialog')?.open);
            await page.evaluate(({long,wasted})=>{
                if(challengeConfig.rules!==3)throw Error("Expected rules 3");
                const useless=tiles.findIndex((v,i)=>v>=0&&v<4&&!l.sw?.[i]);
                for(let i=0;i<wasted;i++)document.querySelector('[data-i="'+useless+'"]').click();
                const service=l.services[0],route=long&&service.alternative?service.alternative:service;
                if(l.services.length!==1)throw Error('test expects one train');
                for(let j=0;j<route.path.length;j++){
                    const i=route.path[j],goal=Number(route.turns[j]);let count=0;
                    while(tiles[i]!==goal){if(count++>=4)throw Error('unsolvable');document.querySelector('[data-i="'+i+'"]').click();}
                }
                document.querySelector('#go').click();
                if(!document.querySelector('#fastForward').hidden||!document.querySelector('#fastForward').disabled)throw Error('Ranked speed control exposed');
                changePlayback();if(playbackRate!==1)throw Error('Ranked playback changed');
            },{long,wasted});
            // Do not fast-forward the actual match until the other mobile
            // browser has seen the start and an approximate live percentage.
            if(observer)await observer.getByText('Rival: Running · ~',{exact:false}).waitFor();
            await page.evaluate(()=>{
                while(mode==='run'&&elapsed<180){SwitchyardOnline.tick();advance(.025);}
                if(mode!=='won')throw Error('not won');
            });
            await page.waitForFunction(local=>SwitchyardOnline.status().includes(local?'Score stays':document.documentElement.lang==='en'?'Score submitted':'Wynik zapisany'),local);
            const score=await page.evaluate(()=>({p:points(),moves,server:SwitchyardOnline.status()}));
            if(!local)assert.equal(Number(score.server.match(/\d+/)[0]),Math.max(0,score.p.total-penalty));
            assert.ok(score.p.efficiency>0);return score;
        }
        async function pauseViaHome(page){
            await page.waitForFunction(()=>SwitchyardOnline.config()?.rules===3&&!document.querySelector('#switchyard-online-dialog')?.open);
            await page.waitForTimeout(150);await page.locator('#grid button:enabled').first().tap();
            const networkBefore=network.length;
            await page.locator('#gameHome').tap();assert.equal(await page.locator('main').isHidden(),true);
            const snapshot=await page.evaluate(()=>({mode,moves,remaining,challenge:SwitchyardOnline.config(),paused}));
            assert.ok(snapshot.paused&&snapshot.moves>0&&snapshot.challenge);
            await page.waitForTimeout(80);
            assert.deepEqual(await page.evaluate(()=>({mode,moves,remaining,challenge:SwitchyardOnline.config(),paused})),snapshot);
            assert.equal(network.length,networkBefore);
            await page.locator('#homePlay').tap();assert.equal(await page.evaluate(()=>paused),false);
            assert.equal(await page.evaluate(()=>moves),snapshot.moves);
            assert.deepEqual(await page.evaluate(()=>SwitchyardOnline.config()),snapshot.challenge);
        }
        await a.page.getByRole('button',{name:'Play daily challenge'}).click();await pauseViaHome(a.page);assert.equal(await a.page.locator('#hint').isDisabled(),true);await complete(a.page);
        // Open the panel from the run afterward; wait result dialog first.
        await a.page.waitForFunction(()=>document.querySelector('#modal[open]')!==null);await a.page.evaluate(()=>{dismiss();SwitchyardOnline.open();});
        await a.page.getByRole('button',{name:'New duel'}).waitFor();
        assert.match(await a.page.locator('#switchyard-online-dialog').innerText(),/Your best score:/);
        await a.page.getByLabel('Duel level').selectOption('6');await a.page.getByRole('button',{name:'New duel'}).click();await a.page.getByLabel('Duel code').waitFor();const code=await a.page.getByLabel('Duel code').inputValue();assert.match(code,/^[a-f0-9]{16}$/);await onlineLayout(a.page,393,873);await onlineLayout(a.page,873,393);await onlineLayout(a.page,393,873);
        await b.page.getByLabel('Kod zaproszenia').fill(code);await b.page.getByRole('button',{name:'Dołącz',exact:true}).click();await b.page.getByRole('button',{name:'Graj / popraw wynik'}).click();
        await b.page.waitForFunction(()=>SwitchyardOnline.config()?.kind==='duel'&&!document.querySelector('#switchyard-online-dialog')?.open);
        await a.page.getByRole('button',{name:'Play / improve score'}).click();
        await a.page.waitForFunction(()=>SwitchyardOnline.config()?.kind==='duel'&&!document.querySelector('#switchyard-online-dialog')?.open);
        await a.page.getByText('Rival: Planning',{exact:false}).waitFor();
        await b.page.locator('#retry').tap();await b.page.getByText('Nieukończone wcześniejsze próby: 1',{exact:false}).waitFor();
        await complete(b.page,true,false,0,100,a.page);
        await a.page.getByText('Rival: Finished',{exact:false}).waitFor();
        await complete(a.page,false);
        await a.page.waitForFunction(()=>document.querySelector('#modal[open]')!==null);await a.page.evaluate(()=>{dismiss();SwitchyardOnline.open();});await a.page.getByText('Winner:',{exact:false}).waitFor();await onlineLayout(a.page,393,873);await onlineLayout(a.page,873,393);
        assert.equal(errors.length,0,errors.join('\n'));
        // Actual server network calls only occur after explicit opt-in.
        assert.equal(network.filter(x=>x[0]==='POST'&&x[1]==='/api/v1/results').length,3);
        // A familiar adult and a younger player can duel without creating or
        // communicating a profile. No data leaves the device before opt-in.
        const c=await newPage('en'),d=await newPage('pl-PL');
        await c.page.evaluate(()=>{localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-AAAAAAAAAAAA',token:'a'.repeat(64)}));});
        // Reload to exercise a legacy account present on a restricted device.
        await c.page.reload();await c.page.locator('#home:not([hidden])').waitFor();
        const from=network.length;
        async function family(page,pl){
            await panel(page);
            await page.getByLabel(pl?'Dzień':'Day',{exact:true}).fill('10');
            await page.getByLabel(pl?'Miesiąc':'Month',{exact:true}).fill('4');
            await page.getByLabel(pl?'Rok':'Year',{exact:true}).fill(String(new Date().getFullYear()-10));
            await page.getByRole('button',{name:pl?'Dalej':'Continue',exact:true}).click();
            await page.getByRole('button',{name:pl?'Graj online bez konta':'Play online without an account'}).click();
            assert.ok(network.slice(from).every(x=>x[1].startsWith('/api/v1/family/')));
            await page.getByRole('button',{name:pl?'Rozpocznij grę online':'Start online play'}).click();
            await page.getByRole('button',{name:pl?'Zagraj wyzwanie dnia':'Play daily challenge'}).waitFor();
        }
        await family(c.page,false);await family(d.page,true);
        await onlineLayout(c.page,393,873,2);await onlineLayout(c.page,873,393,2);await onlineLayout(c.page,393,873,2);
        const beforeDaily=network.length;
        await c.page.getByRole('button',{name:'Play daily challenge'}).click();await complete(c.page,false,true);
        assert.equal(network.length,beforeDaily);
        await c.page.waitForFunction(()=>document.querySelector('#modal[open]')!==null);await c.page.evaluate(()=>{dismiss();SwitchyardOnline.open();});
        await c.page.getByRole('button',{name:'New duel'}).waitFor();await c.page.getByLabel('Duel level').selectOption('6');await c.page.getByRole('button',{name:'New duel'}).click();
        await c.page.getByLabel('Duel code').waitFor();const familyCode=await c.page.getByLabel('Duel code').inputValue();
        await d.page.getByLabel('Kod zaproszenia').fill(familyCode);await d.page.getByRole('button',{name:'Dołącz',exact:true}).click();
        await d.page.getByRole('button',{name:'Graj / popraw wynik'}).click();await pauseViaHome(d.page);const inefficient=await complete(d.page,false,false,12);
        await c.page.getByRole('button',{name:'Play / improve score'}).click();const efficient=await complete(c.page);assert.equal(efficient.p.fields,inefficient.p.fields);assert.ok(efficient.moves<inefficient.moves);assert.ok(efficient.p.total>inefficient.p.total);
        await c.page.waitForFunction(()=>document.querySelector('#modal[open]')!==null);await c.page.evaluate(()=>{dismiss();SwitchyardOnline.open();});
        await c.page.getByText('Winner:',{exact:false}).waitFor();await onlineLayout(c.page,393,873,2);
        assert.ok(network.slice(from).every(x=>x[1].startsWith('/api/v1/family/')&&x[2]!=='Bearer '+'a'.repeat(64)));
        assert.ok(network.slice(from).filter(x=>['/api/v1/family/create','/api/v1/family/join','/api/v1/family/daily'].includes(x[1])).every(x=>x[2]===null));
        assert.equal(network.slice(from).filter(x=>x[1]==='/api/v1/family/result').length,2);
        assert.equal(await c.page.evaluate(code=>Object.values(localStorage).some(v=>v.includes(code)),familyCode),false);
        await c.page.getByRole('button',{name:'End duel'}).click();await c.page.getByRole('button',{name:'New duel'}).waitFor();
        assert.equal(errors.length,0,errors.join('\n'));

    }finally{if(browser)await browser.close();await new Promise(r=>frontend.close(r));await new Promise(r=>backend.close(r));}
});
