'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');
const {createServer}=require('../online-server/server.cjs');
const origin='https://appassets.androidplatform.net';
const host='https://switchyard.srv1201847.hstgr.cloud';
test('Native online menu is direct in both languages and keeps Play Games identity out of family requests',{timeout:60000},async()=>{
    const backend=createServer({allowedOrigins:[origin]});await new Promise(r=>backend.listen(0,'127.0.0.1',r));
    const api='http://127.0.0.1:'+backend.address().port;
    let browser;const calls=[],errors=[];let failDaily=false;
    try{
        browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
        async function open(locale,authenticated){
            const ctx=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2});
            await ctx.addInitScript(()=>localStorage.setItem('switchyard:online:profile:1',JSON.stringify({alias:'Rail-AAAAAAAAAAAA',token:'a'.repeat(64)})));
            await ctx.route('**/*',async route=>{
                const req=route.request(),u=new URL(req.url());
                if(u.origin===host){
                    const headers={...req.headers(),origin};delete headers.host;delete headers['content-length'];
                    calls.push({path:u.pathname,method:req.method(),headers: req.headers(),data:req.postData()});
                    if(failDaily&&u.pathname==='/api/v1/family/daily'){failDaily=false;return route.fulfill({status:503,headers:{'access-control-allow-origin':origin},contentType:'application/json',body:JSON.stringify({error:'connection'})});}
                    const res=await fetch(api+u.pathname+u.search,{method:req.method(),headers,body:req.postDataBuffer()??undefined});
                    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
                }
                assert.equal(u.origin,origin);const f=u.pathname.split('/').pop();assert.match(f,/^[a-z0-9-]+\.(js|css|html|webp)$/);
                let content=await fs.readFile(f.startsWith('play-games-')?path.join(__dirname,'../android/play-games-pilot/src/main/assets',f):path.join(__dirname,'..',f));
                if(f==='index.html')content=content.toString().replace(/(    <script src="online.js[^"]*"><\/script>)/,'    <script src="play-games-pilot-mode.js"></script>\n$1\n    <script src="play-games-backup.js"></script>');
                return route.fulfill({contentType:({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[f.split('.').pop()],body:content});
            });
            const p=await ctx.newPage();p.on('pageerror',e=>errors.push(String(e)));
            await p.goto(origin+'/assets/index.html');await p.locator('#home:not([hidden])').waitFor();
            // Simulate native authentication without sending any real Google data.
            await p.evaluate(auth=>{const channel=new MessageChannel();window.testNative=channel.port1;window.testNative.onmessage=()=>{};window.dispatchEvent(new MessageEvent('message',{origin:location.origin,data:'switchyard-play-games-pilot',ports:[channel.port2]}));window.testNative.postMessage(JSON.stringify({type:'authState',authenticated:auth}));},authenticated);
            await p.waitForFunction(title=>document.getElementById('pgsBackupTitle').textContent===title,authenticated?(locale.startsWith('pl')?'Kopia kampanii':'Campaign backup'):(locale.startsWith('pl')?'Zaloguj się do Play Games':'Sign in to Play Games'));
            await p.locator('#homeOnline').tap();
            const pl=locale.startsWith('pl');await p.getByRole('heading',{name:pl?'Graj online':'Play online',exact:true}).waitFor();
            await p.getByRole('button',{name:pl?'Zagraj wyzwanie dnia':'Play daily challenge',exact:true}).waitFor();
            assert.equal(await p.getByRole('button',{name:pl?'Nowy pojedynek':'New duel',exact:true}).count(),1);
            assert.equal(await p.getByRole('button',{name:pl?'Kooperacja na żywo':'Live co-op',exact:true}).count(),1);
            assert.equal(await p.getByRole('button',{name:pl?'Prywatność i usunięcie danych':'Privacy and deleting data',exact:true}).count(),1);
            assert.equal(await p.getByRole('button',{name:/Continue with Google|Graj online bez konta|Start online play|Rozpocznij grę online|Rankings and Google profile/}).count(),0);
            assert.equal(await p.evaluate(()=>SwitchyardOnline.externalAllowed()),false);
            return p;
        }
        const a=await open('en-GB',false),b=await open('pl-PL',true);
        assert.deepEqual(calls,[]);
        await b.getByRole('button',{name:'Wróć do gry',exact:true}).tap();await b.locator('#homeCampaigns').tap();
        assert.match(await b.locator('#online').innerText(),/Wyzwanie dnia i gra ze znajomymi/);
        await b.locator('#online').tap();await b.getByRole('heading',{name:'Graj online',exact:true}).waitFor();
        assert.deepEqual(calls,[]);
        failDaily=true;await b.getByRole('button',{name:'Zagraj wyzwanie dnia',exact:true}).tap();
        await b.getByText('Brak połączenia z serwerem.',{exact:false}).waitFor();
        assert.equal(await b.getByRole('button',{name:'Nowy pojedynek',exact:true}).count(),1);
        calls.length=0;
        await a.getByRole('button',{name:'Play daily challenge',exact:true}).tap();
        await a.waitForFunction(()=>SwitchyardOnline.config()?.kind==='daily'&&!document.querySelector('#switchyard-online-dialog')?.open);
        assert.deepEqual(calls.map(x=>[x.path,x.method]),[['/api/v1/family/daily','GET']]);
        await a.locator('#gameHome').tap();await a.locator('#homeOnline').tap();await a.getByRole('button',{name:'New duel',exact:true}).tap();
        await a.getByLabel('Duel code').waitFor();const code=await a.getByLabel('Duel code').inputValue();
        await b.getByLabel('Kod zaproszenia',{exact:true}).fill(code);await b.getByRole('button',{name:'Dołącz',exact:true}).tap();
        await b.getByRole('button',{name:'Graj / popraw wynik',exact:true}).waitFor();
        await b.getByRole('button',{name:'Kooperacja na żywo',exact:true}).tap();
        await b.getByRole('button',{name:'Nowy pokój kooperacji',exact:true}).waitFor();
        assert.ok(calls.every(x=>x.path.startsWith('/api/v1/family/')&&x.headers.authorization!=='Bearer '+'a'.repeat(64)&&!x.headers.cookie&&!x.headers.referer));
        for(const x of calls.filter(x=>['/api/v1/family/create','/api/v1/family/join','/api/v1/family/daily'].includes(x.path)))assert.equal(x.headers.authorization,undefined);
        assert.ok(calls.some(x=>x.path==='/api/v1/family/create'));assert.ok(calls.some(x=>x.path==='/api/v1/family/join'));
        assert.deepEqual(errors,[]);
    }finally{if(browser)await browser.close();await new Promise(r=>backend.close(r));}
});
