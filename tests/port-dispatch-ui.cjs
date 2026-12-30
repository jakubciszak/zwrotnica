'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],['online.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
    for(const f of require('node:fs').readdirSync(require('node:path').join(__dirname,'..')).filter(f=>/^postcard-[a-z-]+\.webp$/.test(f)))assets.set(f,'image/webp');
test('Port dispatcher: safe manual releases, real PL/EN UI, all regional routes and unchanged classic auto departures', {timeout:90000}, async()=>{
    const frontend=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(name)){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
        res.end(await readFile(join(__dirname,'..',name)));
    });await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+frontend.address().port;
    let browser;const errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [language,locale] of [['pl','pl-PL'],['en','en']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
            // Legitimate earlier campaign scores from an older app install.
            await page.addInitScript(()=>{
                const prior={version:1,routes:{city:Array.from({length:8},()=>({stars:2,points:100})),mountain:Array.from({length:8},()=>({stars:3,points:200})),port:[{stars:1,points:123}]},last:{id:'port',stage:0},skin:'classic'};
                localStorage.setItem('zwrotnica:country:v1','pl');
                localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify(prior));
            });
            await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
            // The route picker is an actual player-facing entry point.
            await page.locator('#homeCampaigns').tap();
            await page.locator('[data-campaign="port"]').tap();
            assert.match(await page.locator('.campaign-hero').innerText(),language==='pl'?/ręcznie/:/by hand/);
            await page.locator('[data-stage="0"]').tap();
            const dispatch=page.locator('#portDispatch'),go=page.locator('#go');
            await dispatch.waitFor();assert.equal(await dispatch.isDisabled(),true);
            await page.locator('#mission').tap();assert.match(await page.locator('#content').innerText(),language==='pl'?/Dyspozytura portu/:/Port dispatch/);
            await page.locator('#back').tap();
            async function align(){await page.evaluate(()=>{for(let n=0;n<250&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();if(corrections().length)throw Error('not aligned')})}
            await align();assert.equal(await dispatch.isDisabled(),true);
            await go.tap();
            assert.equal(await dispatch.isDisabled(),true);
            assert.equal(await page.evaluate(()=>manualDispatch()),false);
            const blocked=await page.evaluate(()=>{
                for(let i=0;i<200&&mode==='run'&&!occupied.has(l.start*l.w);i++)advance(.025);
                return {occupied:occupied.has(l.start*l.w),state:portDispatchStatus().state,sent:manualDispatch(),launched:fleet[1].launched};
            });
            assert.deepEqual(blocked,{occupied:true,state:'blocked',sent:false,launched:false});
            // Test real-time controls remain inside the smallest mobile viewport.
            for(const view of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){
                await page.setViewportSize(view);
                await page.waitForFunction(()=>[...document.querySelectorAll('#controls button:not([hidden])')].every(n=>{const r=n.getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=innerWidth+1;}));
                const bounds=await page.locator('#controls button:visible').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,r.width,r.height]}));
                assert.equal(bounds.length,5);for(const b of bounds)assert.ok(b[0]>=-1&&b[1]>=-1&&b[2]<=view.width+1&&b[3]<=view.height+1&&b[4]>=34&&b[5]>=34,JSON.stringify({view,b}));
            }
            // Even once A safely arrives, B must remain waiting forever until the player dispatches.
            const withheld=await page.evaluate(()=>{
                function fix(){for(let n=0;n<250&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
                for(let i=0;i<5000&&mode==='run'&&!fleet[0].arrived;i++){fix();advance(.025)}
                advance(2);return {mode,arrived:fleet[0].arrived,launched:fleet[1].launched,pos:fleet[1].pos,spacing:timetable(level,difficulty).spacing,elapsed,ready:portDispatchStatus().ready};
            });
            assert.equal(withheld.mode,'run',JSON.stringify(withheld));assert.equal(withheld.arrived,true);assert.equal(withheld.launched,false);assert.equal(withheld.pos,-.58);assert.ok(withheld.elapsed>=withheld.spacing);assert.equal(withheld.ready,true);
            assert.equal(await dispatch.isEnabled(),true);
            assert.equal(await dispatch.getAttribute('aria-label'),language==='pl'?'Wyślij pociąg B':'Send train B');
            await go.tap();await page.locator('#continue').waitFor();assert.equal(await dispatch.isDisabled(),true);assert.equal(await page.evaluate(()=>manualDispatch()),false);
            await page.locator('#continue').tap();assert.equal(await dispatch.isEnabled(),true);
            await align();await dispatch.tap();
            assert.ok(await page.evaluate(()=>fleet[1].launched&&fleet[1].release<=elapsed));assert.equal(await dispatch.isDisabled(),true);
            const outcome=await page.evaluate(()=>{
                for(let i=0;i<6000&&mode==='run';i++){
                    for(let n=0;n<250&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click();
                    advance(.025);
                }
                return {mode,issue,arrived:fleet.every(f=>f.arrived),saved:campaignProgress.routes.port[0]};
            });
            assert.equal(outcome.mode,'won',JSON.stringify(outcome));assert.equal(outcome.arrived,true);assert.ok(outcome.saved.points>=123);assert.equal(await dispatch.isHidden(),true);
            await page.evaluate(()=>advance(1.05));await page.locator('#again').tap();
            assert.equal(await dispatch.isDisabled(),true);assert.equal(await page.evaluate(()=>fleet[1].launched),false);
            if(language==='pl'){
                // Play every production port board for all three countries. Stage
                // trains manually after the previous arrival, with genuine rotations
                // through the existing route planner. No tile assignment or fake wins.
                const outcomes=await page.evaluate(()=>{
                    const played=[];
                    for(const country of ['pl','gb','us']){
                        selectCampaignCountry(country);campaignProgress=createCampaignProgress(null);
                        for(const id of ['city','mountain'])for(let n=0;n<8;n++)awardCampaign(campaignProgress,id,n,2,100);
                        for(let stage=0;stage<8;stage++){
                            startCampaign('port',stage);
                            const fix=()=>{for(let n=0;n<300&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()};
                            fix();document.querySelector('#go').click();
                            let releaseCount=0,steps=0;
                            for(;steps<12000&&mode==='run';steps++){
                                fix();const next=nextPortDispatch();
                                // Later junction variants use the exact same
                                // port operation, but depart from different
                                // origins and wait at individual red signals.
                                if(l.signals){
                                    const waiting=fleet.find(f=>!f.signalPassed&&!f.signalGreen);
                                    if(waiting&&(waiting.id===0||fleet[waiting.id-1].arrived)){
                                        document.querySelector('[data-signal-train="'+waiting.id+'"]').click();releaseCount++;
                                    }
                                }
                                if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready){
                                    document.querySelector('#portDispatch').click();releaseCount++;
                                    if(nextPortDispatch()&&portDispatchStatus().ready)throw Error('following train bypassed safe clearance');
                                }
                                if(operation&&['waiting','ready'].includes(operation.phase)&&(operation.kind!=='station'||operation.phase==='ready'||elapsed+1e-8>=operation.openFrom)){
                                    document.querySelector('#operationAction').click();
                                    if(operation.kind==='cargo'&&operation.phase==='working'){const manifest=operation.loading.layout;for(const p of manifest.solution){document.querySelector('[data-cargo-piece="'+p.id+'"]').click();document.querySelector('#cargoGrab').click();if(p.turn)document.querySelector('#cargoRotate').click();document.querySelector('[data-cargo-slot="'+(p.y*manifest.w+p.x)+'"]').click();document.querySelector('#cargoGrab').click();}if(!cargoComplete(manifest,operation.loading.placed))throw Error('Cargo packing failed');requestModalClose();}
                                }
                                advance(.025);
                            }
                            played.push({country,stage,mode,issue,releaseCount,expected:l.signals?fleet.length:fleet.length-1,arrived:fleet.filter(f=>f.arrived).length,required:fleet.length,points:points().total});
                            if(mode!=='won')return played;
                        }
                    }
                    return played;
                });
                assert.equal(outcomes.length,24,JSON.stringify(outcomes));
                for(const result of outcomes){assert.equal(result.mode,'won',JSON.stringify(result));assert.equal(result.releaseCount,result.expected);assert.equal(result.arrived,result.required)}
                // Classic/practice still start B automatically at its normal schedule.
                const compatibility=await page.evaluate(()=>{
                    const data=[];
                    for(const classic of [false,true]){
                        if(classic)startClassic(7);else startTraining(7);
                        reset(7,!classic,generateLevel(7,seededRandom(23)));
                        const fix=()=>{for(let n=0;n<300&&corrections().length;n++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()};
                        fix();document.querySelector('#go').click();
                        for(let i=0;i<1000&&mode==='run'&&!fleet[1].launched;i++){fix();advance(.025)}
                        data.push({classic,launched:fleet[1].launched,hidden:document.querySelector('#portDispatch').hidden});
                    }
                    return data;
                });
                assert.deepEqual(compatibility,[{classic:false,launched:true,hidden:true},{classic:true,launched:true,hidden:true}]);
            }
            await context.close();
        }
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>frontend.close(r));}
});
