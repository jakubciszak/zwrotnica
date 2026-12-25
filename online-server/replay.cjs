'use strict';
// Online v1 uses the existing generator and train rules with fixed 25 ms ticks.
// A successful replay is a valid solution, not proof it was solved by a human.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const {generateLevel,timetable,routeScore}=vm.runInNewContext(readFileSync(join(__dirname,'../levels.js'),'utf8')+'\n({generateLevel,timetable,routeScore})');
const TICK=.025, MAX_TICKS=24000, MAX_ACTIONS=2048;
function seededRandom(seed){return ()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32;}
function boardFor(config){return generateLevel(config.level,seededRandom(config.seed));}
function fail(){throw new Error('invalid_replay');}
function createSimulation(config){
    const l=boardFor(config),tiles=[...l.grid].map(v=>v==='.'?-1:Number(v)),t=timetable(config.level,config.difficulty);
    const dx=[0,1,0,-1],dy=[-1,0,1,0],occupied=new Map();
    const fleet=l.services.map((route,id)=>({id,route,release:t.spacing*id,arrived:false,exiting:false,pos:-.58,edge:0,tile:null,passed:new Set(),next:{i:l.start*l.w,from:3}}));
    let mode='ready',remaining=t.limit,departureRemaining=0,elapsed=0,moves=0,station=false,bridge=false,finished=false,ticks=0;
    function step(){
        ticks++;
        if(mode==='count'){
            remaining=Math.max(0,remaining-TICK);
            if(!remaining)mode='run';
            return;
        }
        if(mode!=='run')return;
        elapsed+=TICK;
        for(const f of fleet){
            if(f.arrived||elapsed<f.release)continue;
            f.pos+=TICK*t.speed*(.58+Math.min(elapsed-f.release,.84)*.5);
            for(const [i,block] of occupied)if(block.train===f.id&&f.pos>=block.clearAt)occupied.delete(i);
            while(f.pos>=f.edge&&!f.exiting){
                const {i,from}=f.next,v=tiles[i],a=v%4,b=(a+(v>=4?2:1))%4;
                if(i===-2||(i===l.gate?.bridge&&!bridge)||occupied.has(i)||v<0||v===undefined||(from!==a&&from!==b))fail();
                const out=a===from?b:a;f.tile=i;
                f.edge+=v>=4?1:Math.PI/4;
                if(!f.passed.has(i)){
                    f.passed.add(i);
                    if(i===l.bonus&&f.id===l.detour.train)station=true;
                    if(i===l.gate?.key&&f.id===l.gate.from)bridge=true;
                }
                occupied.set(i,{train:f.id,clearAt:f.edge+.99});
                const x=i%l.w+dx[out],y=Math.floor(i/l.w)+dy[out];
                if(x===l.w&&y===f.route.end)f.exiting=true;
                else if(x===l.w&&fleet.some(other=>other.route.end===y))f.next={i:-2,from:3};
                else f.next={i:x<0||y<0||x>=l.w||y>=l.h?-1:y*l.w+x,from:(out+2)%4};
                if(fleet.every(other=>other.exiting))finished=true;
            }
            if(f.exiting&&f.pos>=f.edge+1.27){
                f.arrived=true;f.pos=f.edge+1.27;
                if(fleet.every(other=>other.arrived))mode='won';
            }
        }
    }
    function action(event){
        if(finished||mode==='won')fail();
        if(event.depart===true&&Object.keys(event).length===2){
            if(mode!=='ready'&&mode!=='count')fail();
            departureRemaining=remaining;mode='run';remaining=0;
        }else{
            const {i,sign}=event;
            if(Object.keys(event).length!==3||!Number.isSafeInteger(i)||i<0||i>=tiles.length||![-1,1].includes(sign)||tiles[i]<0||occupied.has(i)||i===l.gate?.bridge)fail();
            const v=tiles[i];
            tiles[i]=l.sw?.[i]?l.sw[i].find(x=>x!==v):v<4?(v+sign+4)%4:9-v;
            moves++;
            if(mode==='ready')mode='count';
        }
    }
    function result(){
        if(mode!=='won')fail();
        const fields=fleet.reduce((total,f)=>total+f.passed.size,0);
        const limit=l.m+(l.detour&&fleet[l.detour.train].passed.has(l.detour.marker)?2:0);
        const score=routeScore({fields,station,bridge,moves,target:limit,remaining:departureRemaining,won:true,rules:config.rules??1});
        return {points:score.total,moves,stars:moves<=limit?3:2,fields,station,bridge,...(config.rules>=2?{efficiency:score.efficiency,seconds:score.seconds,timeBonus:score.timeBonus}:{})};
    }
    return {
        step,action,result,mode:()=>mode,
        beginPlanning(){if(mode!=='ready')fail();mode='count';},
        snapshot(){return {mode,remaining,elapsed,moves,ticks,finished,tiles:[...tiles],occupied:[...occupied.keys()],fleet:fleet.map(f=>({id:f.id,tile:f.arrived?null:f.tile,arrived:f.arrived,exiting:f.exiting,end:f.route.end,passed:f.passed.size})),station,bridge};},
        board(){return {w:l.w,h:l.h,start:l.start,sw:Object.keys(l.sw||{}).map(Number),bonus:l.bonus??null,gate:l.gate?{key:l.gate.key,bridge:l.gate.bridge}:null};}
    };
}
function replay(config,proof){
    if(!proof||!Number.isSafeInteger(proof.ticks)||proof.ticks<1||proof.ticks>MAX_TICKS||!Array.isArray(proof.actions)||proof.actions.length>MAX_ACTIONS)fail();
    const simulation=createSimulation(config);
    let index=0;
    for(let tick=0;tick<proof.ticks;tick++){
        if(simulation.mode()==='won')fail();
        while(index<proof.actions.length&&proof.actions[index]?.tick===tick)simulation.action(proof.actions[index++]);
        if(index<proof.actions.length&&(!Number.isSafeInteger(proof.actions[index]?.tick)||proof.actions[index].tick<tick))fail();
        simulation.step();
    }
    if(index!==proof.actions.length)fail();
    return simulation.result();
}
module.exports={replay,boardFor,createSimulation,MAX_ACTIONS,MAX_TICKS,TICK};
