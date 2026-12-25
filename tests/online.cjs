'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {replay,boardFor,TICK}=require('../online-server/replay.cjs');
const {createServer,dailyConfig}=require('../online-server/server.cjs');
// Simple single train board: solve the selected route with ordinary clicks.
function solve(config,long=false){
    const board=boardFor(config),tiles=[...board.grid].map(v=>v==='.'?-1:Number(v)),service=board.services[0];
    assert.equal(board.services.length,1);
    const route=long&&service.alternative?service.alternative:service;
    const actions=[];
    for(let k=0;k<route.path.length;k++){
        const i=route.path[k],need=Number(route.turns[k]);
        let count=0;
        while(tiles[i]!==need){
            assert.ok(count++<4);
            actions.push({tick:0,i,sign:1});
            const t=tiles[i];tiles[i]=board.sw?.[i]?board.sw[i].find(x=>x!==t):t<4?(t+1)%4:9-t;
        }
    }
    actions.push({tick:0,depart:true});
    const speed=(.94+config.level*.071)*({easy:.75,normal:1,hard:1.35}[config.difficulty]);
    const edge=[...route.turns].reduce((total,t)=>total+(Number(t)>=4?1:Math.PI/4),0);
    let ticks=0,elapsed=0,pos=-.58;
    while(pos<edge+1.27){ticks++;elapsed+=TICK;pos+=TICK*speed*(.58+Math.min(elapsed,.84)*.5);}
    return {ticks,actions};
}
const fixture={level:6,seed:23,difficulty:'normal'};
test('Fixed seed, independent legal routes and scoring; reject forged or altered replay',()=>{
    const board=boardFor(fixture);
    assert.equal(board.grid,'055...3.000231151055542332.33053..3153......00352.53...4253035....');
    const short=solve(fixture),long=solve(fixture,true);
    const a=replay(fixture,short),b=replay(fixture,long);
    assert.deepEqual({points:a.points,moves:a.moves},{points:170,moves:11});
    assert.deepEqual({points:b.points,moves:b.moves},{points:340,moves:13});
    assert.equal(a.stars,3);assert.equal(b.stars,3);
    assert.throws(()=>replay(fixture,{ticks:short.ticks,actions:[{tick:0,depart:true}]}),/invalid_replay/);
    assert.throws(()=>replay(fixture,{...short,ticks:short.ticks+1}),/invalid_replay/);
    assert.throws(()=>replay(fixture,{...short,actions:[{tick:0,i:99999,sign:1},...short.actions]}),/invalid_replay/);
    assert.throws(()=>replay(fixture,{...short,actions:[{tick:0,i:0,sign:1,target:3},...short.actions]}),/invalid_replay/);
    assert.throws(()=>replay(fixture,{...short,actions:[{tick:-1,depart:true},...short.actions]}),/invalid_replay/);
});
test('Rules 2 reward fewer rotations, new tracks, stations and time remaining at departure',()=>{
    const config={...fixture,rules:2},short=solve(config),fast=replay(config,short);
    // Four useless rotations on an unused or reusable corner return the same tile.
    const board=boardFor(config),i=[...board.grid].findIndex((v,i)=>'0123'.includes(v)&&!board.sw?.[i]);
    const waste={...short,actions:[...Array.from({length:4},()=>({tick:0,i,sign:1})),...short.actions]};
    const inefficient=replay(config,waste);
    assert.equal(inefficient.fields,fast.fields);assert.equal(inefficient.moves,fast.moves+4);assert.ok(inefficient.points<fast.points);
    const delayed={ticks:short.ticks+80,actions:short.actions.map(e=>e.depart?{...e,tick:80}:e)};
    const slow=replay(config,delayed);assert.equal(slow.seconds,fast.seconds-2);assert.equal(slow.points,fast.points-8);
    const automatic={ticks:short.ticks+1681,actions:short.actions.filter(e=>!e.depart)};
    // Floating point count advances using the same actual loop as the replay.
    let remain=42,wait=0;while(remain>0){remain=Math.max(0,remain-TICK);wait++;}automatic.ticks=short.ticks+wait;
    assert.equal(replay(config,automatic).timeBonus,0);
    const long=replay(config,solve(config,true));assert.ok(long.fields>fast.fields);assert.ok(long.station);assert.ok(long.points>fast.points);
    assert.equal(fast.points,fast.fields*10+fast.efficiency+fast.timeBonus);
    assert.equal(replay(fixture,short).points,170);
});
test('Countdown auto departure matches fixed tick server simulation',()=>{
    const proof=solve(fixture);proof.actions.pop();
    let remaining=42,wait=0;while(remaining>0){remaining=Math.max(0,remaining-TICK);wait++;}
    proof.ticks+=wait;
    assert.equal(replay(fixture,proof).points,170);
});
async function open(options){const server=createServer(options);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;return {server,base,close:()=>new Promise(r=>server.close(r))};}
async function req(base,path,{method='GET',token,data,origin}={}){
    const headers={};if(token)headers.Authorization='Bearer '+token;if(data!==undefined)headers['Content-Type']='application/json';if(origin)headers.Origin=origin;
    const response=await fetch(base+'/api'+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data)});
    return {status:response.status,body:response.status===204?null:await response.json(),headers:response.headers};
}
test('End-to-end daily, seasonal and private duels; best score, duplicate, privacy and persistence',async()=>{
    const dir=mkdtempSync(join(tmpdir(),'switchyard-online-')),dbPath=join(dir,'test.db');
    // Select a deterministic test date that has one train and an optional route.
    let date=new Date('2026-12-01T10:00:00Z');while(dailyConfig(date.toISOString().slice(0,10)).level!==6)date=new Date(date.getTime()+86400000);
    let listener=await open({dbPath,clock:()=>date});
    try{
        let {base}=listener;
        assert.equal((await req(base,'/health')).status,200);
        assert.equal((await req(base,'/v1/daily')).status,401);
        const a=(await req(base,'/v1/players',{method:'POST',data:{}})).body,b=(await req(base,'/v1/players',{method:'POST',data:{}})).body,c=(await req(base,'/v1/players',{method:'POST',data:{}})).body;
        assert.notEqual(a.token,b.token);assert.notEqual(a.alias,b.alias);
        assert.equal((await req(base,'/v1/daily',{token:a.token,origin:'https://example.net'})).status,403);
        assert.equal((await req(base,'/v1/daily',{method:'OPTIONS',origin:'https://appassets.androidplatform.net'})).headers.get('access-control-allow-origin'),'https://appassets.androidplatform.net');
        const da=(await req(base,'/v1/daily',{token:a.token})).body,db=(await req(base,'/v1/daily',{token:b.token})).body;
        assert.deepEqual(da.config,db.config);assert.equal(da.rows.length,0);
        const post=(token,config,proof)=>req(base,'/v1/results',{method:'POST',token,data:{id:config.id,proof,points:999999999}});
        assert.equal((await post(a.token,da.config,{ticks:5,actions:[]})).status,422);
        const short=solve(da.config),long=solve(da.config,true);
        const first=(await post(a.token,da.config,short)).body,dup=(await post(a.token,da.config,short)).body;
        assert.equal(first.improved,true);assert.ok(first.result.points<999999999);assert.equal(dup.improved,false);
        await post(b.token,da.config,long);
        const ranking=(await req(base,'/v1/daily',{token:a.token})).body;
        assert.equal(ranking.rows.length,2);assert.equal(ranking.rows[0].alias,b.alias);assert.equal(ranking.standings.length,2);assert.equal(ranking.standings[0].rounds,1);
        const created=(await req(base,'/v1/duels',{token:a.token,method:'POST',data:{level:6,difficulty:'normal'}})).body;
        assert.equal(created.players.length,1);
        const code=created.config.code;
        assert.equal((await req(base,'/v1/duels/'+code,{token:c.token})).status,404);
        const joined=(await req(base,'/v1/duels/'+code+'/join',{method:'POST',token:b.token,data:{}})).body;
        assert.deepEqual(joined.config,created.config);assert.equal(joined.players.length,2);
        assert.equal((await req(base,'/v1/duels/'+code+'/join',{method:'POST',token:c.token,data:{}})).status,409);
        assert.equal((await post(c.token,created.config,solve(created.config))).status,404);
        assert.equal((await post(a.token,created.config,solve(created.config))).status,200);
        assert.equal((await post(b.token,joined.config,solve(joined.config,true))).status,200);
        const complete=(await req(base,'/v1/duels/'+code,{token:a.token})).body;
        assert.ok(complete.players.every(p=>p.result));assert.ok(complete.players[1].result.points>complete.players[0].result.points);
        await listener.close();listener=await open({dbPath,clock:()=>date});base=listener.base;
        const persisted=(await req(base,'/v1/duels/'+code,{token:b.token})).body;
        assert.deepEqual(persisted,complete);
        assert.equal((await req(base,'/v1/daily',{token:a.token})).body.rows.length,2);
        assert.equal((await req(base,'/v1/me',{method:'DELETE',token:a.token})).status,200);
        assert.equal((await req(base,'/v1/me',{token:a.token})).status,401);
        assert.equal((await req(base,'/v1/daily',{token:b.token})).body.rows.length,1);
        assert.equal((await req(base,'/v1/duels/'+code,{token:b.token})).status,404);
    }finally{await listener.close();rmSync(dir,{recursive:true,force:true});}
});

