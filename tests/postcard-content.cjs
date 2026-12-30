'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {regionPostcards,postcardLimits,postcardManifestOK,postcardRevisionPayload,postcardWebpOK}=require('../country-map.js');
const {digest,checkManifest,checkAsset}=require('../online-server/public-postcards.cjs');
const {exportBundled,prepare,verifyPack,publish,rollback}=require('../online-server/publish-postcards.cjs');
const {createServer}=require('../online-server/server.cjs');
const repo=path.join(__dirname,'..');
function example(){
    const regions=structuredClone(regionPostcards),assets={};
    for(const country of Object.values(regions))for(const region of Object.values(country))for(const [scene] of region.places){
        const bytes=fs.readFileSync(path.join(repo,'postcard-'+scene+'.webp'));
        assert.ok(postcardWebpOK(bytes),scene);assets[scene]={sha256:digest(bytes),size:bytes.length};
    }
    const manifest={schema:1,revision:'',regions,assets};manifest.revision=digest(postcardRevisionPayload(manifest));return manifest;
}
test('Postcard manifest rejects unknown schema, regions, markup, URLs, traversal and resource excess',()=>{
    const valid=example();assert.ok(postcardManifestOK(valid));assert.deepEqual(checkManifest(Buffer.from(JSON.stringify(valid))),valid);
    for(const mutate of [
        m=>m.schema=2,m=>m.regions.pl.bad=m.regions.pl.city,m=>delete m.regions.us.port,
        m=>m.regions.pl.city.name=['<img src=x onerror=alert(1)>','English'],
        m=>m.regions.pl.city.places[0][3]='X'.repeat(1001),
        m=>m.regions.pl.city.places[0][0]='../../etc/passwd',
        m=>m.regions.pl.city.places[0][0]='https://other.invalid/image.webp',
        m=>m.regions.pl.city.places[1][0]=m.regions.pl.city.places[0][0],
        m=>m.assets.warsaw.url='https://other.invalid/image.webp',
        m=>m.assets.warsaw.size=postcardLimits.image+1,
        m=>{for(const a of Object.values(m.assets))a.size=postcardLimits.image;},
        m=>m.regions.pl.city.places=[],m=>m.assets.extra=m.assets.warsaw,
    ]){const bad=structuredClone(valid);mutate(bad);assert.equal(postcardManifestOK(bad),false);}
    const revisionMismatch=structuredClone(valid);revisionMismatch.regions.pl.city.name[0]='Changed';
    assert.throws(()=>checkManifest(Buffer.from(JSON.stringify(revisionMismatch))));
    assert.throws(()=>checkManifest(Buffer.alloc(postcardLimits.manifest+1)));
    const bytes=fs.readFileSync(path.join(repo,'postcard-warsaw.webp')),bad=Buffer.from(bytes);bad[8]=0;
    assert.equal(postcardWebpOK(bad),false);assert.throws(()=>checkAsset(bad,valid.assets.warsaw.sha256));
    assert.equal(postcardWebpOK(bytes.subarray(0,bytes.length-1)),false);
    assert.throws(()=>checkAsset(bytes,'0'.repeat(64),bytes.length));
});
test('Exact old British postcard snapshot stays valid alongside the expanded catalog; arbitrary partial snapshots do not',()=>{
    const full=example(),old=structuredClone(full);
    for(const id of Object.keys(old.regions.gb))if(!['city','mountain','port'].includes(id)){
        for(const [scene] of old.regions.gb[id].places)delete old.assets[scene];
        delete old.regions.gb[id];
    }
    old.revision=digest(postcardRevisionPayload(old));
    assert.ok(postcardManifestOK(old));
    assert.deepEqual(checkManifest(Buffer.from(JSON.stringify(old))),old);
    const partial=structuredClone(full),extra=Object.keys(full.regions.gb).find(id=>!['city','mountain','port'].includes(id));
    assert.ok(extra);
    for(const [scene] of partial.regions.gb[extra].places)delete partial.assets[scene];
    delete partial.regions.gb[extra];partial.revision=digest(postcardRevisionPayload(partial));
    assert.equal(postcardManifestOK(partial),false);
});
test('Content-only publication verifies all assets, is atomic and supports rollback; exact GET API serves no player data',{timeout:30000},async()=>{
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'switchyard-postcard-test-'));
    const author=path.join(root,'author'),a=path.join(root,'a'),b=path.join(root,'b'),live=path.join(root,'live');
    let server;
    try{
        exportBundled(author,repo);const revisionA=prepare(author,a,{decode:false});
        assert.equal(verifyPack(a).manifest.revision,revisionA);assert.equal(publish(a,live),revisionA);
        const regions=JSON.parse(fs.readFileSync(path.join(author,'regions.json')));
        regions.pl.city.places.push(['new-place','Nowe miejsce','New place','Opis','Description']);
        regions.pl.city.name[0]='Zaktualizowane Mazowsze';
        fs.writeFileSync(path.join(author,'regions.json'),JSON.stringify(regions));
        fs.copyFileSync(path.join(author,'postcard-warsaw.webp'),path.join(author,'postcard-new-place.webp'));
        const revisionB=prepare(author,b,{decode:false});assert.notEqual(revisionA,revisionB);
        const verified=verifyPack(b),asset=verified.manifest.assets.warsaw,damaged=path.join(b,'assets',asset.sha256+'.webp');
        const backup=fs.readFileSync(damaged);fs.writeFileSync(damaged,Buffer.from('bad'));
        assert.throws(()=>publish(b,live));assert.equal(verifyPack(live).manifest.revision,revisionA);
        fs.writeFileSync(damaged,backup);assert.equal(publish(b,live),revisionB);
        assert.equal(verifyPack(live).manifest.regions.pl.city.places.at(-1)[0],'new-place');
        server=createServer({postcardRoot:live});await new Promise(r=>server.listen(0,'127.0.0.1',r));
        const base='http://127.0.0.1:'+server.address().port+'/api/v1/postcards/';
        const response=await fetch(base+'manifest',{headers:{Origin:'https://appassets.androidplatform.net'}});
        assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'https://appassets.androidplatform.net');
        assert.equal(response.headers.get('cache-control'),'no-store');assert.equal((await response.json()).revision,revisionB);
        const art=await fetch(base+'assets/'+asset.sha256+'.webp');assert.equal(art.status,200);assert.equal(art.headers.get('content-type'),'image/webp');assert.match(art.headers.get('cache-control'),/immutable/);assert.equal(digest(Buffer.from(await art.arrayBuffer())),asset.sha256);
        assert.equal((await fetch(base+'manifest?region=pl')).status,404);
        assert.equal((await fetch(base+'manifest',{method:'POST'})).status,404);
        assert.equal((await fetch(base+'manifest',{method:'OPTIONS'})).status,404);
        assert.equal((await fetch(base+'assets/'+asset.sha256+'.webp?x=1')).status,404);
        assert.equal((await fetch(base+'assets/'+asset.sha256.toUpperCase()+'.webp')).status,404);
        assert.equal((await fetch(base+'manifest',{headers:{Origin:'https://foreign.invalid'}})).status,403);
        assert.throws(()=>rollback(live,'../bad'));assert.equal(rollback(live,revisionA),revisionA);
        assert.equal((await (await fetch(base+'manifest')).json()).revision,revisionA);
        // Old immutable assets remain fetchable for in-flight older manifests.
        assert.equal((await fetch(base+'assets/'+asset.sha256+'.webp')).status,200);
    }finally{if(server)await new Promise(r=>server.close(r));fs.rmSync(root,{recursive:true,force:true});}
});

