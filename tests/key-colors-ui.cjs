'use strict';
const {experiencedMechanics}=require('./helpers/experienced-mechanics.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright');

test('mobile bridge keys match the gated destination station, not the collecting train, in both languages',{timeout:90000},async()=>{
    const server=http.createServer(async(req,res)=>{const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^[a-z0-9-]+\.(js|css|html|webp)$/.test(file)){res.writeHead(404);res.end();return;}try{res.setHeader('content-type',({html:'text/html',css:'text/css',js:'application/javascript',webp:'image/webp'})[file.split('.').pop()]+'; charset=utf-8');res.end(await fs.readFile(path.join(__dirname,'..',file)))}catch{res.end()}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
    const errors=[];
    try{for(const [locale,language] of [['pl-PL','pl'],['en-US','en']]){
        const context=await browser.newContext({locale,viewport:{width:393,height:873},isMobile:true,hasTouch:true,deviceScaleFactor:2.75});
        const page=await context.newPage();await experiencedMechanics(page);page.on('pageerror',err=>errors.push(String(err)));
        await page.route('**/*',route=>route.request().url().startsWith(url)?route.continue():route.abort());
        await page.goto(url+'/#trening-14');await page.locator('#grid button').first().waitFor();
        for(const [stage,target,collector] of [[13,'C','A'],[14,'C','A'],[15,'C','A'],[16,'B','B'],[17,'C','A'],[18,'B','B'],[19,'B','B']]){
            const status=await page.evaluate(({stage})=>{
                startTraining(stage);reset(stage,true,generateLevel(stage,seededRandom(23)));paint();
                const gate=l.gate,p=fleetColors[gate.to],x=gate.key%l.w*S,y=Math.floor(gate.key/l.w)*S;
                const sx=portrait?l.h*S+83-y-S:87+x,sy=portrait?87+x:83+y;
                function counts(canvas,x,y,w,h){
                    const data=canvas.getContext('2d').getImageData(x,y,w,h).data;
                    return p.map(hex=>{const rgb=hex.match(/[0-9a-f]{2}/g).map(s=>parseInt(s,16));let n=0;for(let i=0;i<data.length;i+=4)if(data[i]===rgb[0]&&data[i+1]===rgb[1]&&data[i+2]===rgb[2])n++;return n;});
                }
                const before=counts(game,sx,sy,S,S),station=counts(depots[gate.to],0,0,depots[gate.to].width,depots[gate.to].height);
                return {gate,target:letters[gate.to],collector:letters[gate.from],before,station};
            },{stage});
            assert.equal(status.target,target);assert.equal(status.collector,collector);
            assert.ok(status.before[1]>20&&status.before[2]>20,JSON.stringify(status));assert.ok(status.station.every(n=>n>0));
            if(process.env.KEY_SCREENSHOTS&&stage===13)await page.screenshot({path:process.env.KEY_SCREENSHOTS+'-locked-'+language+'.png'});
            const key=page.locator(`[data-i="${status.gate.key}"]`),bridge=page.locator(`[data-i="${status.gate.bridge}"]`);
            assert.match(await key.getAttribute('aria-label'),language==='pl'?new RegExp(`Klucz do stacji ${target}\\. Zbiera skład ${collector}`):new RegExp(`Key for station ${target}\\. Collected by train ${collector}`));
            assert.match(await bridge.getAttribute('aria-label'),language==='pl'?new RegExp(`Most zamknięty\\. Stacja ${target}`):new RegExp(`Bridge closed\\. Station ${target}`));
            await page.locator('#mission').tap();assert.match(await page.locator('#modal').innerText(),language==='pl'?/Klucz ma kolor i literę stacji/:/The key matches the color and letter/);await page.locator('#back').tap();
            const after=await page.evaluate(()=>{
                const gate=l.gate;
                // A different train passing the key does not open the bridge.
                visit(fleet[(gate.from+1)%fleet.length],gate.key);
                const wrong=bridgeOpen;visit(fleet[gate.from],gate.key);paint();
                const x=gate.key%l.w*S,y=Math.floor(gate.key/l.w)*S;
                const sx=portrait?l.h*S+83-y-S:87+x,sy=portrait?87+x:83+y;
                const data=game.getContext('2d').getImageData(sx,sy,S,S).data,p=fleetColors[gate.to];
                const colors=p.map(hex=>{const rgb=hex.match(/[0-9a-f]{2}/g).map(s=>parseInt(s,16));let n=0;for(let i=0;i<data.length;i+=4)if(data[i]===rgb[0]&&data[i+1]===rgb[1]&&data[i+2]===rgb[2])n++;return n;});
                return {wrong,opened:bridgeOpen,points:points().bridge,colors};
            });
            assert.equal(after.wrong,false);assert.equal(after.opened,true);assert.equal(after.points,100);
            assert.ok(after.colors[1]>20&&after.colors[2]>20,JSON.stringify(after));
            assert.match(await key.getAttribute('aria-label'),language==='pl'?new RegExp(`Klucz do stacji ${target} zebrany`):new RegExp(`Key for station ${target} collected`));
            assert.match(await bridge.getAttribute('aria-label'),language==='pl'?new RegExp(`Most otwarty\\. Stacja ${target}`):new RegExp(`Bridge open\\. Station ${target}`));
            if(process.env.KEY_SCREENSHOTS&&stage===16)await page.screenshot({path:process.env.KEY_SCREENSHOTS+'-'+language+'.png'});
        }
        await context.close();
    }assert.deepEqual(errors,[]);}finally{await browser.close();await new Promise(r=>server.close(r));}
});
