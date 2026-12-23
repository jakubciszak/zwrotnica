'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('Android bundle includes every local script and stylesheet, and only the explicit online API',()=>{
    const html=read('index.html');
    const android=read('android/src/main/java/pl/zwrotnica/game/GameActivity.java');
    const build=read('android/build.sh');
    const manifest=read('android/src/main/AndroidManifest.xml');
    const assets=[...html.matchAll(/(?:src|href)="([^"?#]+)(?:[^" ]*)?"/g)].map(m=>m[1]).filter(x=>/\.(js|css)$/.test(x)&&!x.includes(':'));
    assert.ok(assets.includes('campaigns.js')&&assets.includes('locomotives.js')&&assets.includes('locomotive-art.js')&&assets.includes('campaign-map.css')&&assets.includes('online.js')&&assets.includes('online.css'));
    for(const asset of ['index.html',...assets]){
        assert.ok(build.includes(asset),`missing from APK: ${asset}`);
        assert.ok(android.includes('/assets/'+asset),`missing from WebView allowlist: ${asset}`);
    }
    assert.deepEqual([...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map(x=>x[1]),['android.permission.INTERNET']);
    assert.match(manifest,/android:usesCleartextTraffic="false"/);
    assert.match(android,/connect-src https:\/\/switchyard\.srv1201847\.hstgr\.cloud;/);
    assert.match(android,/uri\.getPath\(\)\.startsWith\("\/api\/"\)/);
    assert.match(android,/return !isLocal\(uri\)/);
});
