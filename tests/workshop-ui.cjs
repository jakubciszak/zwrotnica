'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {join}=require('node:path');
const http=require('node:http');
const {chromium}=require('playwright');
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['campaign-map.css','text/css'],['international-map.css','text/css'],['online.css','text/css'],...['i18n.js','levels.js','countries.js','international-locomotives.js','locomotives.js','campaigns.js','international-locomotive-art.js','country-map.js','land.js','art.js','locomotive-art.js','icons.js','online.js','driver.js','driver-art.js','game.js'].map(x=>[x,'application/javascript'])]);
test('Workshop mobile entry, persistent loadout, abilities and online isolation',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(name)){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
        res.end(await readFile(join(__dirname,'..',name)));
    });await new Promise(r=>server.listen(0,'127.0.0.1',r));
    let browser;const errors=[];
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [language,locale] of [['pl','pl-PL'],['en','en-GB']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            await context.addInitScript(()=>{
                if(!localStorage.getItem('switchyard:online:profile:1'))localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-0123456789AB',token:'a'.repeat(64)}));
            });
            const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
            await page.goto('http://127.0.0.1:'+server.address().port+'/?lang='+language+'&country=pl');
            await page.locator('#home:not([hidden])').waitFor();
            await page.evaluate(()=>{for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,'city',stage,3,200);saveCampaignProgress(campaignProgress);showHome()});
            await page.locator('#homeWorkshop').tap();
            assert.match(await page.locator('#modalName').innerText(),language==='pl'?/Warsztat/:/Workshop/);
            for(const id of ['precision','precision','departure','switchman','brake'])await page.locator('[data-buy-upgrade="'+id+'"]').tap();
            assert.equal(await page.evaluate(()=>workshopEquipment(campaignProgress,'classic').length),3);
            assert.equal(await page.locator('[data-equip-upgrade="brake"]').isDisabled(),true);
            await page.locator('[data-equip-upgrade="departure"]').tap();await page.locator('[data-equip-upgrade="brake"]').tap();
            await page.reload();await page.locator('#home:not([hidden])').waitFor();
            assert.deepEqual(await page.evaluate(()=>workshopEquipment(campaignProgress,'classic')),['precision','switchman','brake']);
            // Deterministic two-train puzzle, with the canonical route and real UI controls.
            await page.evaluate(()=>{startClassic(7);reset(7,false,generateLevel(7,seededRandom(23)));});
            const initial=await page.evaluate(()=>{
                const f=fleet[0],entry=[...plan()].find(([i,g])=>l.sw?.[i]&&g.owner===0);
                if(!entry)throw Error('missing switch');const [i,{need}]=entry;
                if(tiles[i]===need)document.querySelector('[data-i="'+i+'"]').click();
                return {i,need,old:tiles[i],left:workshopRemaining('switchman')};
            });
            assert.notEqual(initial.old,initial.need);assert.equal(initial.left,1);
            await page.locator('#workshopToggle').tap();await page.locator('[data-workshop-action="switchman"]').tap();
            assert.deepEqual(await page.evaluate(i=>({tile:tiles[i],left:workshopRemaining('switchman'),hints}),initial.i),{tile:initial.need,left:0,hints:3});
            // Train B can be stopped while A keeps moving; do not corrupt locked tiles.
            const brake=await page.evaluate(()=>{
                function align(){for(let j=0;j<200&&corrections().length;j++)document.querySelector('[data-i="'+corrections()[0][0]+'"]').click()}
                align();document.querySelector('#go').click();
                for(let i=0;i<2000&&mode==='run'&&!(fleet[1].launched&&fleet[1].pos>=0&&!fleet[0].arrived&&!fleet[0].exiting);i++){align();advance(.025)}
                const A=fleet[0],B=fleet[1];
                if(!workshopCanUse('brake',B)||A.arrived||A.exiting)throw Error('no concurrent brake opportunity');
                const before=[A.pos,B.pos],locks=[...occupied].filter(([i,block])=>block.train===1).map(([i])=>i);
                document.querySelector('#workshopToggle').click();
                document.querySelector('[data-workshop-train="1"]').click();
                document.querySelector('[data-workshop-action="brake"]').click();
                advance(.1);const after=[A.pos,B.pos];
                return {before,after,left:workshopRemaining('brake'),paused,locks:locks.every(i=>occupied.get(i)?.train===1),bonus:points().workshop};
            });
            assert.ok(brake.after[0]>brake.before[0]);assert.equal(brake.before[1],brake.after[1]);assert.equal(brake.left,0);assert.equal(brake.paused,false);assert.ok(brake.locks);assert.ok(brake.bonus>=2);
            // Online challenge physics/replay protocol stays unchanged, and practice earns nothing.
            const isolation=await page.evaluate(()=>{
                const gold=workshopBalance(campaignProgress);
                startChallenge({kind:'daily',level:7,seed:23,difficulty:'normal',id:'d:workshop-fixture'});
                const challenge={bonus:points().workshop,rank:workshopRank('precision'),time:limit,expected:timetable(7,'normal').limit,active:activateWorkshop('brake',0)};
                startTraining(7);
                return {challenge,gold,after:workshopBalance(campaignProgress),practiceRank:workshopRank('precision')};
            });
            assert.deepEqual(isolation.challenge,{bonus:0,rank:0,time:isolation.challenge.expected,expected:isolation.challenge.expected,active:false});
            assert.equal(isolation.gold,isolation.after);assert.equal(isolation.practiceRank,0);
            await context.close();
        }
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
