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
test('Every local postcard illustration is bundled within the expanded mobile asset budget',()=>{
    const names=fs.readdirSync(path.join(__dirname,'..')).filter(name=>/^postcard-[a-z-]+\.webp$/.test(name));
    const {regionPostcards}=require('../country-map.js');
    assert.deepEqual(Object.fromEntries(Object.entries(regionPostcards).map(([country,regions])=>[country,Object.keys(regions).length])),{pl:11,gb:11,us:3});
    const expected=Object.values(regionPostcards).flatMap(regions=>Object.values(regions).flatMap(region=>region.places.map(place=>'postcard-'+place[0]+'.webp')));
    assert.ok(expected.length>=78);assert.equal(new Set(expected).size,expected.length);assert.deepEqual(names.sort(),expected.sort());
    const sizes=names.map(name=>{const data=fs.readFileSync(path.join(__dirname,'..',name));assert.equal(data.subarray(0,4).toString(),'RIFF');assert.equal(data.subarray(8,12).toString(),'WEBP');return data.length});
    assert.ok(sizes.reduce((a,b)=>a+b,0)<5*1024*1024,'postcard asset budget exceeded');
    assert.ok(read('android/build.sh').includes('../postcard-*.webp'));
    assert.ok(read('android/play-games-pilot/build.gradle').includes('postcard-*.webp'));
    assert.ok(read('android/src/main/java/pl/zwrotnica/game/GameActivity.java').includes('/assets/postcard-[a-z-]+'));
    assert.ok(read('.github/workflows/mobile.yml').includes('postcard-*.webp'));
});
test('Dynamic postcards remain exact public GET-only WebView resources, not remotely executable assets',()=>{
    const android=read('android/src/main/java/pl/zwrotnica/game/GameActivity.java');
    assert.match(android,/!request\.isForMainFrame\(\) && "GET"\.equals\(request\.getMethod\(\)\) && isPostcardContent\(uri\)/);
    assert.ok(android.includes('"/api/v1/postcards/manifest".equals(uri.getEncodedPath())'));
    assert.ok(android.includes('/api/v1/postcards/assets/[0-9a-f]{64}'));
    assert.match(android,/isApi\(uri\) && API_HOST\.equals\(uri\.getEncodedAuthority\(\)\) && uri\.getEncodedQuery\(\) == null && uri\.getEncodedFragment\(\) == null/);
    const html=read('index.html');assert.match(html,/script-src 'self';/);assert.match(html,/img-src 'self' data:;/);
    assert.ok(read('online-server/Dockerfile').includes('online-server/public-postcards.cjs'));
});
test('Android Google launch only opens exact one-time HTTPS link after a main-frame user gesture',()=>{
    const android=read('android/src/main/java/pl/zwrotnica/game/GameActivity.java');
    assert.match(android,/request\.isForMainFrame\(\) && request\.hasGesture\(\) && "GET"\.equals\(request\.getMethod\(\)\) && isGoogleLaunch\(uri\)/);
    assert.match(android,/new Intent\(Intent.ACTION_VIEW, uri\)/);
    assert.match(android,/external\.addCategory\(Intent.CATEGORY_BROWSABLE\)/);
    assert.match(android,/isApi\(uri\) && API_HOST.equals\(uri.getEncodedAuthority\(\)\) && "\/api\/v1\/auth\/google\/browser"\.equals\(uri\.getEncodedPath\(\)\)/);
    assert.match(android,/uri\.getEncodedFragment\(\) == null/);
    assert.match(android,/uri\.getEncodedQuery\(\)\.matches\("launch=\[A-Za-z0-9_-\]\{43\}"\)/);
    assert.doesNotMatch(android,/addJavascriptInterface/);
});

test('Native return accepts only a verified exact HTTPS app link and targeted message port',()=>{
    const android=read('android/src/main/java/pl/zwrotnica/game/GameActivity.java'),manifest=read('android/src/main/AndroidManifest.xml');
    assert.match(manifest,/android:autoVerify="true"/);assert.match(manifest,/android:host="switchyard.srv1201847.hstgr.cloud"/);assert.match(manifest,/android:path="\/api\/v1\/auth\/google\/app-return"/);
    assert.match(android,/createWebMessageChannel/);assert.match(android,/postWebMessage\(new WebMessage/);assert.match(android,/Uri.parse\("https:\/\/" \+ HOST\)/);assert.doesNotMatch(android,/addJavascriptInterface/);
    const asset=JSON.parse(read('.well-known/assetlinks.json'))[0];assert.equal(asset.target.package_name,'pl.zwrotnica.game');assert.deepEqual(asset.relation,['delegate_permission/common.handle_all_urls']);assert.equal(asset.target.sha256_cert_fingerprints.length,2);
});

test('Co-op invitations are exact verified HTTPS app links for both variants with a targeted native bridge',()=>{
    const java=read('android/src/main/java/pl/zwrotnica/game/GameActivity.java');
    for(const path of ['android/src/main/AndroidManifest.xml','android/play-games-pilot/src/main/AndroidManifest.xml']){
        const manifest=read(path);assert.match(manifest,/android:autoVerify="true"[\s\S]*?android:scheme="https" android:host="zwrotnica\.miedzykodem\.dev" android:path="\/coop"/);
        assert.doesNotMatch(manifest,/android:host="zwrotnica\.miedzykodem\.dev"[^>]*(android:pathPrefix|android:pathPattern)/);
    }
    assert.match(java,/acceptCoopInvite\(getIntent\(\)\)/);assert.match(java,/acceptCoopInvite\(intent\)/);
    assert.match(java,/"https"\.equals\(uri\.getScheme\(\)\)/);assert.match(java,/"zwrotnica\.miedzykodem\.dev"\.equals\(uri\.getEncodedAuthority\(\)\)/);
    assert.match(java,/"\/coop"\.equals\(uri\.getEncodedPath\(\)\)/);assert.match(java,/uri\.getEncodedQuery\(\)\.matches\("code=\[0-9a-f\]\{16\}"\)/);
    assert.match(java,/postWebMessage\(new WebMessage\("switchyard-coop-invite:" \+ code\), Uri.parse\("https:\/\/" \+ HOST\)\)/);assert.doesNotMatch(java,/addJavascriptInterface/);
});

test('Release history matches the Android package, and update links are Play only',()=>{
    const game=read('game.js'),manifest=read('android/src/main/AndroidManifest.xml'),android=read('android/src/main/java/pl/zwrotnica/game/GameActivity.java');
    const version=/android:versionCode="(\d+)" android:versionName="([^"]+)"/.exec(manifest);
    const latest=/const releaseHistory=Object.freeze\(\[\s*\{code:(\d+),version:'([^']+)'/.exec(game);
    assert.deepEqual(latest.slice(1),version.slice(1));
    assert.match(android,/request.isForMainFrame\(\) && request.hasGesture\(\) && "GET".equals\(request.getMethod\(\)\) && isPlayListing\(uri\)/);
    assert.match(android,/store.setPackage\("com.android.vending"\)/);
    assert.match(android,/market:\/\/details\?id=/);
    assert.match(android,/lastUpdateTime > info.firstInstallTime/);
    assert.match(android,/switchyard-native-release/);
    assert.match(android,/postWebMessage\(new WebMessage\(message\), Uri.parse\("https:\/\/" \+ HOST\)\)/);
    assert.doesNotMatch(manifest,/REQUEST_INSTALL_PACKAGES/);
});