// A three-train route exercises dynamic switch timing, occupancy, repeated
// segments and the gate. This solver uses the generated route itinerary; the
// verifier does not follow or trust it, only the actual track actions.
function solveFleet(config){
    const board=boardFor(config),tiles=[...board.grid].map(v=>v==='.'?-1:Number(v)),actions=[];
    const fleet=board.services.map((route,id)=>({route,id,pos:-.58,edge:0,cursor:0,waiting:board.start*board.w,from:3,release:(5-(config.level-7)*.18)*({easy:1.25,normal:1,hard:.85}[config.difficulty])*id,exiting:false,arrived:false}));
    const speed=(.94+config.level*.071)*({easy:.75,normal:1,hard:1.35}[config.difficulty]),blocks=new Map();let elapsed=0,bridge=false,tick=0;
    const dx=[0,1,0,-1],dy=[-1,0,1,0];
    function plan(){
        const goals=new Map();
        for(const f of fleet){if(f.exiting)continue;for(let j=f.cursor;j<f.route.path.length;j++){const i=f.route.path[j];if(!goals.has(i))goals.set(i,Number(f.route.turns[j]));}}
        for(const [i,need] of goals){if(blocks.has(i))continue;let count=0;while(tiles[i]!==need){assert.ok(count++<4);actions.push({tick,i,sign:1});const v=tiles[i];tiles[i]=board.sw?.[i]?board.sw[i].find(t=>t!==v):v<4?(v+1)%4:9-v;}}
    }
    plan();actions.push({tick:0,depart:true});
    while(!fleet.every(f=>f.arrived)){
        assert.ok(tick<24000);elapsed+=TICK;tick++;
        for(const f of fleet){
            if(f.arrived||elapsed<f.release)continue;
            f.pos+=TICK*speed*(.58+Math.min(elapsed-f.release,.84)*.5);
            for(const [i,b] of blocks)if(b.id===f.id&&f.pos>=b.until)blocks.delete(i);
            while(f.pos>=f.edge&&!f.exiting){
                const i=f.waiting,v=tiles[i],a=v%4,b=(a+(v>=4?2:1))%4;
                assert.ok(!blocks.has(i));assert.ok(v>=0);assert.ok(f.from===a||f.from===b);assert.equal(i,f.route.path[f.cursor]);f.cursor++;
                if(i===board.gate?.key&&f.id===board.gate.from)bridge=true;if(i===board.gate?.bridge)assert.ok(bridge);
                f.edge+=v>=4?1:Math.PI/4;blocks.set(i,{id:f.id,until:f.edge+.99});
                const out=a===f.from?b:a,x=i%board.w+dx[out],y=Math.floor(i/board.w)+dy[out];f.from=(out+2)%4;
                if(x===board.w&&y===f.route.end)f.exiting=true;else f.waiting=y*board.w+x;
            }
            if(f.exiting&&f.pos>=f.edge+1.27)f.arrived=true;
        }
        if(!fleet.every(f=>f.exiting))plan();
    }
    return {ticks:tick,actions};
}
test('Multi-train replay verifies gate and repeated loop using dynamic legal switch changes',()=>{
    const config={level:19,seed:23,difficulty:'normal'},proof=solveFleet(config);
    const result=replay(config,proof),l=boardFor(config);
    assert.equal(result.bridge,true);
    assert.equal(result.points,l.services.reduce((total,s)=>total+new Set(s.path).size,0)*10+100);
    const firstDynamic=proof.actions.findIndex(a=>a.tick>0);assert.ok(firstDynamic>=0);
    const broken={...proof,actions:proof.actions.filter((a,i)=>i!==firstDynamic)};
    assert.throws(()=>replay(config,broken),/invalid_replay/);
});

