'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createServer,dailyConfig}=require('../online-server/server.cjs');
const {readFile}=require('node:fs/promises');const {join}=require('node:path');const http=require('node:http');
const {chromium}=require('playwright');
const root=process.env.ONLINE_WEB_ROOT||join(__dirname,'..');
const ownRoot=join(__dirname,'..');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','locomotive-art.js','land.js','art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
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
                const path=new URL(route.request().url()).pathname;network.push([route.request().method(),path]);
                const headers={...route.request().headers(),origin:url};delete headers.host;delete headers['content-length'];
                const response=await fetch(api+path,{method:route.request().method(),headers,body:route.request().postDataBuffer()??undefined});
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
        async function onlineLayout(page, width, height){
            await page.setViewportSize({width,height});
            const geometry=await page.locator('#switchyard-online-dialog').evaluate(dialog=>{
                const outer=dialog.getBoundingClientRect(), left=outer.left+dialog.clientLeft, right=left+dialog.clientWidth;
                const sections=[...dialog.querySelectorAll('section')];
                const controls=[...dialog.querySelectorAll('section h3, section p, section input, section select, section button, section table, section td, section th')];
                const out=controls.filter(node=>{const r=node.getBoundingClientRect();return r.width>0&&(r.left<left-1||r.right>right+1||node.scrollWidth>node.clientWidth+1&&node.tagName!=='INPUT'&&node.tagName!=='SELECT');}).map(n=>n.tagName+':'+n.textContent.slice(0,40));
                return {width:outer.width,left:outer.left,right:outer.right,viewport:innerWidth,scrollWidth:dialog.scrollWidth,clientWidth:dialog.clientWidth,sections:sections.length,stacked:sections.every(s=>getComputedStyle(s).display==='block'&&s.getBoundingClientRect().width>=dialog.clientWidth*.8),out};
            });
            assert.ok(geometry.width>0&&geometry.left>=-1&&geometry.right<=geometry.viewport+1,JSON.stringify(geometry));
            assert.equal(geometry.sections,3,JSON.stringify(geometry));assert.ok(geometry.stacked,JSON.stringify(geometry));
            assert.ok(geometry.scrollWidth<=geometry.clientWidth+1,JSON.stringify(geometry));assert.deepEqual(geometry.out,[],JSON.stringify(geometry));
        }
        await onlineLayout(a.page,393,873);await onlineLayout(a.page,873,393);await onlineLayout(a.page,393,873);
        await onlineLayout(b.page,393,873);await onlineLayout(b.page,873,393);await onlineLayout(b.page,393,873);
        // Solve via the actual game rotate and drive controls, without assigning tile state.
        async function complete(page,long=false){
            await page.evaluate(long=>{
                const service=l.services[0],route=long&&service.alternative?service.alternative:service;
                if(l.services.length!==1)throw Error('test expects one train');
                for(let j=0;j<route.path.length;j++){
                    const i=route.path[j],goal=Number(route.turns[j]);let count=0;
                    while(tiles[i]!==goal){if(count++>=4)throw Error('unsolvable');document.querySelector('[data-i="'+i+'"]').click();}
                }
                document.querySelector('#go').click();
                if(!document.querySelector('#fastForward').hidden||!document.querySelector('#fastForward').disabled)throw Error('Ranked speed control exposed');
                changePlayback();if(playbackRate!==1)throw Error('Ranked playback changed');
                // Speed up the test clock while exercising the same fixed-step engine and hooks.
                while(mode==='run'&&elapsed<180){SwitchyardOnline.tick();advance(.025);}
                if(mode!=='won')throw Error('not won');
            },long);
            await page.waitForFunction(()=>SwitchyardOnline.status().includes(document.documentElement.lang==='en'?'Score submitted':'Wynik zapisany'));
        }
        await a.page.getByRole('button',{name:'Play daily challenge'}).click();assert.equal(await a.page.locator('#hint').isDisabled(),true);await complete(a.page);
        // Open the panel from the run afterward; wait result dialog first.
        await a.page.waitForFunction(()=>document.querySelector('#modal[open]')!==null);await a.page.evaluate(()=>{dismiss();SwitchyardOnline.open();});
        await a.page.getByRole('button',{name:'New duel'}).waitFor();
        assert.match(await a.page.locator('#switchyard-online-dialog').innerText(),/Your best score:/);
        await a.page.getByLabel('Duel level').selectOption('6');await a.page.getByRole('button',{name:'New duel'}).click();await a.page.getByLabel('Duel code').waitFor();const code=await a.page.getByLabel('Duel code').inputValue();assert.match(code,/^[a-f0-9]{16}$/);await onlineLayout(a.page,393,873);await onlineLayout(a.page,873,393);await onlineLayout(a.page,393,873);
        await b.page.getByLabel('Kod zaproszenia').fill(code);await b.page.getByRole('button',{name:'Dołącz',exact:true}).click();await b.page.getByRole('button',{name:'Graj / popraw wynik'}).click();await complete(b.page,true);
        await a.page.getByRole('button',{name:'Play / improve score'}).click();await complete(a.page,false);
        await a.page.waitForFunction(()=>document.querySelector('#modal[open]')!==null);await a.page.evaluate(()=>{dismiss();SwitchyardOnline.open();});await a.page.getByText('Winner:',{exact:false}).waitFor();await onlineLayout(a.page,393,873);await onlineLayout(a.page,873,393);
        assert.equal(errors.length,0,errors.join('\n'));
        // Actual server network calls only occur after explicit opt-in.
        assert.equal(network.filter(x=>x[0]==='POST'&&x[1]==='/api/v1/results').length,3);
    }finally{if(browser)await browser.close();await new Promise(r=>frontend.close(r));await new Promise(r=>backend.close(r));}
});
