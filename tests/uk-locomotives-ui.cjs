'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const ids=['gb-castle','gb-terrier','gb-class08','gb-class91'];
test('extended UK locomotive rewards, gallery, workshop, selection and steam rendering in PL/EN',{timeout:90000},async()=>{
    const root=path.join(__dirname,'..');
    const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp'};
    const server=http.createServer(async(req,res)=>{
        const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'index.html';
        if(!/^[a-zA-Z0-9._-]+$/.test(file)||!mime[path.extname(file)]){res.writeHead(404);res.end();return}
        try{res.setHeader('content-type',mime[path.extname(file)]);res.end(await fs.readFile(path.join(root,file)))}catch{res.writeHead(404);res.end()}
    });
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const lang of ['en','pl']){
        const context=await browser.newContext({locale:'en-GB',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
        const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
        await page.goto(url+'/?lang='+lang);await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.locator('#homeCollection').textContent(),'0/15');
        const art=await page.evaluate(ids=>ids.map(id=>{
            const c=internationalTrainSprite(id);return [c.toDataURL(),trainSprite(0,0,id).toDataURL(),internationalTrainSprite(id,1).toDataURL(),engineHasSteam(id)];
        }),ids);
        assert.equal(new Set(art.map(v=>v[0])).size,4);
        for(const [a,b,c] of art){assert.equal(a,b);assert.notEqual(a,c)}
        assert.deepEqual(art.map(v=>v[3]),[true,true,false,false]);
        const actual=await page.evaluate(ids=>{
            const p=createCampaignProgress(null),unlocks=[],oldCounts=[];
            for(let n=1;n<=88;n++){
                const {id,stage}=campaignResume(p),reward=awardCampaign(p,id,stage,3,200);
                if(!reward)throw Error('missing route '+n);
                const fresh=reward.unlocks.filter(k=>ids.includes(k));
                if(fresh.length)unlocks.push([n,...fresh]);
                if(n===24){p.skin='gb-class88';const restored=createCampaignProgress(JSON.parse(JSON.stringify(p)));oldCounts.push(collectionCount(restored),restored.skin,workshopBalance(restored)===workshopBalance(p));}
                if(awardCampaign(p,id,stage,3,200).unlocks.length)throw Error('replay reward');
            }
            campaignProgress=p;saveCampaignProgress(p);showHome();
            return {unlocks,oldCounts,total:campaignTotals(p).total};
        },ids);
        assert.equal(actual.total,88);assert.deepEqual(actual.oldCounts,[11,'gb-class88',true]);
        assert.deepEqual(actual.unlocks,[[32,ids[0]],[48,ids[1]],[64,ids[2]],[88,ids[3]]]);
        await page.locator('#homeProfile').tap();
        assert.equal(await page.locator('.collection-card.unlocked').count(),15);
        for(const id of ids){
            await page.locator('[data-model="'+id+'"]').tap();
            assert.ok(await page.locator('.technical-specs').isVisible());
            await page.locator('#equip-model').tap();
            assert.equal(await page.evaluate(()=>campaignProgress.skin),id);
            if(id===ids.at(-1)){
                await page.locator('[data-model=gb-class91]').tap();
                if(process.env.UK_ART_SCREENSHOTS)await page.screenshot({path:process.env.UK_ART_SCREENSHOTS+'-electra-'+lang+'.png'});
                await page.locator('#detail-workshop').tap();
                assert.equal(await page.locator('#workshop-current').getAttribute('data-model'),id);
                if(process.env.UK_ART_SCREENSHOTS)await page.screenshot({path:process.env.UK_ART_SCREENSHOTS+'-workshop-'+lang+'.png'});
                break;
            }
        }
        await page.reload();await page.locator('#home:not([hidden])').waitFor();
        assert.equal(await page.evaluate(()=>campaignProgress.skin),'gb-class91');
        assert.equal(await page.locator('.home-engine').evaluate(el=>el.classList.contains('no-steam')),true);
        if(process.env.UK_ART_SCREENSHOTS)await page.screenshot({path:process.env.UK_ART_SCREENSHOTS+'-home-'+lang+'.png'});
        await context.close();
    }assert.deepEqual(errors,[])}finally{await browser.close();await new Promise(r=>server.close(r))}
});