test('Family rooms isolate one match, verify scores, reject free text and expire without a persisted profile',async()=>{
    const {DatabaseSync}=require('node:sqlite');
    const dir=mkdtempSync(join(tmpdir(),'switchyard-family-')),dbPath=join(dir,'test.db');
    let date=new Date('2026-12-01T10:00:00Z');
    let listener=await open({dbPath,clock:()=>date});
    try{
        let {base}=listener;const call=(path,options)=>req(base,'/v1/family/'+path,options);
        const daily=await call('daily');assert.equal(daily.status,200);assert.deepEqual(daily.body.config,{...dailyConfig('2026-12-01'),family:true});
        assert.equal((await call('create',{method:'POST',data:{level:6,difficulty:'normal',name:'test'}})).status,400);
        const a=(await call('create',{method:'POST',data:{level:6,difficulty:'normal'}})).body;
        assert.match(a.token,/^[0-9a-f]{64}$/);assert.equal(a.seat,1);assert.deepEqual(a.results,[null]);
        assert.equal((await call('room')).status,404);
        assert.equal((await call('daily',{token:a.token})).status,400);
        assert.equal((await req(base,'/v1/me',{token:a.token})).status,401);
        const b=(await call('join',{method:'POST',data:{code:a.config.code}})).body;
        assert.equal(b.seat,2);assert.notEqual(b.token,a.token);assert.deepEqual(b.config,a.config);
        assert.equal((await call('join',{method:'POST',data:{code:a.config.code}})).status,409);
        const proof=solve(a.config);
        assert.equal((await call('result',{method:'POST',token:a.token,data:{proof,points:999}})).status,400);
        assert.equal((await call('result',{method:'POST',token:a.token,data:{proof:{ticks:5,actions:[]}}})).status,422);
        const first=await call('result',{method:'POST',token:a.token,data:{proof}});assert.equal(first.status,200);assert.ok(first.body.result.points>0);
        const second=await call('result',{method:'POST',token:b.token,data:{proof:solve(b.config)}});assert.equal(second.status,200);
        const view=await call('room',{token:a.token});assert.equal(view.status,200);assert.ok(view.body.results.every(Boolean));assert.deepEqual(Object.keys(view.body).sort(),['config','expiresAt','results','seat']);
        const db=new DatabaseSync(dbPath);try{for(const t of ['players','duels','results','campaign_backups','google_identities','player_sessions'])assert.equal(db.prepare('SELECT count(*) n FROM '+t).get().n,0);}finally{db.close();}
        assert.equal((await call('room',{method:'DELETE',token:b.token})).status,200);assert.equal((await call('room',{token:a.token})).status,404);
        const c=(await call('create',{method:'POST',data:{level:0,difficulty:'easy'}})).body;
        date=new Date(date.getTime()+2*60*60*1000);assert.equal((await call('room',{token:c.token})).status,404);
        const d=(await call('create',{method:'POST',data:{level:0,difficulty:'easy'}})).body;
        await listener.close();listener=await open({dbPath,clock:()=>date});base=listener.base;
        assert.equal((await call('room',{token:d.token})).status,404);
    }finally{await listener.close();rmSync(dir,{recursive:true,force:true});}
});


