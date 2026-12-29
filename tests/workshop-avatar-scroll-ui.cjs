'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');

test('Mobile workshop purchases keep the chosen row visible and both avatars stay pinned while customizing',{timeout:90000},async()=>{
    const root=path.join(__dirname,'..');
    const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.webp':'image/webp'};
    const server=http.createServer(async(req,res)=>{
        const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!/^[a-z0-9.-]+$/.test(file)||!mime[path.extname(file)]){res.writeHead(404);res.end();return}
        try{res.setHeader('content-type',mime[path.extname(file)]);res.end(await fs.readFile(path.join(root,file)))}
        catch{res.writeHead(404);res.end()}
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url='http://127.0.0.1:'+server.address().port;
    let browser;
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        for(const [language,locale] of [['pl','pl-PL'],['en','en-GB']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
            await context.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
            await context.addInitScript(()=>localStorage.setItem('zwrotnica:country:v1','pl'));
            const page=await context.newPage(),errors=[];
            page.on('pageerror',error=>errors.push(String(error)));
            await page.goto(url+'/?lang='+language+'&country=pl');
            await page.locator('#home:not([hidden])').waitFor();
            await page.evaluate(()=>{
                for(const id of ['city','mountain','port'])for(let stage=0;stage<8;stage++)awardCampaign(campaignProgress,id,stage,3,200);
                saveCampaignProgress(campaignProgress);showHome();
            });
            await page.locator('#homeWorkshop').tap();
            const upgrade=page.locator('[data-buy-upgrade=undo]');
            const arrange=()=>upgrade.evaluate(button=>{
                const dialog=button.closest('dialog'),heading=dialog.querySelector('.modal-heading');
                dialog.scrollTop+=button.getBoundingClientRect().top-heading.getBoundingClientRect().bottom-280;
                return {y:button.getBoundingClientRect().top,scroll:dialog.scrollTop};
            });
            const startBalance=await page.evaluate(()=>workshopBalance(campaignProgress));
            for(const [rank,cost] of [[1,45],[2,90],[3,150]]){
                const before=await arrange();
                assert.ok(before.scroll>200,'test must buy far below fold');
                await upgrade.tap();
                const feedback=upgrade.locator('..').locator('.workshop-purchase-success');
                assert.match(await feedback.innerText(),language==='pl'?/Ulepszenie kupione!/:/Upgrade purchased!/);
                const after=await upgrade.evaluate(button=>{
                    const dialog=button.closest('dialog'),heading=dialog.querySelector('.modal-heading').getBoundingClientRect();
                    const r=button.getBoundingClientRect(),notice=button.parentElement.querySelector('.workshop-purchase-success'),n=notice.getBoundingClientRect();
                    return {y:r.top,scroll:dialog.scrollTop,visible:n.top>=heading.bottom&&r.bottom<=dialog.getBoundingClientRect().bottom,
                        focused:document.activeElement===notice,rank:workshopRanks(campaignProgress,campaignProgress.skin).undo,balance:workshopBalance(campaignProgress)};
                });
                assert.ok(after.scroll>200&&after.visible&&after.focused,JSON.stringify(after));
                assert.ok(Math.abs(after.y-before.y)<=8,JSON.stringify({before,after}));
                assert.equal(after.rank,rank);
                assert.equal(after.balance,startBalance-[45,135,285][rank-1]);
                if(rank===3)assert.ok(await upgrade.isDisabled());
            }
            // A rejected write stays beside the attempted purchase; it cannot show a success or debit the save.
            const balance=await page.evaluate(()=>workshopBalance(campaignProgress));
            await page.evaluate(()=>{
                const set=Storage.prototype.setItem;
                window.restoreStorage=()=>{Storage.prototype.setItem=set;delete window.restoreStorage};
                Storage.prototype.setItem=function(key,value){if(key===campaignStorageKey())throw new Error('test rejected save');return set.call(this,key,value)};
            });
            const rejected=page.locator('[data-buy-upgrade=shield]');
            await rejected.scrollIntoViewIfNeeded();await rejected.tap();
            assert.ok(await rejected.locator('..').locator('.workshop-purchase-error').isVisible());
            assert.equal(await page.evaluate(()=>workshopBalance(campaignProgress)),balance);
            await page.evaluate(()=>window.restoreStorage());
            assert.ok(await page.locator('#modal').evaluate(d=>d.scrollTop>200));
            await page.locator('#close').tap();
            // The identical editor is used for driver and tourist profiles.
            for(const tourist of [false,true]){
                if(tourist)await page.locator('#homeTourist').tap();
                await page.locator('#homeDriver').tap();
                const preview=page.locator('#driverPreview'),editor=page.locator('.driver-editor');
                const geometry=()=>preview.evaluate(c=>{
                    const r=c.getBoundingClientRect(),d=c.closest('dialog').getBoundingClientRect(),e=document.querySelector('.driver-editor').getBoundingClientRect();
                    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                    return {top:r.top,bottom:r.bottom,visible:r.top>=d.top&&r.bottom<=d.bottom&&r.bottom<=e.top&&c.closest('.driver-hero').contains(hit),scroll:document.querySelector('.driver-editor').scrollTop};
                });
                const initial=await geometry();
                assert.ok(initial.visible,JSON.stringify(initial));
                const old=await preview.evaluate(c=>c.toDataURL());
                await editor.evaluate(e=>e.scrollTop=e.scrollHeight);
                const scrolled=await geometry();
                assert.ok(scrolled.visible&&scrolled.scroll>200,JSON.stringify(scrolled));
                assert.equal(Math.round(scrolled.top),Math.round(initial.top));
                await page.locator('[data-uniform='+ (tourist?'tourist-hoodie':'pl-steam') +']').tap();
                assert.notEqual(await preview.evaluate(c=>c.toDataURL()),old);
                assert.ok((await geometry()).visible);
                // Landscape keeps the compact portrait above the independently scrollable pane.
                await page.setViewportSize({width:873,height:393});
                await editor.evaluate(e=>e.scrollTop=e.scrollHeight);
                const landscape=await geometry();
                assert.ok(landscape.visible&&landscape.scroll>200,JSON.stringify(landscape));
                await page.locator('#close').tap();
                await page.setViewportSize({width:393,height:873});
            }
            assert.deepEqual(errors,[]);
            await context.close();
        }
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
