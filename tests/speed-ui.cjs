'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');const {join}=require('node:path');const http=require('node:http');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],['online.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('Playback speed is a travel-only offline control; mobile layout, pause, timer and route outcomes', {timeout:90000}, async()=>{
    const frontend=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!assets.has(name)){res.writeHead(404);res.end();return;}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
        res.end(await readFile(join(__dirname,'..',name)));
    });await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+frontend.address().port;
    let browser;
    const errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [language,locale] of [['pl','pl-PL'],['en','en']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
            await page.goto(url+'/#trening-1');await page.locator('#grid button').first().waitFor();
            const control=page.locator('#fastForward'),go=page.locator('#go');
            const label=rate=>language==='pl'?`Tempo jazdy: ${rate}×. Zmień na ${rate===4?1:rate*2}×`:`Playback speed: ${rate}×. Switch to ${rate===4?1:rate*2}×`;
            const hidden=async()=>{assert.equal(await control.isHidden(),true);assert.equal(await control.isDisabled(),true);};
            const verifyRate=async rate=>{assert.equal(await control.isVisible(),true);assert.equal(await control.isEnabled(),true);assert.equal(await control.getAttribute('aria-label'),label(rate));assert.equal(await page.locator('#playbackRate').innerText(),rate+'×');};
            async function align(){
                // Drive the real controls, not tile assignment. These seeded routes
                // are known solvable. Clicking the DOM invokes the same rotate handler.
                await page.evaluate(()=>{
                    for(let n=0;n<200&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();
                    if(corrections().length)throw Error('route not aligned');
                });
            }
            // Fixed board so retries and different devices see exactly the same route.
            await page.evaluate(()=>reset(0,true,generateLevel(0,seededRandom(23))));
            await hidden();await align();assert.equal(await page.evaluate(()=>mode),'count');await hidden();
            assert.ok(Math.abs(await page.evaluate(()=>{const t=remaining;advanceOfflineFrame(.1);return t-remaining;})-.1)<1e-8,'countdown is not sped up');
            await go.tap();await verifyRate(1);
            const measured=[];for(const rate of [1,2,4]){
                await verifyRate(rate);
                measured.push(await page.evaluate(()=>{const t=elapsed;advanceOfflineFrame(.05);return elapsed-t;}));
                if(rate<4)await control.tap();
            }
            measured.forEach((v,i)=>assert.ok(Math.abs(v-.05*(2**i))<1e-8,JSON.stringify(measured)));
            await control.tap();await verifyRate(1);await control.tap();await verifyRate(2);
            // All four controls remain reachable in a narrow portrait and landscape.
            for(const view of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){
                await page.setViewportSize(view);
                // Resize/orientation events are asynchronous in some Chromium builds.
                await page.waitForFunction(()=>[...document.querySelectorAll('#controls button:not([hidden])')].every(n=>{const r=n.getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1;}));
                const bounds=await page.locator('#controls button:visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,r.width,r.height];}));
                assert.equal(bounds.length,4);bounds.forEach(b=>assert.ok(b[0]>=-1&&b[1]>=-1&&b[2]<=view.width+1&&b[3]<=view.height+1&&b[4]>=34&&b[5]>=34,JSON.stringify({view,b})));
            }
            await go.tap();await page.locator('#continue').waitFor();await hidden();
            assert.equal(await page.evaluate(()=>{const before=elapsed;advanceOfflineFrame(.15);return elapsed-before;}),0);
            await page.locator('#continue').tap();await verifyRate(2);await control.tap();await verifyRate(4);
            // Finish by stepping the exact production frame helper at the selected rate.
            const fast=await page.evaluate(()=>{
                for(let i=0;i<2000&&mode==='run';i++)advanceOfflineFrame(.05);
                if(mode!=='won')throw Error('fast route not won: '+issue);
                return {points:points().total,moves,stars:rating(),elapsed};
            });
            await hidden();await page.evaluate(()=>advance(1.05));await page.locator('#again').tap();await hidden();
            await align();await go.tap();await verifyRate(1);
            const normal=await page.evaluate(()=>{
                for(let i=0;i<3000&&mode==='run';i++)advanceOfflineFrame(.05);
                if(mode!=='won')throw Error('normal route not won: '+issue);
                return {points:points().total,moves,stars:rating(),elapsed};
            });
            assert.deepEqual({points:fast.points,moves:fast.moves,stars:fast.stars},{points:normal.points,moves:normal.moves,stars:normal.stars});
            assert.ok(Math.abs(fast.elapsed-normal.elapsed)<.1,JSON.stringify({fast,normal}));
            if(language==='pl'){
                // Multi-engine flight: correct switches only after their occupancy
                // lock clears. At 4× the same physics must detect every transition.
                const multiple=await page.evaluate(()=>{
                    startTraining(7);reset(7,true,generateLevel(7,seededRandom(23)));
                    function align(){for(let j=0;j<200&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();}
                    align();document.querySelector('#go').click();document.querySelector('#fastForward').click();document.querySelector('#fastForward').click();
                    for(let i=0;i<5000&&mode==='run';i++){align();advanceOfflineFrame(.025);}
                    return {mode,issue,rate:playbackRate,arrived:fleet.filter(f=>f.arrived).length,points:points().total};
                });
                assert.equal(multiple.mode,'won',JSON.stringify(multiple));assert.equal(multiple.arrived,2);assert.equal(multiple.rate,4);assert.ok(multiple.points>100);
            }
            await context.close();
        }
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>frontend.close(r));}
});