test('Versioned online scoring isolates daily standings and preserves legacy duels; new family room rejects old clients',async()=>{
    let date=new Date('2026-12-01T10:00:00Z');while(dailyConfig(date.toISOString().slice(0,10)).level!==6)date=new Date(date.getTime()+86400000);
    const listener=await open({clock:()=>date});const {base}=listener;
    try{
        const a=(await req(base,'/v1/players',{method:'POST',data:{}})).body,b=(await req(base,'/v1/players',{method:'POST',data:{}})).body;
        let old=(await req(base,'/v1/daily',{token:a.token})).body.config,modern=(await req(base,'/v1/daily?rules=2',{token:a.token})).body.config;
        assert.equal(modern.rules,2);assert.equal(old.seed,modern.seed);assert.notEqual(old.id,modern.id);
        const proof=solve(old);const result=(path,id,token=a.token)=>req(base,path,{method:'POST',token,data:{id,proof}});
        const legacy=await result('/v1/results',old.id);assert.equal(legacy.status,200);
        assert.equal((await result('/v1/results',modern.id)).status,426);
        let v2=await result('/v1/results?rules=2',modern.id,b.token);assert.equal(v2.status,200);assert.ok(v2.body.result.points>legacy.body.result.points);
        assert.equal((await req(base,'/v1/daily',{token:a.token})).body.rows[0].alias,a.alias);
        assert.equal((await req(base,'/v1/daily?rules=2',{token:a.token})).body.rows[0].alias,b.alias);
        assert.equal((await req(base,'/v1/daily?rules=2',{token:a.token})).body.standings.length,1);
        const legacyDuel=(await req(base,'/v1/duels',{method:'POST',token:a.token,data:{level:0,difficulty:'normal'}})).body.config;
        const newDuel=(await req(base,'/v1/duels?rules=2',{method:'POST',token:a.token,data:{level:0,difficulty:'normal'}})).body.config;
        assert.equal((await req(base,'/v1/duels/'+newDuel.code+'/join',{method:'POST',token:b.token,data:{}})).status,426);
        assert.equal((await req(base,'/v1/duels/'+newDuel.code+'/join?rules=2',{method:'POST',token:b.token,data:{}})).status,200);
        assert.equal((await req(base,'/v1/duels/'+legacyDuel.code+'/join?rules=2',{method:'POST',token:b.token,data:{}})).status,200);
        assert.equal((await req(base,'/v1/duels',{token:b.token})).body.duels.length,1);
        assert.equal((await req(base,'/v1/duels?rules=2',{token:b.token})).body.duels.length,2);
        const room=(await req(base,'/v1/family/create?rules=2',{method:'POST',data:{level:0,difficulty:'normal'}})).body;
        assert.equal(room.config.rules,2);assert.equal((await req(base,'/v1/family/join',{method:'POST',data:{code:room.config.code}})).status,426);
        const guest=(await req(base,'/v1/family/join?rules=2',{method:'POST',data:{code:room.config.code}})).body;
        const solution=solve(room.config),r=await req(base,'/v1/family/result?rules=2',{method:'POST',token:guest.token,data:{proof:solution}});
        assert.equal(r.status,200);assert.equal(r.body.result.points,replay(room.config,solution).points);
        assert.equal((await req(base,'/v1/family/result',{method:'POST',token:guest.token,data:{proof:solution}})).status,426);
    }finally{await listener.close();}
});
test('Rules 3 reserve attempts, charge abandoned attempts and protect scores across server restart',async()=>{
    const dir=mkdtempSync(join(tmpdir(),'switchyard-attempts-')),dbPath=join(dir,'test.db');
    let date=new Date('2026-12-01T10:00:00Z');while(dailyConfig(date.toISOString().slice(0,10)).level!==6)date=new Date(date.getTime()+86400000);
    let listener=await open({dbPath,clock:()=>date});
    try{
        let base=listener.base;
        const {token}= (await req(base,'/v1/players',{method:'POST',data:{}})).body;
        const get=path=>req(base,path+'?rules=3',{token});
        const post=(path,data)=>req(base,path+'?rules=3',{token,data,method:'POST'});
        const cfg=(await get('/v1/daily')).body.config,id=cfg.id,proof=solve(cfg);
        assert.equal(cfg.rules,3);
        const a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
        assert.equal((await post('/v1/results',{id,attempt:a,proof})).status,409);
        assert.equal((await post('/v1/attempts',{id,attempt:a})).body.failures,1);
        assert.equal((await post('/v1/attempts',{id,attempt:a})).body.failures,1);
        assert.equal((await post('/v1/attempts',{id,attempt:b})).body.failures,2);
        assert.equal((await post('/v1/results',{id,attempt:a,proof})).status,409);
        assert.equal((await post('/v1/results',{id,attempt:b,proof:{ticks:1,actions:[]}})).status,422);
        const won=(await post('/v1/results',{id,attempt:b,proof})).body.result;
        assert.equal(won.failures,1);assert.equal(won.points,won.rawPoints-100);
        assert.deepEqual((await post('/v1/results',{id,attempt:b,proof})).body.result,won);
        assert.equal((await post('/v1/attempts',{id,attempt:c})).body.failures,2);
        await listener.close();listener=await open({dbPath,clock:()=>date});base=listener.base;
        assert.equal((await get('/v1/daily')).body.own.points,Math.max(0,won.rawPoints-200));
        assert.equal((await post('/v1/attempts/live',{id,attempt:c,phase:'failed',progress:0})).body.failures,2);
        assert.equal((await post('/v1/results',{id,attempt:c,proof})).status,409);
        assert.equal((await req(base,'/v1/results?rules=2',{token,method:'POST',data:{id,proof}})).status,426);
        assert.equal((await req(base,'/v1/daily?rules=2',{token})).body.rows.length,0);
    }finally{await listener.close();rmSync(dir,{recursive:true,force:true});}
});
test('Version 3 family live status is seat-bound, bounded and only completed replays finish',async()=>{
    let date=new Date('2026-12-01T10:00:00Z');const listener=await open({clock:()=>date});try{
        const base=listener.base,post=(path,data,token)=>req(base,'/v1/family/'+path+'?rules=3',{method:'POST',token,data});
        const a=(await post('create',{level:6,difficulty:'normal'})).body;
        const b=(await post('join',{code:a.config.code})).body;
        const att='d'.repeat(32),attB='e'.repeat(32);
        await post('attempt',{attempt:att},a.token);await post('attempt',{attempt:attB},b.token);
        assert.equal((await post('live',{attempt:att,phase:'running',progress:35},a.token)).status,200);
        const other=(await post('live',{attempt:attB,phase:'planning',progress:0},b.token)).body;
        assert.deepEqual(other.live[0],{phase:'running',progress:35});
        assert.equal((await post('live',{attempt:attB,phase:'finished',progress:100},b.token)).status,400);
        assert.equal((await post('live',{attempt:att,phase:'running',progress:70},b.token)).status,409);
        date=new Date(date.getTime()+16000);
        const stale=(await post('live',{attempt:attB,phase:'planning',progress:0},b.token)).body;
        assert.equal(stale.live[0].phase,'away');
        const result=(await post('result',{attempt:att,proof:solve(a.config)},a.token)).body;
        assert.equal(result.live[0].phase,'finished');assert.equal(result.result.failures,0);
        const logged=(await post('live',{attempt:attB,phase:'running',progress:22},b.token)).body;
        assert.equal(logged.live[0].phase,'finished');assert.ok(logged.results[0].points>0);
        assert.equal((await post('live',{attempt:att,phase:'running',progress:20},'f'.repeat(64))).status,404);
    }finally{await listener.close();}
});
