'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');

test('offline game UI, native-size layouts, controls, translations and persisted preference',async()=>{
    const assets=new Map([['index.html','text/html'],['style.css','text/css'],['online.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],
        ...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','locomotive-art.js','art.js','land.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
    const server=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(name)){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8',
            'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
        res.end(await fs.readFile(path.join(__dirname,'..',name)));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url='http://127.0.0.1:'+server.address().port+'/index.html';
    let browser;
    const errors=[];
    try {
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [language,locale,title] of [['pl','pl-PL','Zwrotnica'],['en','en','Switchyard']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            const page=await context.newPage();
            page.on('pageerror',err=>errors.push(String(err)));
            // No external requests: fail if any asset points outside the game.
            const external=[];
            await page.route('**/*',route=>{
                if(!route.request().url().startsWith(url.split('/index.html')[0])){external.push(route.request().url());return route.abort()}
                return route.continue();
            });
            await page.goto(url);
            await page.locator('#home:not([hidden])').waitFor();
            assert.equal(await page.locator('main').isHidden(),true);
            assert.equal(await page.locator('#homePlay').isVisible(),true);
            assert.equal(await page.locator('#homeOnline').isVisible(),true);
            assert.equal(await page.locator('.home-engine').evaluate(el=>getComputedStyle(el).animationName),'station-arrival');
            await page.locator('#homePlay').tap();
            assert.equal(await page.locator('#go').isDisabled(),true);
            await page.locator('#grid .tutorial-target').tap();
            await page.locator('#grid .tutorial-target').tap();
            const tile=page.locator('#grid .tutorial-target'),b=await tile.boundingBox(),tutorialCDP=await context.newCDPSession(page);
            await tutorialCDP.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
            await page.waitForTimeout(510);
            await tutorialCDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await tutorialCDP.detach();
            await page.locator('#grid .tutorial-target').tap();
            assert.equal(await page.locator('#go').isEnabled(),true);
            await page.locator('#go').tap();
            await page.evaluate(()=>{for(let n=0;n<1000&&mode==='run';n++)advance(.025)});
            await page.locator('#tutorialStart').tap();
            // Continue this existing gameplay regression as an experienced player; fresh mechanic cards have their own UI test.
            await page.evaluate(()=>rememberMechanics(mechanicLessons.map(x=>x.id)));
            await page.locator('#grid button').first().waitFor();
            assert.equal(await page.locator('#home').isHidden(),true);
            assert.equal(await page.locator('html').getAttribute('lang'),language);
            assert.equal(await page.locator('h1').getAttribute('aria-label'),title);
            assert.equal(await page.locator('#levelLabel').textContent(),language==='pl'?'Miasto':'City');
            assert.ok(await page.locator('#grid button').count()>0);
            // In-game home is separate from the logo; it stays directly reachable
            // in a narrow portrait and landscape, without opening settings.
            for(const [width,height] of [[320,720],[393,873],[873,393],[640,360]]){
                await page.setViewportSize({width,height});
                // Responsive layout is recalculated by requestAnimationFrame; under CI load
                // a fixed 30ms sleep can observe a previous viewport's geometry.
                await page.waitForFunction(()=>{
                    const b=document.querySelector('#gameHome'),r=b.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                    return r.height>=44&&r.width>=44&&r.x>=0&&r.right<=innerWidth&&r.y>=0&&r.bottom<=innerHeight&&b.contains(at);
                },null,{timeout:5000});
            }
            await page.setViewportSize({width:393,height:873});
            await page.locator('#mobileMenu').tap();await page.locator('#difficulty').tap();
            assert.match(await page.locator('.pace-note').innerText(),language==='pl'?/prędkość pociągów względem poziomu Normalnego/:/train speed relative to Normal difficulty/);
            const base=await page.evaluate(()=>timetable(level,'normal').speed);
            for(const [id,mult] of [['easy',.75],['hard',1.35],['normal',1]]){
                assert.ok((await page.locator('[data-pace="'+id+'"] strong').innerText()).includes('×'+mult.toLocaleString(language==='pl'?'pl-PL':'en-US',{minimumFractionDigits:2})));
                await page.locator('[data-pace="'+id+'"]').tap();
                assert.equal(await page.evaluate(()=>speed),base*mult);
                if(id!=='normal'){await page.locator('#mobileMenu').tap();await page.locator('#difficulty').tap()}
            }
            const initial=await page.evaluate(()=>l.grid);
            await page.locator('#levels').tap();
            assert.equal(await page.locator('#modalName').innerText(),language==='pl'?'Kampanie i trening':'Campaigns and practice');
            assert.equal(await page.locator('[data-campaign]').count(),11);
            assert.equal(await page.locator('[data-region]').count(),11);
            assert.ok(await page.locator('.hel-inset').isVisible());
            assert.ok(await page.locator('[data-region=mazury]').isDisabled());
            assert.equal(await page.locator('.campaign-map').count(),1);
            assert.equal(await page.locator('[data-campaign]:enabled').count(),1);
            assert.equal(await page.locator('[data-campaign="mountain"]').isDisabled(),true);
            assert.equal(await page.locator('[data-campaign="port"]').isDisabled(),true);
            assert.ok((await page.locator('[data-campaign="city"]').innerText()).includes(language==='pl'?'Warszawa':'Warsaw'));
            const mapBox=await page.locator('.campaign-map').boundingBox();
            assert.ok(mapBox.width>=275&&mapBox.height>=250&&mapBox.x>=0&&mapBox.x+mapBox.width<=393);
            await page.locator('[data-campaign="city"]').tap();
            assert.ok((await page.locator('.region-fact').innerText()).includes(language==='pl'?'Wisłą':'Vistula'));
            assert.equal(await page.locator('[data-stage]').count(),8);
            assert.equal(await page.locator('[data-stage]:enabled').count(),1);
            await page.locator('[data-stage="0"]').tap();
            assert.equal(await page.evaluate(()=>l.grid),initial);
            // Real mobile touch: tap right, hold left once, moving finger cancels.
            const turnTile=await page.evaluate(()=>tiles.findIndex((v,i)=>v>=0&&v<4&&!document.querySelector('[data-i="'+i+'"]')?.disabled));
            assert.ok(turnTile>=0);
            const turnButton=page.locator('[data-i="'+turnTile+'"]');
            const beforeTurn=await page.evaluate(i=>({tile:tiles[i],moves}),turnTile);
            await turnButton.tap();
            assert.equal(await page.evaluate(i=>tiles[i],turnTile),(beforeTurn.tile+1)%4);
            assert.equal(await page.evaluate(()=>moves),beforeTurn.moves+1);
            const cdp=await context.newCDPSession(page),pos=await turnButton.boundingBox();
            const x=pos.x+pos.width/2,y=pos.y+pos.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await page.waitForTimeout(570);
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            await page.waitForTimeout(130);
            assert.equal(await page.evaluate(i=>tiles[i],turnTile),beforeTurn.tile);
            assert.equal(await page.evaluate(()=>moves),beforeTurn.moves+2,'holding must rotate exactly once');
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+23,y}]});
            await page.waitForTimeout(570);
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
            assert.equal(await page.evaluate(()=>moves),beforeTurn.moves+2,'touch movement must not rotate');
            await cdp.detach();
            // Complete the train route through real track and depart controls.
            // Accelerate the simulation in this test after dispatch, not the result.
            for(let attempts=0;attempts<30&&await page.evaluate(()=>corrections().length);attempts++){
                const tile=await page.evaluate(()=>corrections()[0][0]);
                await page.locator('[data-i="'+tile+'"]').tap();
            }
            assert.equal(await page.evaluate(()=>corrections().length),0);
            await page.locator('#go').tap();
            await page.evaluate(()=>{for(let i=0;i<2000&&mode==='run';i++)advance(.025);advance(1.05)});
            await page.locator('#next').waitFor();
            assert.ok(await page.evaluate(()=>campaignProgress.routes.city[0].stars>=2));
            await page.locator('#next').tap();
            assert.equal(await page.evaluate(()=>campaignStage),1);
            await page.reload();
            await page.locator('#home:not([hidden])').waitFor();
            assert.equal(await page.evaluate(()=>campaignStage),1);
            assert.equal(await page.locator('#homePlayLabel').innerText(),language==='pl'?'Kontynuuj':'Continue');
            await page.locator('#homePlay').tap();
            await page.locator('#levels').tap();
            await page.locator('[data-campaign="city"]').tap();
            assert.equal(await page.locator('[data-stage]:enabled').count(),2);
            await page.locator('#go-map').tap();
            assert.equal(await page.locator('[data-campaign="mountain"]').isDisabled(),true);
            await page.evaluate(()=>startCampaign('port',0)); // direct call must not bypass gate
            assert.equal(await page.evaluate(()=>campaignId),'city');
            // Seed earned records through the same validated progression function.
            // A real first route was completed above; these fixture wins test both regional gates.
            await page.evaluate(()=>{
                for(let stage=1;stage<8;stage++)awardCampaign(campaignProgress,'city',stage,1,150);
                campaignProgress.last={id:'city',stage:1};
                saveCampaignProgress(campaignProgress);
                picker();
            });
            assert.equal(await page.locator('[data-campaign="mountain"]').isEnabled(),true);
            assert.equal(await page.locator('[data-campaign="port"]').isDisabled(),true);
            assert.equal(await page.locator('[data-campaign="city"]').getAttribute('data-map-state'),'complete');
            assert.equal(await page.locator('.map-track-open').count(),2);
            await page.evaluate(()=>{
                for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,'mountain',stage,1,200);
                campaignProgress.last={id:'mountain',stage:7};
                saveCampaignProgress(campaignProgress);
                picker();
            });
            assert.equal(await page.locator('[data-campaign="port"]').isEnabled(),true);
            assert.equal(await page.locator('.map-track-open').count(),3);
            await page.reload();
            await page.locator('#home:not([hidden])').waitFor();
            await page.locator('#homePlay').tap();
            await page.locator('#levels').tap();
            assert.equal(await page.locator('[data-campaign]:enabled').count(),3);
            await page.locator('[data-campaign="port"]').tap();
            await page.locator('[data-stage="0"]').tap();
            await page.locator('#postcard-play').tap();
            assert.equal(await page.evaluate(()=>campaignId),'port');
            assert.equal(await page.locator('body').getAttribute('data-theme'),'port');
            await page.locator('#levels').tap();
            await page.locator('[data-campaign="city"]').tap();
            await page.locator('[data-stage="0"]').tap();
            assert.equal(await page.evaluate(()=>l.grid),initial);

            let go=await page.locator('#go').boundingBox();
            assert.ok(go.y+go.height<=873 && go.height>=44);
            await page.locator('#grid button:enabled').first().tap();
            assert.ok(await page.evaluate(()=>mode==='count'));
            const before=await page.evaluate(()=>({moves,remaining}));
            await page.locator('#gameHome').tap();
            assert.equal(await page.locator('main').isHidden(),true);
            assert.equal(await page.locator('#homePlayHint').innerText(),language==='pl'?'Wznów bieżącą trasę':'Resume current route');
            assert.equal(await page.evaluate(()=>paused),true);
            await page.waitForTimeout(100);
            assert.equal(await page.evaluate(()=>moves),before.moves);
            await page.locator('#homePlay').tap();
            assert.equal(await page.evaluate(()=>paused),false);
            assert.equal(await page.evaluate(()=>moves),before.moves);
            await page.locator('.count').tap();
            assert.equal(await page.locator('#modalName').innerText(),language==='pl'?'Pauza':'Pause');
            await page.locator('#continue').tap();
            await page.locator('#retry').tap();
            await page.locator('#mobileMenu').tap();
            await page.locator('#help').tap();
            assert.equal(await page.locator('#modalName').innerText(),language==='pl'?'Jak grać?':'How to play?');
            assert.ok((await page.locator('#content').innerText()).includes(language==='pl'?'parowozu':'engine'));
            const mobileHelp=await page.locator('#content').innerText();
            assert.ok(mobileHelp.includes(language==='pl'?'Przytrzymanie':'Hold'));
            assert.ok(!mobileHelp.includes(language==='pl'?'Prawy przycisk myszy':'Right-click'));
            await page.locator('#close').tap();
            await page.locator('#levels').tap();
            await page.locator('[data-try="19"]').tap();
            assert.equal(await page.locator('#levelLabel').textContent(),language==='pl'?'Trening':'Practice');
            const board=await page.locator('#grid').boundingBox();
            assert.ok(board.width>250 && board.height>350,JSON.stringify(board));
            go=await page.locator('#go').boundingBox();
            assert.ok(go.y+go.height<=873);
            await page.locator('#mobileMenu').tap();
            await page.locator('#zoom').tap();
            assert.equal(await page.locator('#view').getAttribute('data-zoom'),'on');
            await page.locator('#mobileMenu').tap();
            await page.locator('#zoom').tap();
            await page.setViewportSize({width:873,height:393});
            await page.waitForTimeout(100);
            go=await page.locator('#go').boundingBox();
            assert.ok(go.y>=0&&go.y+go.height<=393);
            await page.locator('#gameHome').tap();
            const homeBox=await page.locator('#homePlay').boundingBox();
            assert.ok(homeBox.x>=0&&homeBox.x+homeBox.width<=873&&homeBox.y>=0&&homeBox.y+homeBox.height<=393);
            await page.locator('#homePlay').tap();
            await page.setViewportSize({width:393,height:873});
            await page.locator('#mobileMenu').tap();
            await page.locator('#language').tap();
            const switched=language==='pl'?'en':'pl';
            const switchedURL=new URL(page.url());
            switchedURL.searchParams.set('lang',switched);
            await Promise.all([
                page.waitForURL(switchedURL.href,{waitUntil:'load'}),
                page.locator(language==='pl'?'#lang-en':'#lang-pl').tap()
            ]);
            await page.locator('html[lang="'+switched+'"]').waitFor();
            assert.equal(await page.locator('html').getAttribute('lang'),switched);
            await page.goto(url);
            assert.equal(await page.locator('html').getAttribute('lang'),switched);
            await page.goto(url+'#trening-5');
            await page.locator('#grid button').first().waitFor();
            assert.equal(await page.locator('#home').isHidden(),true);
            assert.equal(await page.evaluate(()=>practice),true);
            assert.deepEqual(external,[]);
            await context.close();
        }
        const desktop=await browser.newContext({locale:'en',viewport:{width:1100,height:800},reducedMotion:'reduce'});
        const page=await desktop.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('.home-engine').evaluate(el=>getComputedStyle(el).animationName),'none');
        await page.locator('#homeTutorial').click();await page.locator('#tutorialSkip').click();await page.locator('#homePlay').click();
        const i=await page.evaluate(()=>tiles.findIndex((v,i)=>v>=0&&v<4&&!document.querySelector('[data-i="'+i+'"]')?.disabled));
        const desktopBefore=await page.evaluate(i=>tiles[i],i),tile=page.locator('[data-i="'+i+'"]');
        await tile.click();assert.equal(await page.evaluate(i=>tiles[i],i),(desktopBefore+1)%4);
        await tile.click({button:'right'});assert.equal(await page.evaluate(i=>tiles[i],i),desktopBefore);
        await page.locator('#help').click();const helpText=await page.locator('#content').innerText();assert.ok(helpText.includes('Right-click')&&!helpText.includes('Tap briefly'));
        await desktop.close();assert.deepEqual(errors,[]);
    } finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
});
