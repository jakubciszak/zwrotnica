'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {regionPostcards,postcardLimits,postcardRevisionPayload,postcardWebpOK}=require('../country-map.js');
const {digest}=require('../online-server/public-postcards.cjs');
const repo=path.join(__dirname,'..'),origin='https://jakubciszak.github.io',entry=origin+'/zwrotnica/',api='https://switchyard.srv1201847.hstgr.cloud/api/v1/postcards/';
function makeRevision(regions,assets){
    const manifest={schema:1,revision:'',regions,assets};manifest.revision=digest(postcardRevisionPayload(manifest));return manifest;
}
test('Mobile campaign postcards take verified bilingual content updates without rebuilding, retain last whole offline copy',{timeout:90000},async()=>{
    const regions=structuredClone(regionPostcards),assets={},images=new Map();
    for(const country of Object.values(regions))for(const region of Object.values(country))for(const [scene] of region.places){
        const bytes=await fs.readFile(path.join(repo,'postcard-'+scene+'.webp')),sha=digest(bytes);
        assets[scene]={sha256:sha,size:bytes.length};images.set(sha,bytes);
    }
    const a=makeRevision(regions,assets);
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{
        for(const locale of ['pl-PL','en-GB']){
            const targetOrigin=locale==='pl-PL'?origin:'https://appassets.androidplatform.net';
            const targetEntry=targetOrigin+(locale==='pl-PL'?'/zwrotnica/':'/assets/');
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
            await context.addCookies([{name:'fixture_only',value:'not-sent',url:'https://switchyard.srv1201847.hstgr.cloud/'}]);
            const page=await context.newPage();page.on('pageerror',err=>errors.push(String(err)));
            // Real app entrypoint and production origin, intercepted locally; all
            // network responses are fixtures and no production is contacted.
            let manifest=a,offline=false,forceMissing=null,rawManifest=null,contentRequests=[];
            await page.route('**/*',async route=>{
                const url=new URL(route.request().url());
                if(url.href.startsWith(api)){
                    const headers=await route.request().allHeaders();
                    assert.equal(route.request().method(),'GET');assert.equal(url.search,'');
                    for(const k of ['authorization','cookie','referer'])assert.equal(headers[k],undefined,k);
                    contentRequests.push(url.pathname);
                    if(offline)return route.abort();
                    const cors={'access-control-allow-origin':targetOrigin};
                    if(url.href===api+'manifest')return route.fulfill({status:200,contentType:'application/json',headers:cors,body:rawManifest??JSON.stringify(manifest)});
                    const sha=url.pathname.match(/\/assets\/([0-9a-f]{64})\.webp$/)?.[1];
                    if(!sha||!images.has(sha)||sha===forceMissing)return route.fulfill({status:404,headers:cors,body:'not found'});
                    return route.fulfill({status:200,contentType:'image/webp',headers:cors,body:images.get(sha)});
                }
                if(url.href.startsWith(targetEntry)){
                    const f=url.pathname.slice(new URL(targetEntry).pathname.length)||'index.html';
                    if(!/^[a-z0-9-]+\.(?:html|css|js|webp)$/.test(f))return route.abort();
                    try{return route.fulfill({status:200,contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').at(-1)],body:await fs.readFile(path.join(repo,f))});}catch{return route.abort();}
                }
                return route.abort();
            });
            await page.goto(targetEntry+(locale==='pl-PL'?'':'index.html'));
            await page.locator('#home:not([hidden])').waitFor();
            assert.deepEqual(contentRequests,[],'no automatic network activity on startup');
            await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();
            assert.deepEqual(contentRequests,[],'no network activity on ordinary campaign picker');
            await page.locator('#region-postcard').tap();
            await page.waitForFunction(rev=>postcardSnapshot?.manifest.revision===rev,a.revision);
            await page.evaluate(()=>showHome());
            await page.evaluate(()=>refreshPostcardContent());
            assert.ok(contentRequests.includes('/api/v1/postcards/manifest'));
            assert.equal(new Set(contentRequests.filter(p=>p.includes('/assets/'))).size,images.size);
            // Change language-specific descriptions and add an actual new
            // illustration without changing game files, routes or local save.
            const newImage=Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=480;c.height=270;const g=c.getContext('2d');g.fillStyle='#be5329';g.fillRect(0,0,480,270);g.fillStyle='#cbe9df';g.fillRect(0,0,240,135);return c.toDataURL('image/webp').split(',')[1];}),'base64');
            const sha=digest(newImage);images.set(sha,newImage);
            const changedRegions=structuredClone(regions),changedAssets=structuredClone(assets),country=locale==='pl-PL'?'pl':'gb';
            const current=changedRegions[country].city;
            current.name=['Zmieniony region & test','Updated region & test'];
            current.places.push(['fresh-place','Nowe miejsce & test','New landmark & test','Nowy opis','New description']);
            changedAssets['fresh-place']={sha256:sha,size:newImage.length};
            const b=makeRevision(changedRegions,changedAssets);
            manifest=b;forceMissing=sha;
            const before=await page.evaluate(()=>JSON.stringify(loadCampaignProgress()));
            assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);
            assert.equal(await page.evaluate(()=>postcardSnapshot.manifest.revision),a.revision);
            // Oversized, corrupted schema, arbitrary URL and mismatched digest
            // all leave the previous verified full snapshot intact.
            forceMissing=null;rawManifest=' '.repeat(postcardLimits.manifest+1);
            assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);
            rawManifest='{broken';assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);
            const bad=structuredClone(b);bad.assets['fresh-place'].url='https://bad.invalid/image.webp';
            rawManifest=JSON.stringify(makeRevision(bad.regions,bad.assets));assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);
            rawManifest=JSON.stringify({...b,revision:'0'.repeat(64)});assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);
            rawManifest=null;
            // A valid header with changed bytes must not pass the SHA check.
            images.set(sha,Buffer.from(newImage).fill(0,24,28));assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);images.set(sha,newImage);
            assert.equal(await page.evaluate(()=>postcardSnapshot.manifest.revision),a.revision);
            // A structurally plausible WebP with a valid SHA but truncated
            // compressed payload is rejected by the actual browser decoder.
            let picture=12;while(picture+8<=newImage.length&&newImage.subarray(picture,picture+4).toString()!=='VP8 '){const size=newImage.readUInt32LE(picture+4);picture+=8+size+size%2;}
            assert.equal(newImage.subarray(picture,picture+4).toString(),'VP8 ');
            const broken=Buffer.alloc(30);newImage.copy(broken,0,0,12);newImage.copy(broken,12,picture,picture+18);broken.writeUInt32LE(22,4);broken.writeUInt32LE(10,16);
            assert.ok(postcardWebpOK(broken));
            const brokenHash=digest(broken);images.set(brokenHash,broken);
            const brokenAssets={...changedAssets,'fresh-place':{sha256:brokenHash,size:broken.length}};
            manifest=makeRevision(changedRegions,brokenAssets);
            assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);images.delete(brokenHash);
            manifest=b;
            await page.evaluate(()=>{lastPostcardCheck=0;});
            assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),before);
            async function openPostcard(){
                await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();await page.locator('#region-postcard').tap();
                await page.waitForFunction(title=>document.querySelector('#modalName').textContent===title,locale==='pl-PL'?'Zmieniony region & test':'Updated region & test');
                await page.waitForFunction(()=>document.querySelector('[data-postcard-scene="fresh-place"]')?.dataset.postcardArt==='illustrated');
                assert.match(await page.locator('.postcard-figures').innerText(),locale==='pl-PL'?/Nowe miejsce & test/:/New landmark & test/);
            }
            await openPostcard();
            assert.equal(await page.evaluate(()=>postcardSnapshot.manifest.revision),b.revision);
            assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),before);
            const drawing=await page.locator('[data-postcard-scene=fresh-place]').evaluate(c=>c.toDataURL());
            // Reload while all content requests fail. Cache is restored before
            // refresh; the new bilingual card and its art remain available.
            offline=true;await page.reload();await page.locator('#home:not([hidden])').waitFor();
            await page.waitForFunction(rev=>postcardSnapshot?.manifest.revision===rev,b.revision);await page.evaluate(()=>refreshPostcardContent());
            await openPostcard();assert.equal(await page.locator('[data-postcard-scene=fresh-place]').evaluate(c=>c.toDataURL()),drawing);
            assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),before);
            // Rollback revision A is accepted (rollback need not increase a
            // version counter); replay/region seen metadata stays unchanged.
            offline=false;manifest=a;assert.equal(await page.evaluate(()=>refreshPostcardContent()),true);
            assert.equal(await page.evaluate(()=>postcardSnapshot.manifest.revision),a.revision);
            assert.equal(await page.evaluate(()=>JSON.stringify(loadCampaignProgress())),before);
            // A corrupted cached file (not just network failure) must also
            // fail closed; the immutable bundled fallback is still usable.
            await page.evaluate(async()=>{const bad=structuredClone(postcardSnapshot);const key=Object.keys(bad.images)[0];bad.images[key][0]^=255;await postcardWriteCache(bad);});
            offline=true;await page.reload();await page.locator('#home:not([hidden])').waitFor();
            assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);assert.equal(await page.evaluate(()=>postcardSnapshot),null);
            assert.equal(await page.evaluate(()=>postcardFor(gameCountry,'city').name[gameLanguage==='pl'?0:1]),locale==='pl-PL'?'Mazowsze':'London & the Thames');
            // The deployed old catalogue still covers its original places. The
            // new British regions must remain accessible with bundled imagery.
            offline=false;
            const previousRegions=structuredClone(regions),previousAssets=structuredClone(assets);
            for(const id of Object.keys(previousRegions.gb))if(!['city','mountain','port'].includes(id)){
                for(const [scene] of previousRegions.gb[id].places)delete previousAssets[scene];
                delete previousRegions.gb[id];
            }
            manifest=makeRevision(previousRegions,previousAssets);
            assert.equal(await page.evaluate(()=>refreshPostcardContent()),true);
            assert.equal(await page.evaluate(()=>postcardSnapshot.manifest.revision),manifest.revision);
            const newRegion=Object.keys(regions.gb).find(id=>!['city','mountain','port'].includes(id));
            assert.ok(newRegion);
            const expected=regions.gb[newRegion];
            const bundled=await page.evaluate(async id=>{const region=postcardFor('gb',id),canvas=document.createElement('canvas');return {region,ok:await postcardArt(canvas,region.places[0][0]),state:canvas.dataset.postcardArt};},newRegion);
            assert.deepEqual(bundled,{region:expected,ok:true,state:'illustrated'});
            await context.close();images.delete(sha);
        }
        // A completely fresh offline installation still sees all bundled
        // illustrations (the separate regional UI test verifies all of them).
        const context=await browser.newContext({locale:'pl-PL',viewport:{width:393,height:873},isMobile:true,hasTouch:true});
        const page=await context.newPage();
        await page.route('**/*',async route=>{
            const url=new URL(route.request().url());if(!url.href.startsWith(entry))return route.abort();
            const f=url.pathname.slice('/zwrotnica/'.length)||'index.html';
            try{return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').at(-1)],body:await fs.readFile(path.join(repo,f))});}catch{return route.abort();}
        });
        await page.goto(entry);await page.locator('#home:not([hidden])').waitFor();assert.equal(await page.evaluate(()=>refreshPostcardContent()),false);
        assert.equal(await page.evaluate(()=>postcardSnapshot),null);
        await page.locator('#homeCampaigns').tap();await page.locator('[data-campaign=city]').tap();await page.locator('#region-postcard').tap();
        await page.waitForFunction(()=>[...document.querySelectorAll('.postcard-figures canvas')].every(c=>c.dataset.postcardArt==='illustrated'));
        assert.equal(await page.locator('#modalName').innerText(),'Mazowsze');assert.equal(await page.locator('.postcard-figures canvas').count(),3);
        await context.close();
        assert.deepEqual(errors,[]);
    }finally{await browser.close();}
});
