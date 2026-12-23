'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {chromium}=require('playwright');

test('offline game UI, native-size layouts, controls, translations and persisted preference',async()=>{
    const assets=new Map([['index.html','text/html'],['style.css','text/css'],
        ...['i18n.js','levels.js','art.js','land.js','icons.js','game.js'].map(x=>[x,'application/javascript'])]);
    const server=http.createServer(async(req,res)=>{
        const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
        if(!assets.has(name)){res.writeHead(404);res.end();return}
        res.writeHead(200,{'Content-Type':assets.get(name)+'; charset=utf-8',
            'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'"});
        res.end(await fs.readFile(path.join(__dirname,'..',name)));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url='http://127.0.0.1:'+server.address().port+'/index.html';
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try {
        for(const [language,locale,title] of [['pl','pl-PL','Zwrotnica'],['en','en-US','Switchyard']]){
            const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
            const page=await context.newPage();
            page.on('pageerror',err=>errors.push(String(err)));
            // No external requests: fail if any asset points outside the game.
            const external=[];
            await page.route('**/*',route=>{
                if(!route.request().url().startsWith(url.split('/index.html')[0])){external.push(route.request().url());return route.abort()}
                return route.continue();
            });
            await page.goto(url);
            await page.locator('#grid button').first().waitFor();
            assert.equal(await page.locator('html').getAttribute('lang'),language);
            assert.equal(await page.locator('h1').getAttribute('aria-label'),title);
            assert.equal(await page.locator('#levelLabel').textContent(),language==='pl'?'Poziom':'Level');
            assert.ok(await page.locator('#grid button').count()>0);
            let go=await page.locator('#go').boundingBox();
            assert.ok(go.y+go.height<=873 && go.height>=44);
            await page.locator('#grid button:enabled').first().tap();
            assert.ok(await page.evaluate(()=>mode==='count'));
            await page.locator('.count').tap();
            assert.equal(await page.locator('#modalName').innerText(),language==='pl'?'Pauza':'Pause');
            await page.locator('#continue').tap();
            await page.locator('#retry').tap();
            await page.locator('#mobileMenu').tap();
            await page.locator('#help').tap();
            assert.equal(await page.locator('#modalName').innerText(),language==='pl'?'Jak grać?':'How to play?');
            assert.ok((await page.locator('#content').innerText()).includes(language==='pl'?'parowozu':'engine'));
            await page.locator('#close').tap();
            await page.locator('#levels').tap();
            await page.locator('[data-try="19"]').tap();
            assert.equal(await page.locator('#levelLabel').textContent(),language==='pl'?'Trening':'Practice');
            const board=await page.locator('#grid').boundingBox();
            assert.ok(board.width>250 && board.height>350,JSON.stringify(board));
            go=await page.locator('#go').boundingBox();
            assert.ok(go.y+go.height<=873);
            await page.locator('#mobileMenu').tap();
            await page.locator('#zoom').tap();
            assert.equal(await page.locator('#view').getAttribute('data-zoom'),'on');
            await page.locator('#mobileMenu').tap();
            await page.locator('#zoom').tap();
            await page.setViewportSize({width:873,height:393});
            await page.waitForTimeout(100);
            go=await page.locator('#go').boundingBox();
            assert.ok(go.y>=0&&go.y+go.height<=393);
            await page.setViewportSize({width:393,height:873});
            await page.locator('#mobileMenu').tap();
            await page.locator('#language').tap();
            await page.locator(language==='pl'?'#lang-en':'#lang-pl').tap();
            await page.waitForLoadState('load');
            const switched=language==='pl'?'en':'pl';
            assert.equal(await page.locator('html').getAttribute('lang'),switched);
            await page.goto(url);
            assert.equal(await page.locator('html').getAttribute('lang'),switched);
            assert.deepEqual(external,[]);
            await context.close();
        }
        assert.deepEqual(errors,[]);
    } finally {await browser.close();await new Promise(resolve=>server.close(resolve))}
});