test('Isolated postcard service accepts only public content without initializing the online game database',async()=>{
    const {createPostcardServer}=require('../online-server/postcard-server.cjs');
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'switchyard-isolated-postcards-'));
    const server=createPostcardServer({root:path.join(root,'live')});
    try{
        exportBundled(path.join(root,'author'),repo);const rev=prepare(path.join(root,'author'),path.join(root,'pack'),{decode:false});publish(path.join(root,'pack'),path.join(root,'live'));
        await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
        for(const origin of ['https://jakubciszak.github.io','https://appassets.androidplatform.net','https://zwrotnica.miedzykodem.dev']){
            const r=await fetch(base+'/api/v1/postcards/manifest',{headers:{origin}});assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(r.headers.get('set-cookie'),null);assert.equal((await r.json()).revision,rev);
        }
        for(const route of ['/api/health','/api/v1/family/daily','/api/v1/auth/google/confirm','/api/v1/postcards/manifest?region=pl'])assert.equal((await fetch(base+route)).status,404);
        assert.equal((await fetch(base+'/api/v1/postcards/manifest',{method:'POST'})).status,404);
        assert.equal((await fetch(base+'/api/v1/postcards/manifest',{headers:{origin:'https://foreign.invalid'}})).status,403);
        assert.deepEqual(fs.readdirSync(root).sort(),['author','live','pack']);
    }finally{await new Promise(r=>server.close(r));fs.rmSync(root,{recursive:true,force:true});}
});
