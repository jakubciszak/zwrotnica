'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {chromium}=require('playwright');
const origin='https://appassets.androidplatform.net';
const feedUrl='https://switchyard.srv1201847.hstgr.cloud/api/v1/play-release';
const assetTypes={html:'text/html',js:'application/javascript',webp:'image/webp',css:'text/css'};
const manifest=require('node:fs').readFileSync(join(__dirname,'../android/src/main/AndroidManifest.xml'),'utf8');
const code=Number(/android:versionCode="(\d+)"/.exec(manifest)[1]),version=/android:versionName="([^"]+)"/.exec(manifest)[1];
const nextVersion='99.0.0',newer={schema:1,internal:{code:code+1,version:nextVersion},production:null};
test('Release notes on actual mobile UI: local one-time upgrade, fresh/side-loaded installs, opt-in anonymous update checks, strict feed, retry and revocation',{timeout:90000},async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    async function open(locale,updated,play=true,prior=null){
        const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
        const calls=[];let response=newer,status=200,hold=null;
        await context.route('**/*',async route=>{
            const req=route.request(),u=new URL(req.url());
            if(u.origin===origin){
                const name=u.pathname.split('/').pop();if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(name))return route.abort();
                return route.fulfill({status:200,contentType:assetTypes[name.split('.').pop()],body:await fs.readFile(join(__dirname,'..',name))});
            }
            calls.push({url:req.url(),method:req.method(),headers:req.headers(),body:req.postData()});
            if(req.url()!==feedUrl)return route.abort();
            if(hold)await hold;
            return route.fulfill({status,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify(response)}).catch(()=>{});
        });
        if(prior!==null)await context.addInitScript(n=>{if(!localStorage.getItem('zwrotnica:release:seen'))localStorage.setItem('zwrotnica:release:seen',String(n))},prior);
        const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
        async function native(){await page.evaluate(([updated,play,code])=>window.postMessage('switchyard-native-release:'+code+':'+(updated?1:0)+':'+(play?1:0),location.origin),[updated,play,code]);await page.waitForFunction(()=>releaseInstall!==null);}
        await page.goto(origin+'/assets/index.html');await native();await page.locator('#home:not([hidden])').waitFor();
        return {page,context,calls,native,respond(value,code=200){response=value;status=code;},delay(p){hold=p;}};
    }
    try{
        const upgraded=await open('pl-PL',true);
        const p=upgraded.page;
        await p.getByRole('heading',{name:'Co nowego?',exact:true}).waitFor();
        assert.equal(await p.locator('#modal').evaluate(e=>e.open),true);
        assert.ok((await p.locator('#content').innerText()).includes(version));
        assert.equal(upgraded.calls.length,0);
        assert.equal(await p.evaluate(()=>localStorage.getItem('zwrotnica:release:seen')),String(code));
        await p.locator('#releaseBack').tap();await p.reload();await upgraded.native();
        assert.equal(await p.locator('#modal').evaluate(e=>e.open),false);
        assert.equal(upgraded.calls.length,0);
        await p.locator('#homeRelease').tap();await p.locator('#releaseToggle').tap();
        await p.getByText('W Google Play opublikowano: '+nextVersion,{exact:false}).waitFor();
        assert.equal(upgraded.calls.length,1);const request=upgraded.calls[0];
        assert.equal(request.url,feedUrl);assert.equal(request.method,'GET');assert.equal(request.body,null);
        assert.equal(request.headers.authorization,undefined);assert.equal(request.headers.cookie,undefined);assert.equal(request.headers.referer,undefined);
        assert.equal(await p.locator('#releaseStore').getAttribute('href'),'https://play.google.com/store/apps/details?id=pl.zwrotnica.game');
        await p.locator('#releaseBack').tap();await p.locator('#homeUpdate').waitFor({state:'visible'});
        assert.ok((await p.locator('#homeUpdate').innerText()).includes(nextVersion));
        await p.locator('#homeUpdate').tap();await p.locator('#releaseToggle').tap();
        assert.equal(await p.locator('#releaseStore').isHidden(),true);
        await p.locator('#releaseBack').tap();assert.equal(await p.locator('#homeUpdate').isHidden(),true);
        await p.reload();await upgraded.native();assert.equal(upgraded.calls.length,1);
        assert.equal(await p.locator('#modal').evaluate(e=>e.open),false);
        await upgraded.context.close();

        const fresh=await open('en-GB',false);
        assert.equal(await fresh.page.locator('#modal').evaluate(e=>e.open),false);assert.equal(fresh.calls.length,0);
        fresh.respond({schema:1,internal:{code,version},production:{code:code+2,version:nextVersion}});
        await fresh.page.locator('#homeRelease').tap();await fresh.page.locator('#releaseCheck').tap();
        await fresh.page.getByText('No newer published release announced.',{exact:true}).waitFor();
        assert.equal(await fresh.page.locator('#releaseStore').isHidden(),true);
        fresh.respond({schema:1,internal:{code:code+1,version:'malicious <script>'}});
        await fresh.page.locator('#releaseCheck').tap();await fresh.page.getByText('Could not check. Try again.',{exact:true}).waitFor();
        assert.equal(await fresh.page.locator('#releaseStore').isHidden(),true);
        fresh.respond(newer);let complete;fresh.delay(new Promise(r=>complete=r));
        await fresh.page.locator('#releaseToggle').tap();
        await fresh.page.getByText('Checking…',{exact:true}).waitFor();
        await fresh.page.locator('#releaseToggle').tap();complete();
        await fresh.page.waitForTimeout(100);
        assert.equal(await fresh.page.locator('#releaseStore').isHidden(),true);
        await fresh.page.locator('#releaseBack').tap();assert.equal(await fresh.page.locator('#homeUpdate').isHidden(),true);
        await fresh.context.close();

        const sideload=await open('en-GB',true,false);
        await sideload.page.getByRole('heading',{name:'What’s new?',exact:true}).waitFor();
        assert.equal(await sideload.page.locator('#releaseToggle').isHidden(),true);assert.equal(sideload.calls.length,0);
        await sideload.context.close();
        assert.deepEqual(errors,[]);
    }finally{await browser.close();}
});
