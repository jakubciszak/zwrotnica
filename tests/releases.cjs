'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {createServer}=require('../online-server/server.cjs');
const {DatabaseSync}=require('node:sqlite');

test('Published Play feed is independent of builds, strictly validated and never mutates player data',async()=>{
    const root=await fs.mkdtemp(join(tmpdir(),'release-feed-'));
    const file=join(root,'play-release.json'),dbPath=join(root,'test.db');
    const server=createServer({dbPath,playReleaseFile:file});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base='http://127.0.0.1:'+server.address().port+'/api/v1/play-release';
    async function read(){const r=await fetch(base,{headers:{Origin:'https://appassets.androidplatform.net'}});return {status:r.status,data:await r.json(),headers:r.headers};}
    try{
        assert.equal((await read()).status,404);
        const same={schema:1,internal:{code:17,version:'0.7.6'},production:null};
        await fs.writeFile(file,JSON.stringify(same));
        let r=await read();assert.equal(r.status,200);assert.deepEqual(r.data,same);
        assert.equal(r.headers.get('access-control-allow-origin'),'https://appassets.androidplatform.net');
        assert.equal(r.headers.get('cache-control'),'no-store');
        await fs.writeFile(file,JSON.stringify({schema:1,internal:{code:18,version:'0.7.7',url:'https://not-our-store.example'},production:{code:3,version:'0.2.0'}}));
        r=await read();assert.deepEqual(r.data,{schema:1,internal:{code:18,version:'0.7.7'},production:{code:3,version:'0.2.0'}});
        for(const invalid of ['{','{"schema":1,"internal":{"code":-1,"version":"0.7.7"}}','{"schema":1,"internal":{"code":19,"version":"<script>"}}','x'.repeat(2049)]){
            await fs.writeFile(file,invalid);assert.equal((await read()).status,404);
        }
        const blocked=await fetch(base,{headers:{Origin:'https://unrelated.example'}});
        assert.equal(blocked.status,403);
        const db=new DatabaseSync(dbPath,{readOnly:true});
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM players').get().n,0);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM campaign_backups').get().n,0);
        db.close();
    }finally{await new Promise(r=>server.close(r));await fs.rm(root,{recursive:true,force:true});}
});
