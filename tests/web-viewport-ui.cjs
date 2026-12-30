'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const base=path.join(__dirname,'..');
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.webp':'image/webp'};
async function response(url){
    const name=new URL(url,'http://localhost').pathname.split('/').pop()||'index.html';
    if(!/^[a-z0-9._-]+$/.test(name)||!types[path.extname(name)])return null;
    try{return {contentType:types[path.extname(name)],body:await fs.readFile(path.join(base,name))}}
    catch{return null}
}
async function initialize(context,page){
    await context.addInitScript(()=>{localStorage.setItem('zwrotnica:tutorial:v1','done');localStorage.setItem('zwrotnica:country:v1','pl')});
    await experiencedMechanics(page);
}
async function geometry(page,wide){
    await page.waitForFunction(isWide=>{
        const app=document.querySelector('main'),frame=document.querySelector('#webBoardFrame');
        const grid=document.querySelector('#grid').getBoundingClientRect();
        return app.classList.contains('web-wide')===isWide&&(!frame||frame.clientWidth>0)&&grid.width>0&&grid.height>0;
    },wide);
    // Allow frame reflow (and its ResizeObserver) to finish after orientation.
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    return page.evaluate(()=>{
        const rect=s=>{const el=document.querySelector(s),r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height,shown:r.width>0&&r.height>0}};
        const inside=r=>r.x>=-1&&r.y>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
        const hittable=s=>{const el=document.querySelector(s),r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
        const grid=rect('#grid'),frame=rect('#webBoardFrame'),cell=rect('#grid button'),hud=rect('#hud'),go=rect('#go');
        const sidebar=document.querySelector('#webGameSidebar')?rect('#webGameSidebar'):null;
        return {grid,frame,cell,hud,go,sidebar,
            fits:[grid,go,hud,rect('#gameHome')].every(inside),
            gridInsideFrame:grid.x>=frame.x-.1&&grid.right<=frame.right+.1&&grid.y>=frame.y-.1&&grid.bottom<=frame.bottom+.1,
            controlsHittable:['#gameHome','#go','#retry','#levels'].every(hittable),
            square:Math.abs(cell.height-cell.width)<.2,
            moveFocus:document.activeElement?.dataset?.i||null};
    });
}
test('Browser scales the real game and menu to laptop, full HD, ultrawide and rotated mobile; native keeps its original structure',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const file=await response(req.url);if(file){res.setHeader('content-type',file.contentType);res.end(file.body)}else{res.writeHead(404);res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const url='http://127.0.0.1:'+server.address().port;
    let browser;
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        const desktop=await browser.newContext({locale:'en-GB',viewport:{width:1366,height:768},reducedMotion:'reduce'}),page=await desktop.newPage();
        const errors=[];page.on('pageerror',err=>errors.push(String(err)));
        await initialize(desktop,page);await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
        await page.goto(url);await page.locator('#home:not([hidden])').waitFor();
        const home=await page.locator('.home-shell').boundingBox(),hero=await page.locator('.home-hero').boundingBox(),hub=await page.locator('.home-hub').boundingBox();
        assert.ok(home.width>=1000&&hero.x<hub.x&&hero.width>420,JSON.stringify({home,hero,hub}));
        await page.locator('#homeProfile').click();
        assert.ok((await page.locator('#modal').boundingBox()).width>=640);
        await page.locator('#close').click();
        await page.locator('#homePlay').click();await page.locator('#grid button').first().waitFor();
        let laptop,fullHD,ultrawide;
        for(const [width,height,wide] of [[1100,800,false],[1366,768,true],[1920,1080,true],[3440,1440,true],[5120,1440,true],[1400,900,false]]){
            await page.setViewportSize({width,height});
            const data=await geometry(page,wide);
            assert.ok(data.fits&&data.square&&data.gridInsideFrame&&data.controlsHittable,JSON.stringify({width,height,data}));
            if(wide)assert.ok(data.sidebar.shown&&data.grid.right<data.sidebar.x&&data.hud.x>=data.sidebar.x,JSON.stringify(data));
            if(width===1100)laptop=data.cell.width;
            if(width===1920)fullHD=data.cell.width;
            if(width===3440)ultrawide=data.cell.width;
        }
        assert.ok(fullHD>laptop&&ultrawide>fullHD,JSON.stringify({laptop,fullHD,ultrawide}));
        // Reflow while a particular track is focused, then use real mouse
        // controls on it. Geometry must not alter track indices or movement.
        const index=await page.evaluate(()=>tiles.findIndex((v,i)=>v>=0&&v<4&&!document.querySelector('[data-i="'+i+'"]')?.disabled));
        let tile=page.locator('[data-i="'+index+'"]');await tile.focus();
        const before=await page.evaluate(i=>({tile:tiles[i],moves}),index);
        await page.setViewportSize({width:1920,height:1080});const resized=await geometry(page,true);
        assert.equal(resized.moveFocus,String(index));
        await tile.click();assert.equal(await page.evaluate(i=>tiles[i],index),(before.tile+1)%4);
        await tile.click({button:'right'});assert.equal(await page.evaluate(i=>tiles[i],index),before.tile);
        assert.equal(await page.evaluate(()=>moves),before.moves+2);
        // Long, dense routes stay within the browser even after a portrait
        // window resize (not only the starter route or title screen).
        await page.evaluate(()=>startTraining(19));
        await page.locator('#grid button').first().waitFor();
        for(const [width,height,wide] of [[1920,1080,true],[3440,1440,true],[393,873,false],[873,393,false]]){
            await page.setViewportSize({width,height});
            const data=await geometry(page,wide);
            assert.ok(data.fits&&data.square&&data.gridInsideFrame&&data.controlsHittable,JSON.stringify({width,height,data}));
            assert.ok(data.frame.height>0&&data.cell.height>=18, JSON.stringify(data));
        }
        await desktop.close();
        // True touch events in a mobile browser remain independent of the
        // WebView branch: same square tiles and short/long tap behavior.
        const mobile=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'}),phone=await mobile.newPage();
        phone.on('pageerror',err=>errors.push(String(err)));await initialize(mobile,phone);await phone.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
        await phone.goto(url);await phone.locator('#homePlay').tap();await phone.locator('#grid button').first().waitFor();
        for(const [width,height] of [[320,720],[393,873],[873,393],[640,360]]){
            await phone.setViewportSize({width,height});
            const data=await geometry(phone,false);
            assert.ok(data.fits&&data.square&&data.gridInsideFrame&&data.controlsHittable,JSON.stringify({width,height,data}));
            assert.ok(data.go.height>=44);
        }
        await phone.setViewportSize({width:393,height:873});await geometry(phone,false);
        const i=await phone.evaluate(()=>tiles.findIndex((v,i)=>v>=0&&v<4&&!document.querySelector('[data-i="'+i+'"]')?.disabled)),old=await phone.evaluate(i=>tiles[i],i);
        await phone.locator('[data-i="'+i+'"]').tap();assert.equal(await phone.evaluate(i=>tiles[i],i),(old+1)%4);
        await mobile.close();
        // Load the same asset entry point under the actual Android app origin.
        // No real native services, app install, or production network needed.
        const native=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),app=await native.newPage();
        app.on('pageerror',err=>errors.push(String(err)));await initialize(native,app);
        await app.route('https://appassets.androidplatform.net/**',async route=>{
            const file=await response(route.request().url());await route.fulfill(file?{status:200,...file}:{status:404});
        });
        await app.goto('https://appassets.androidplatform.net/assets/index.html');
        await app.locator('#homePlay').tap();await app.locator('#grid button').first().waitFor();
        assert.equal(await app.locator('html').evaluate(el=>el.classList.contains('web-responsive')),false);
        for(const [width,height] of [[393,873],[873,393],[1920,1080]]){
            await app.setViewportSize({width,height});
            await app.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
            assert.equal(await app.locator('#webBoardFrame').count(),0);
            assert.equal(await app.locator('#webGameSidebar').count(),0);
            assert.equal(await app.locator('#view').evaluate(el=>el.parentElement.tagName),'MAIN');
            assert.equal(await app.locator('#hud').evaluate(el=>el.parentElement.tagName),'MAIN');
        }
        await native.close();
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
