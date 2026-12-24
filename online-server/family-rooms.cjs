'use strict';
const {createHash,randomBytes,randomInt}=require('node:crypto');
const TTL=2*60*60*1000,MAX_ROOMS=2500;
const hash=t=>createHash('sha256').update(t).digest('hex');
// No persistent account, aliases, birth date, device ID, user-agent or database.
// Invitation codes and per-room capabilities are unrelated to other matches.
// Only verified scores, not replays, are retained in RAM until the room expires.
function createFamilyRooms({dailyConfig,day,body,error,limited,replay}){
    const rooms=new Map(), seats=new Map();
    function drop(room){clearTimeout(room.timer);rooms.delete(room.code);for(const seat of room.seats)seats.delete(seat.key);}
    function prune(now){for(const room of rooms.values())if(room.until<=now.getTime())drop(room);}
    function seat(room){const token=randomBytes(32).toString('hex'),key=hash(token),s={key,result:null};room.seats.push(s);seats.set(key,{room,s});return token;}
    function view(room,s){return {config:{...room.config,family:true},seat:room.seats.indexOf(s)+1,results:room.seats.map(s=>s.result),expiresAt:new Date(room.until).toISOString()};}
    const shape=(obj,keys)=>Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
    function auth(req){
        const token=String(req.headers.authorization||'').match(/^Bearer ([0-9a-f]{64})$/)?.[1];
        const found=token&&seats.get(hash(token));if(!found)throw error(404,'duel_unavailable');return found;
    }
    function anonymous(req){if(req.headers.authorization)throw error(400,'family_no_profile');}
    async function route({req,path,send,now,ip,requestedRules=1}){
        if(!path.startsWith('/v1/family/'))return false;
        prune(now);
        if(path==='/v1/family/daily'&&req.method==='GET'){
            anonymous(req);send(200,{config:{...dailyConfig(day(now),requestedRules),family:true},date:day(now)});return true;
        }
        if(path==='/v1/family/create'&&req.method==='POST'){
            anonymous(req);
            if(limited('family-create:'+ip,15,now,3600000)||rooms.size>=MAX_ROOMS)throw error(429,'rate_limited');
            const b=await body(req);
            if(!shape(b,['level','difficulty'])||!Number.isInteger(b.level)||b.level<0||b.level>19||!['easy','normal','hard'].includes(b.difficulty))throw error(400,'invalid_level');
            if(rooms.size>=MAX_ROOMS)throw error(429,'rate_limited');
            const code=randomBytes(8).toString('hex'),room={code,until:now.getTime()+TTL,seats:[],config:{id:(requestedRules===2?'f2:':'f:')+code,kind:'duel',code,level:b.level,seed:randomInt(0,2**32),difficulty:b.difficulty,...(requestedRules===2?{rules:2}:{})}};
            rooms.set(code,room);room.timer=setTimeout(()=>drop(room),TTL);room.timer.unref();const token=seat(room);
            send(201,{token,...view(room,room.seats[0])});return true;
        }
        if(path==='/v1/family/join'&&req.method==='POST'){
            anonymous(req);
            if(limited('family-join:'+ip,30,now))throw error(429,'rate_limited');
            const b=await body(req);
            if(!shape(b,['code'])||typeof b.code!=='string'||!(/^[0-9a-f]{16}$/).test(b.code))throw error(400,'invalid_code');
            const room=rooms.get(b.code);if(!room||room.until<=now.getTime())throw error(404,'duel_unavailable');
            if((room.config.rules??1)>requestedRules)throw error(426,'scoring_update_required');
            if(room.seats.length===2)throw error(409,'duel_full');
            const token=seat(room);send(200,{token,...view(room,room.seats[1])});return true;
        }
        if(path==='/v1/family/room'&&req.method==='GET'){
            const {room,s}=auth(req);if((room.config.rules??1)>requestedRules)throw error(426,'scoring_update_required');send(200,view(room,s));return true;
        }
        if(path==='/v1/family/room'&&req.method==='DELETE'){
            const {room}=auth(req);if((room.config.rules??1)>requestedRules)throw error(426,'scoring_update_required');drop(room);send(200,{deleted:true});return true;
        }
        if(path==='/v1/family/result'&&req.method==='POST'){
            const {room,s}=auth(req);
            if((room.config.rules??1)>requestedRules)throw error(426,'scoring_update_required');
            if(limited('family-result:'+s.key,8,now))throw error(429,'rate_limited');
            const b=await body(req);
            if(!shape(b,['proof'])||!b.proof||!shape(b.proof,['ticks','actions']))throw error(400,'invalid_replay');
            if(seats.get(s.key)?.room!==room||room.until<=now.getTime())throw error(404,'duel_unavailable');
            let result;try{result=replay(room.config,b.proof);}catch{throw error(422,'invalid_replay');}
            const {points,moves,stars}=result;
            if(!s.result||points>s.result.points||(points===s.result.points&&moves<s.result.moves))s.result={points,moves,stars};
            send(200,{result:{points,moves,stars},...view(room,s)});return true;
        }
        throw error(404,'not_found');
    }
    return {route,prune,clear(){for(const room of rooms.values())drop(room);seats.clear();}};
}
module.exports={createFamilyRooms};
