'use strict';
// v3 only: reserve each attempt before play. An unfinished reservation counts
// as one failure; a verified winning replay removes precisely that reservation's
// provisional charge. Thus resetting/closing the official client cannot erase it.
// This does not claim to prove a human solved a puzzle rather than scripted it.
const PENALTY=100, MAX_FAILURES=1000000, LIVE_TTL=15000;
const attemptOK=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const fresh=()=>({attempt:null,status:'idle',failures:0,best:null,last:null});
function start(s,attempt){
    if(s.attempt===attempt)return s; // Idempotent retry of a lost HTTP response.
    if(s.failures>=MAX_FAILURES)return null;
    return {...s,attempt,status:'open',failures:s.failures+1,last:null};
}
function accept(s,attempt,result){
    if(s.attempt!==attempt||s.status!=='open')return null;
    const best=!s.best||result.points>s.best.points||(result.points===s.best.points&&result.moves<s.best.moves)?{points:result.points,moves:result.moves,stars:result.stars}:s.best;
    return {...s,status:'won',failures:s.failures-1,best,last:result};
}
function abandon(s){return s.status==='open'?{...s,status:'failed'}:s;}
function score(raw,failures){return raw?{...raw,rawPoints:raw.points,penalty:Math.min(raw.points,failures*PENALTY),failures,points:Math.max(0,raw.points-failures*PENALTY)}:null;}
function receipt(s){return {attempt:s.attempt,status:s.status,failures:s.failures,best:score(s.best,s.failures)};}
function progressOK(b){return ['planning','running','paused','failed'].includes(b.phase)&&Number.isInteger(b.progress)&&b.progress>=0&&b.progress<=99;}
function live(s,value,now){
    if(s.status==='won')return {phase:'finished',progress:100};
    if(s.status==='failed')return {phase:'failed',progress:null};
    if(s.status==='open'){
        if(value?.attempt===s.attempt&&now-value.at<=LIVE_TTL)return {phase:value.phase,progress:value.phase==='running'||value.phase==='paused'?value.progress:null};
        return {phase:'away',progress:null};
    }
    return {phase:'waiting',progress:null};
}
module.exports={PENALTY,LIVE_TTL,attemptOK,fresh,start,accept,abandon,score,receipt,progressOK,live};
