'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('../online-server/server.cjs');
const {boardFor}=require('../online-server/replay.cjs');
const {TTL,AWAY}=require('../online-server/coop-rooms.cjs');
const {DatabaseSync}=require('node:sqlite');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
test('Private live co-op has one authoritative board, two zones, sequence checks, disconnect pause, valid finish, and no accounts',async()=>{
    let now=new Date('2026-12-01T10:00:00Z');
    const dir=mkdtempSync(join(tmpdir(),'coop-test-')),dbPath=join(dir,'test.db');
    const listener=createServer({dbPath,clock:()=>now});await new Promise(r=>listener.listen(0,'127.0.0.1',r));
    const base='http://127.0.0.1:'+listener.address().port+'/api/v1/family/coop/';
    async function req(path,data,token,method=data?'POST':'GET'){
        const headers={};if(token)headers.Authorization='Bearer '+token;if(data)headers['Content-Type']='application/json';
        const response=await fetch(base+path,{method,headers,body:data?JSON.stringify(data):undefined});return {status:response.status,body:await response.json()};
    }
    const tick=ms=>{now=new Date(now.getTime()+ms);};
    try{
        const a=(await req('create',{level:0,difficulty:'easy'})).body,b=(await req('join',{code:a.code})).body;
        assert.equal(a.seat,1);assert.equal(b.seat,2);assert.deepEqual(a.state.tiles,b.state.tiles);
        assert.equal((await req('room',null,'f'.repeat(64))).status,404);
        assert.equal((await req('join',{code:a.code})).status,409);
        const account=await req('create',{level:0,difficulty:'easy'},'f'.repeat(64));assert.equal(account.status,400);
        let seq=[0,0],tokens=[a.token,b.token];
        async function action(seat,type,extra={},expected=200){
            const r=await req('action',{seq:seq[seat]+1,type,...extra},tokens[seat]);assert.equal(r.status,expected,JSON.stringify(r.body));if(expected===200)seq[seat]++;return r.body;
        }
        let state=await action(0,'ready');assert.equal(state.phase,'lobby');tick(250);
        state=await action(1,'ready');assert.equal(state.phase,'active');assert.equal(state.state.mode,'count');
        const board=boardFor({seed:a.seed,level:a.level,difficulty:a.difficulty});
        const owner=i=>i%board.w<Math.ceil(board.w/2)?0:1;
        const service=board.services[0],left=service.path.find(i=>owner(i)===0),right=service.path.find(i=>owner(i)===1);
        await action(1,'rotate',{tile:left,sign:1,expected:state.state.tiles[left]},403);
        state=await action(0,'depart');assert.equal(state.state.mode,'count');assert.equal(state.players[0].departReady,true);
        const [ra,rb]=await Promise.all([req('action',{seq:seq[0]+1,type:'rotate',tile:left,sign:1,expected:state.state.tiles[left]},a.token),req('action',{seq:seq[1]+1,type:'rotate',tile:right,sign:1,expected:state.state.tiles[right]},b.token)]);
        assert.equal(ra.status,200);assert.equal(rb.status,200);seq[0]++;seq[1]++;
        const same=(await req('room',null,a.token)).body;assert.equal(same.state.moves,2);assert.ok(same.players.every(p=>!p.departReady));
        // Idempotent duplicate request does not rotate twice.
        const dupe=await req('action',{seq:seq[0],type:'rotate',tile:left,sign:1,expected:state.state.tiles[left]},a.token);assert.equal(dupe.body.state.moves,2);
        await action(0,'rotate',{tile:left,sign:1,expected:state.state.tiles[left]},409);
        tick(AWAY+100);
        state=(await req('room',null,a.token)).body;assert.equal(state.phase,'paused');assert.equal(state.reason,'away');
        const pausedTick=state.state.ticks;tick(1000);
        state=(await req('room',null,b.token)).body;assert.equal(state.state.ticks,pausedTick);
        await action(0,'ready');state=await action(1,'ready');assert.equal(state.phase,'active');
        await action(1,'pause');state=(await req('room',null,a.token)).body;assert.equal(state.phase,'paused');
        await action(0,'ready');state=await action(1,'ready');assert.equal(state.phase,'active');
        // Solve via the same legal rotation commands replay validates.
        for(let k=0;k<service.path.length;k++){
            const i=service.path[k],need=Number(service.turns[k]);let guard=0;
            while(state.state.tiles[i]!==need){assert.ok(guard++<4);state=await action(owner(i),'rotate',{tile:i,sign:1,expected:state.state.tiles[i]});}
        }
        state=await action(0,'depart');assert.equal(state.state.mode,'count');assert.equal(state.players[0].departReady,true);
        state=await action(1,'depart');assert.equal(state.state.mode,'run');assert.ok(state.players.every(p=>!p.departReady));
        // Advance the server clock in bounded increments with both seats connected.
        let checkedOccupied=false;
        for(let i=0;i<180&&state.phase==='active';i++){
            tick(500);await req('room',null,a.token);state=(await req('room',null,b.token)).body;
            const occupied=state.state.occupied.find(i=>state.state.tiles[i]>=0);
            if(!checkedOccupied&&occupied!==undefined&&state.phase==='active'&&!state.state.finished){
                await action(owner(occupied),'rotate',{tile:occupied,sign:1,expected:state.state.tiles[occupied]},409);checkedOccupied=true;
            }
        }
        assert.equal(state.phase,'won',JSON.stringify(state));assert.ok(checkedOccupied);assert.ok(state.result.points>0);assert.ok(state.state.fleet.every(t=>t.arrived));
        const other=(await req('room',null,a.token)).body;assert.deepEqual(other.result,state.result);assert.deepEqual(other.state.tiles,state.state.tiles);
        const db=new DatabaseSync(dbPath);assert.equal(db.prepare('SELECT count(*) AS n FROM players').get().n,0);assert.equal(db.prepare('SELECT count(*) AS n FROM results').get().n,0);db.close();
        tick(TTL);assert.equal((await req('room',null,a.token)).status,404);
        // A deliberately disconnected entry rail produces one authoritative
        // team loss (not a client-supplied result), visible to both seats.
        const badA=(await req('create',{level:0,difficulty:'easy'})).body,badB=(await req('join',{code:badA.code})).body;
        await req('action',{seq:1,type:'ready'},badA.token);
        let bad=(await req('action',{seq:1,type:'ready'},badB.token)).body,serial=1;
        const entry=bad.board.start*bad.board.w;
        function receivesWest(v){return v%4===3||(v%4+(v>=4?2:1))%4===3;}
        while(receivesWest(bad.state.tiles[entry])){
            const r=await req('action',{seq:++serial,type:'rotate',tile:entry,sign:1,expected:bad.state.tiles[entry]},badA.token);assert.equal(r.status,200);bad=r.body;
        }
        for(let i=0;i<30&&bad.phase==='active';i++){tick(3000);await req('room',null,badA.token);bad=(await req('room',null,badB.token)).body;}
        assert.equal(bad.phase,'lost');assert.equal(bad.result,null);assert.equal((await req('room',null,badA.token)).body.phase,'lost');
        assert.equal((await req('action',{seq:serial+1,type:'rotate',tile:entry,sign:1,expected:bad.state.tiles[entry]},badA.token)).status,409);
        assert.equal((await req('room',null,badA.token,'DELETE')).status,200);
        assert.equal((await req('room',null,badB.token)).status,404);
    }finally{await new Promise(r=>listener.close(r));rmSync(dir,{recursive:true,force:true});}
});
