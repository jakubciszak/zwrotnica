'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const {canonical}=require('../online-server/cloud-campaign.cjs');
const api='https://switchyard.srv1201847.hstgr.cloud/api';
const token='a'.repeat(64),profile={token,alias:'Rail-AAAAAAAAAAAA',googleLinked:true,googleSession:true};
test('mobile cloud backup is explicitly enabled, restores campaign across devices, preserves conflicts and blocks child/unknown traffic',{timeout:90000},async()=>{
    const frontend=http.createServer(async(req,res)=>{const f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(f)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()]+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',f)))}catch{res.end()}});
    await new Promise(r=>frontend.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+frontend.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const server={},errors=[];
    async function open({seed,consent=false,restricted=false,guest=false,legacyServer=false}={}){
        const context=await browser.newContext({locale:'en',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});const calls=[];
        await context.addInitScript(({profile,seed,consent,restricted,guest})=>{if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');localStorage.setItem('switchyard:online:profile:1',JSON.stringify(guest?{token:profile.token,alias:profile.alias}:profile));if(consent)localStorage.setItem('switchyard:campaign-cloud:1',JSON.stringify(profile.alias));if(restricted)localStorage.setItem('switchyard:online:restriction:1','true');if(seed)localStorage.setItem('zwrotnica:campaigns:v1',JSON.stringify(seed));},{profile,seed,consent,restricted,guest});
        await context.route(api+'/**',async route=>{
            const req=route.request(),pathname=new URL(req.url()).pathname.slice(4),data=req.postDataJSON();
            const answer=(value,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':url,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'},body:JSON.stringify(value)});
            if(req.method()==='OPTIONS')return answer({});calls.push(pathname);
            assert.equal(req.headers().authorization,'Bearer '+token);
            if(pathname==='/v1/me')return answer({alias:profile.alias,googleLinked:!guest,googleSession:!guest});
            if(pathname==='/v1/daily')return answer({date:'2026-12-01',season:'2026-12',config:{kind:'daily',id:'d:2026-12-01',level:0,seed:1,difficulty:'normal'},rows:[],standings:[]});
            if(pathname==='/v1/duels')return answer({duels:[]});
            if(pathname==='/v1/campaigns'){assert.equal(guest,false);assert.equal(new URL(req.url()).searchParams.get('format'),'4');return answer(legacyServer?{campaigns:server}:{format:4,campaigns:server});}
            if(pathname.startsWith('/v1/campaigns/')){
                assert.equal(guest,false);const country=pathname.split('/').pop();assert.equal(new URL(req.url()).searchParams.get('format'),'4');assert.ok(canonical(country,data.save));assert.equal(data.save.workshopVersion,3);assert.equal(data.save.geometryVersion,2);
                if(data.revision!==(server[country]?.revision||0))return answer({error:'campaign_conflict'},409);
                server[country]={revision:data.revision+1,save:data.save};return answer({revision:data.revision+1});
            }
            throw Error(pathname);
        });
        const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));await page.goto(url);await page.locator('#home:not([hidden])').waitFor();return {context,page,calls};
    }
    async function adult(page,main=true){
        await page.locator(main?'#homeGoogle':'#homeOnline').tap();await page.getByLabel('Day',{exact:true}).fill('10');await page.getByLabel('Month',{exact:true}).fill('4');await page.getByLabel('Year',{exact:true}).fill('1980');await page.getByRole('button',{name:'Continue',exact:true}).tap();await page.getByRole('heading',{name:'Daily challenge'}).waitFor();
    }
    const seed={version:1,locomotiveUnlockVersion:2,retainedLocomotives:[],routes:{city:Array.from({length:3},()=>({stars:3,points:100}))},last:{id:'city',stage:3},skin:'classic',upgrades:[{skin:'classic',id:'precision',rank:1,cost:45,priceVersion:2}],equipment:{classic:['precision']},layoutSeed:729,legacyRouteCounts:{}};
    try{
        const one=await open({seed});assert.deepEqual(one.calls,[]);await adult(one.page);assert.ok(!one.calls.includes('/v1/campaigns'));
        await one.page.getByRole('button',{name:'Enable campaign backup'}).tap();await one.page.getByText('Backup up to date',{exact:true}).first().waitFor();assert.equal(server.pl.save.layoutSeed,729);assert.equal(server.pl.save.upgrades.length,1);
        await one.page.getByRole('button',{name:'Close',exact:true}).tap();
        await one.page.evaluate(()=>{awardCampaign(campaignProgress,'city',3,2,500);saveCampaignProgress(campaignProgress)});
        await one.page.waitForFunction(()=>document.querySelector('#homeGoogleHint').textContent==='Backup up to date');
        // The debounce runs after the save event, even without reopening online.
        for(let i=0;i<30&&server.pl.save.routes.city.length!==4;i++)await new Promise(r=>setTimeout(r,150));
        assert.equal(server.pl.save.routes.city.length,4);await one.context.close();
        const two=await open();assert.deepEqual(two.calls,[]);await adult(two.page);await two.page.getByRole('button',{name:'Enable campaign backup'}).tap();await two.page.getByText('Backup up to date',{exact:true}).first().waitFor();
        assert.equal(await two.page.evaluate(()=>campaignProgress.layoutSeed),729);assert.equal(await two.page.evaluate(()=>campaignTotals(campaignProgress).completed),4);assert.equal(await two.page.evaluate(()=>workshopBalance(campaignProgress)),90);assert.equal(await two.page.evaluate(()=>workshopEquipment(campaignProgress,'pt47').includes('precision')),true);
        await two.page.reload();await two.page.locator('#home:not([hidden])').waitFor();const before=two.calls.length;await two.page.waitForTimeout(1800);assert.equal(two.calls.length,before);
        await adult(two.page);await two.page.getByText('Backup up to date',{exact:true}).first().waitFor();await two.context.close();
        const conflicted=await open({seed:{...seed,layoutSeed:908},consent:true});await adult(conflicted.page);await conflicted.page.getByText('Two different saves: PL').waitFor();assert.equal(server.pl.save.layoutSeed,729);assert.equal(await conflicted.page.evaluate(()=>campaignProgress.layoutSeed),908);
        await conflicted.page.getByRole('button',{name:'Use cloud save'}).tap();await conflicted.page.getByRole('button',{name:'Restore local recovery copy PL #1'}).waitFor();assert.equal(await conflicted.page.evaluate(()=>campaignProgress.layoutSeed),729);assert.equal(await conflicted.page.evaluate(()=>JSON.parse(localStorage.getItem('switchyard:campaign-cloud-recovery:1:Rail-AAAAAAAAAAAA:pl'))[0].layoutSeed),908);await conflicted.context.close();
        const restricted=await open({consent:true,restricted:true});assert.equal(await restricted.page.locator('#homeGoogle').isHidden(),true);await restricted.page.locator('#homeOnline').tap();await restricted.page.getByRole('heading',{name:'Play without an account'}).waitFor();assert.deepEqual(restricted.calls,[]);await restricted.context.close();
        const guest=await open({consent:true,guest:true});await adult(guest.page,false);assert.ok(!guest.calls.includes('/v1/campaigns'));await guest.context.close();
        const legacy=await open({seed,consent:true,legacyServer:true});await adult(legacy.page);await legacy.page.getByText('Update the app or server to sync your campaign',{exact:false}).first().waitFor();assert.ok(!legacy.calls.includes('/v1/campaigns/pl'));await legacy.context.close();
        assert.deepEqual(errors,[]);
    }finally{await browser.close();await new Promise(r=>frontend.close(r));}
});
