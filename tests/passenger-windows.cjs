'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
test('Passenger doors must open and close during green windows, errors recover safely, Tourist has no timing penalty; actual PL/EN mobile UI',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9.-]+\.(js|css|html)$/.test(f)){res.writeHead(404);res.end();return}try{res.setHeader('content-type',f.endsWith('.html')?'text/html':f.endsWith('.css')?'text/css':'application/javascript');res.end(await fs.readFile(path.join(root,f)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const locale of ['pl-PL','en-GB']){
      const page=await browser.newPage({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
      await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
      await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
      const outputs=await page.evaluate(()=>{
        selectCampaignCountry('pl');campaignProgress=createCampaignProgress(null);campaignProgress.layoutSeed=1323;
        for(let i=0;i<8;i++)awardCampaign(campaignProgress,'city',i,3,200);
        for(let i=0;i<3;i++)awardCampaign(campaignProgress,'mountain',i,3,200);
        for(let i=0;i<3;i++)awardTourist(touristProgress,'mountain',i,3,200);
        function fix(){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1)}
        function step(){fix();const next=nextPortDispatch();if(next&&fleet[next.id-1].arrived&&portDispatchStatus(next).ready)manualDispatch();advance(.025)}
        function until(predicate){for(let i=0;i<24000&&mode==='run'&&!predicate();i++)step();if(!predicate())throw Error('not reached '+mode+' '+issue+' '+operation.phase)}
        function scenario(kind,diff='normal'){
          difficulty=diff;startCampaign('mountain',3);
          fix();depart();until(()=>operation.phase==='waiting');
          const start=elapsed,openFrom=operation.openFrom,openUntil=operation.openUntil,f=fleet[operation.train],pos=f.pos;
          const panel=document.querySelector('#operationBar'),button=document.querySelector('#operationAction'),text=document.querySelector('#operationState');
          const waiting={window:panel.dataset.doorWindow,enabled:!button.disabled,text:text.textContent};
          let invalidOpen=false,invalidClose=false,freeze=false;
          if(kind==='early-open'){button.click();invalidOpen=operation.phase==='waiting'&&operation.penalty;}
          if(kind==='late-open'||kind==='tourist')until(()=>elapsed>openUntil+1);
          else until(()=>elapsed+1e-8>=openFrom);
          const retainedBefore=pos===f.pos&&occupied.get(operation.tile)?.train===f.id;
          const open={window:panel.dataset.doorWindow,text:text.textContent};
          // Global pause does not consume any window, even while train is held.
          const prev=elapsed;paused=true;syncPlayback();advance(30);freeze=elapsed===prev&&button.disabled;paused=false;syncPlayback();
          button.click();if(operation.phase!=='working')throw Error('door open failed');
          const boarding={window:panel.dataset.doorWindow,text:text.textContent,enabled:!button.disabled};
          if(kind==='early-close'||kind==='tourist'){const released=operationAction();invalidClose=!released&&operation.phase==='working'&&f.pos===pos;}
          until(()=>operation.phase==='ready');
          const window=operation.closeUntil-operation.deadline;
          if(kind==='late-close'||kind==='tourist')until(()=>elapsed>operation.closeUntil+1);
          const close={window:panel.dataset.doorWindow,text:text.textContent,enabled:!button.disabled};
          const retainedAfter=pos===f.pos&&occupied.get(operation.tile)?.train===f.id;
          button.click();if(operation.phase!=='done')throw Error('door close failed');
          until(()=>mode==='won'||mode==='lost');
          const outcome={mode,issue,bonus:points().operation,penalty:operation.penalty,reasons:operation.passengerIssues||[],retainedBefore,retainedAfter,invalidOpen,invalidClose,freeze,waiting,open,boarding,close,settle:openFrom-start,openWindow:openUntil-openFrom,closeWindow:window};
          // The result text must be station-specific, not crossing advice.
          result();outcome.text=document.querySelector('#content').textContent;
          return outcome;
        }
        const correct=scenario('correct'),earlyOpen=scenario('early-open'),lateOpen=scenario('late-open'),earlyClose=scenario('early-close'),lateClose=scenario('late-close'),easy=scenario('correct','easy'),hard=scenario('correct','hard'),tourist=scenario('tourist','tourist');
        return {correct,earlyOpen,lateOpen,earlyClose,lateClose,easy,hard,tourist};
      });
      for(const result of Object.values(outputs)){assert.equal(result.mode,'won',JSON.stringify(result));assert.ok(result.retainedBefore&&result.retainedAfter&&result.freeze,JSON.stringify(result));}
      const {correct,earlyOpen,lateOpen,earlyClose,lateClose,easy,hard,tourist}=outputs;
      assert.equal(correct.waiting.window,'wait');assert.equal(correct.open.window,'now');assert.equal(correct.boarding.window,'boarding');assert.equal(correct.close.window,'now');assert.equal(correct.bonus,100);assert.equal(correct.penalty,false);
      assert.match(correct.waiting.text,locale==='pl-PL'?/Poczekaj na sygnał/:/Wait for the opening signal/);
      assert.match(correct.open.text,locale==='pl-PL'?/Otwórz teraz/:/Open now/);assert.match(correct.close.text,locale==='pl-PL'?/zamknij teraz/:/close now/);
      for(const [result,reason] of [[earlyOpen,'early-open'],[lateOpen,'late-open'],[earlyClose,'early-close'],[lateClose,'late-close']]){
        assert.equal(result.penalty,true);assert.equal(result.bonus,0);assert.deepEqual(result.reasons,[reason]);assert.match(result.text,locale==='pl-PL'?/Postój pasażerski bez premii/:/Passenger stop: 100-point bonus missed/);assert.doesNotMatch(result.text,locale==='pl-PL'?/zamknij rogatki/:/close the gates/);
      }
      assert.equal(earlyOpen.invalidOpen,true);assert.equal(earlyClose.invalidClose,true);assert.equal(lateOpen.open.window,'late');assert.equal(lateClose.close.window,'late');
      assert.ok(Math.abs(correct.settle-1)<1e-6);assert.ok(Math.abs(easy.openWindow-6)<1e-6&&Math.abs(correct.openWindow-5)<1e-6&&Math.abs(hard.openWindow-4)<1e-6);
      assert.ok(Math.abs(easy.closeWindow-6)<1e-6&&Math.abs(hard.closeWindow-4)<1e-6);
      assert.equal(tourist.waiting.window,'now');assert.equal(tourist.open.window,'now');assert.equal(tourist.close.window,'now');assert.equal(tourist.boarding.enabled,false);assert.equal(tourist.invalidClose,true);assert.equal(tourist.bonus,100);assert.equal(tourist.penalty,false);
      // Actual handset and landscape controls remain reachable during boarding.
      await page.evaluate(()=>{difficulty='normal';startCampaign('mountain',3);for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1);depart();for(let i=0;i<10000&&operation.phase!=='waiting';i++){for(let n=0;n<250&&corrections().length;n++)rotate(corrections()[0][0],1);advance(.025);}});
      for(const size of [{width:320,height:700},{width:873,height:393},{width:393,height:873}]){await page.setViewportSize(size);await page.waitForFunction(()=>{const r=document.querySelector('#operationAction').getBoundingClientRect();return r.width>=38&&r.height>=34&&r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1});}
      await page.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
