'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const root=path.join(__dirname,'..');
test('Playable first departure uses real board, short/long touch, manual train, no progress, keyboard and safe replay',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const locale of ['pl-PL','en-GB']){
      const context=await browser.newContext({locale,viewport:{width:320,height:700},isMobile:true,hasTouch:true,deviceScaleFactor:2});
      const page=await context.newPage();await experiencedMechanics(page);const external=[];
      page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>{if(r.request().url().startsWith(url))return r.continue();external.push(r.request().url());return r.abort()});
      await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
      const before=await page.evaluate(()=>({normal:JSON.stringify(campaignProgress),tourist:JSON.stringify(touristProgress),stars:JSON.stringify(stamps),records:JSON.stringify(records)}));
      await page.locator('#homePlay').tap();await page.locator('#tutorialGuide').waitFor();
      assert.equal(await page.locator('#modal').evaluate(d=>d.open),false);
      assert.equal(await page.locator('#hud').isHidden(),true);
      assert.equal(await page.locator('#go').isDisabled(),true);
      assert.equal(await page.locator('#grid button').count(),7);
      assert.match(await page.locator('#tutorialHint').innerText(),locale==='pl-PL'?/Pociąg A.*stacji A/:/Train A.*station A/);
      const start=await page.evaluate(()=>{const original=JSON.stringify(tiles),position=fleet[0].pos;advance(120);return {mode,original,position,after:fleet[0].pos,limit,remaining,practice};});
      assert.equal(start.mode,'ready');assert.equal(start.after,start.position);assert.equal(start.limit,0);assert.equal(start.remaining,0);assert.equal(start.practice,true);
      // A regular track is not accepted as the destination.
      await page.evaluate(()=>rotate(7,1));assert.equal(await page.evaluate(()=>onboarding.step),0);
      assert.equal(await page.locator('#grid button:enabled').count(),1);
      const target=()=>page.locator('#grid .tutorial-target');
      async function reachability(){
          return page.evaluate(()=>{const c=document.querySelector('#grid .tutorial-target'),r=c.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),skip=document.querySelector('#tutorialSkip').getBoundingClientRect();
            return {ok:r.width>=38&&r.height>=38&&r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1&&at===c&&skip.top>=0&&skip.bottom<=innerHeight+1,rect:r.toJSON(),skip:skip.toJSON(),hit:at?.outerHTML.slice(0,200),width:innerWidth,height:innerHeight};});
      }
      if(process.env.ONBOARDING_SCREEN&&locale==='pl-PL')await page.screenshot({path:process.env.ONBOARDING_SCREEN});
      {const reach=await reachability();assert.ok(reach.ok,JSON.stringify(reach));}
      await target().tap();assert.equal(await page.evaluate(()=>onboarding.step),1);
      assert.equal(await page.evaluate(()=>JSON.stringify(tiles)),start.original);
      await target().tap();assert.equal(await page.evaluate(()=>tiles[7]),5);assert.equal(await page.evaluate(()=>onboarding.step),2);
      assert.match(await page.locator('#tutorialHint').innerText(),locale==='pl-PL'?/Przytrzymaj/:/Hold/);
      if(process.env.ONBOARDING_SCREEN&&locale==='pl-PL')await page.screenshot({path:process.env.ONBOARDING_SCREEN});
      // Wrong short tap cannot skip the actual direction lesson.
      await target().tap();assert.equal(await page.evaluate(()=>onboarding.step),2);assert.equal(await page.evaluate(()=>tiles[8]),3);
      assert.match(await page.locator('#tutorialHint').innerText(),locale==='pl-PL'?/Przytrzymaj tor dłużej/:/Hold the track longer/);
      await page.setViewportSize({width:873,height:393});await page.waitForFunction(()=>innerWidth===873&&!portrait);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      {const reach=await reachability();assert.ok(reach.ok,JSON.stringify(reach));}
      if(process.env.ONBOARDING_LANDSCAPE&&locale==='pl-PL')await page.screenshot({path:process.env.ONBOARDING_LANDSCAPE});
      const cdp=await context.newCDPSession(page),box=await target().boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await page.waitForTimeout(510);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await cdp.detach();
      assert.equal(await page.evaluate(()=>onboarding.step),3);assert.equal(await page.evaluate(()=>tiles[8]),2);
      await target().tap();assert.equal(await page.evaluate(()=>tiles[14]),0);assert.equal(await page.evaluate(()=>solved()),true);
      assert.equal(await page.locator('#go').isEnabled(),true);
      await page.locator('#go').tap();assert.equal(await page.evaluate(()=>mode),'run');assert.equal(await page.locator('#tutorialStart').isHidden(),true);
      const arrived=await page.evaluate(()=>{for(let i=0;i<1000&&mode==='run';i++)advance(.025);return {mode,arrived:fleet[0].arrived,passed:[...fleet[0].passed],normal:JSON.stringify(campaignProgress),tourist:JSON.stringify(touristProgress),stars:JSON.stringify(stamps),records:JSON.stringify(records)}});
      assert.equal(arrived.mode,'won');assert.equal(arrived.arrived,true);assert.deepEqual(arrived.passed,[6,7,8,14,15,16,17]);
      for(const field of ['normal','tourist','stars','records'])assert.equal(arrived[field],before[field]);
      assert.match(await page.locator('#tutorialHint').innerText(),locale==='pl-PL'?/Udało się/:/You did it/);
      assert.equal(await page.locator('#tutorialStart').isVisible(),true);assert.equal(await page.evaluate(()=>localStorage.getItem('zwrotnica:tutorial:v1')),'done');
      if(process.env.ONBOARDING_DONE&&locale==='pl-PL')await page.screenshot({path:process.env.ONBOARDING_DONE});
      await page.locator('#tutorialStart').tap();assert.equal(await page.evaluate(()=>onboarding),null);
      // A later manual replay preserves the exact dormant game in the menu.
      await page.evaluate(()=>{startClassic(0);rotate(corrections()[0][0],1);showHome()});
      const savedRun=await page.evaluate(()=>({mode,tiles:[...tiles],remaining,moves,level,campaignId,normal:JSON.stringify(campaignProgress)}));
      await page.locator('#homeTutorial').tap();await target().tap();await page.locator('#tutorialSkip').tap();
      assert.equal(await page.locator('#home').isVisible(),true);
      const restored=await page.evaluate(()=>({mode,tiles:[...tiles],remaining,moves,level,campaignId,normal:JSON.stringify(campaignProgress)}));assert.deepEqual(restored,savedRun);
      await page.reload();await page.locator('#home:not([hidden])').waitFor();await page.locator('#homePlay').tap();
      assert.equal(await page.evaluate(()=>onboarding),null);assert.deepEqual(external,[]);
      await context.close();
    }
    // Desktop keyboard and right-click are the same actual rotation command.
    const desk=await browser.newPage({locale:'en',viewport:{width:1100,height:800},reducedMotion:'reduce'});await experiencedMechanics(desk);
    await desk.goto(url);await desk.locator('#home:not([hidden])').waitFor();await desk.locator('#homeTutorial').click();
    let target=()=>desk.locator('#grid .tutorial-target');
    await target().press('Enter');await target().press('Enter');
    assert.match(await desk.locator('#tutorialKeyboard').innerText(),/Shift\+Enter/);
    await target().press('Shift+Enter');await target().press('Enter');
    assert.equal(await desk.locator('#go').isEnabled(),true);
    await desk.locator('#go').press('Enter');await desk.evaluate(()=>{for(let i=0;i<1000&&mode==='run';i++)advance(.025)});await desk.locator('#tutorialStart').click();
    assert.equal(await desk.locator('#home').isVisible(),true);
    await desk.locator('#homeTutorial').click();await target().click();await target().click();await target().click({button:'right'});assert.equal(await desk.evaluate(()=>onboarding.step),3);
    await desk.keyboard.press('Escape');assert.equal(await desk.locator('#home').isVisible(),true);
    await desk.close();assert.deepEqual(errors,[]);
    }finally{await browser.close();await new Promise(r=>server.close(r));}
});
