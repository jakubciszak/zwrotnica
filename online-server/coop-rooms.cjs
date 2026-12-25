'use strict';
// Private, account-free shared simulation. No durable rows, messages or profiles.
const {createHash,randomBytes,randomInt}=require('node:crypto');
const {createSimulation,MAX_TICKS,MAX_ACTIONS,TICK}=require('./replay.cjs');
const TTL=2*60*60*1000,MAX_ROOMS=250,AWAY=5000,TICK_MS=TICK*1000;
const hash=t=>createHash('sha256').update(t).digest('hex');
const shape=(b,keys)=>Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
function createCoopRooms({body,error,limited,clock}){
    const rooms=new Map(), seats=new Map();
    function drop(room){clearTimeout(room.timer);rooms.delete(room.code);for(const s of room.seats)seats.delete(s.key);}
    function prune(now){for(const room of rooms.values())if(room.until<=now.getTime())drop(room);}
    function seat(room,now){
        const token=randomBytes(32).toString('hex'),s={key:hash(token),ready:false,departReady:false,seen:now.getTime(),seq:0};
        room.seats.push(s);seats.set(s.key,{room,s});return token;
    }
    const current=(room,s)=>seats.get(s.key)?.room===room&&room.until>clock().getTime();
    function auth(req){
        const token=String(req.headers.authorization||'').match(/^Bearer ([0-9a-f]{64})$/)?.[1];
        const found=token&&seats.get(hash(token));if(!found||!current(found.room,found.s))throw error(404,'coop_unavailable');return found;
    }
    function anonymous(req){if(req.headers.authorization)throw error(400,'family_no_profile');}
    function pause(room,reason){
        room.phase='paused';room.reason=reason;
        for(const s of room.seats){s.ready=false;s.departReady=false;}
    }
    function advance(room,now){
        const t=now.getTime();
        if(room.phase==='lobby'||room.phase==='paused'){
            for(const s of room.seats)if(t-s.seen>AWAY)s.ready=false;
            return;
        }
        if(room.phase!=='active')return;
        // Simulate only until the first absent seat's cut-off. Reconnecting
        // players cannot retroactively advance a train while their partner was away.
        const cutoff=Math.min(...room.seats.map(s=>s.seen+AWAY)),until=Math.min(t,cutoff);
        const ticks=Math.min(MAX_TICKS-room.ticks,Math.max(0,Math.floor((until-room.last)/TICK_MS)));
        try{
            for(let i=0;i<ticks;i++){
                room.sim.step();room.ticks++;room.last+=TICK_MS;
                if(room.sim.mode()!=='count'&&room.seats.some(s=>s.departReady))for(const s of room.seats)s.departReady=false;
                if(room.sim.mode()==='won'){room.phase='won';room.result=room.sim.result();return;}
            }
        }catch{room.phase='lost';room.reason='track';return;}
        if(room.ticks>=MAX_TICKS){room.phase='lost';room.reason='time';return;}
        if(t>cutoff)pause(room,'away');
    }
    function view(room,s,now){
        const t=now.getTime();
        return {
            code:room.code,seat:room.seats.indexOf(s)+1,seq:s.seq,
            level:room.config.level,difficulty:room.config.difficulty,seed:room.config.seed,
            phase:room.phase,reason:room.reason,board:room.board,
            state:room.sim.snapshot(),result:room.result,
            players:room.seats.map(p=>({ready:p.ready,departReady:room.phase==='active'&&room.sim.mode()==='count'&&p.departReady,present:t-p.seen<=AWAY})),
            expiresAt:new Date(room.until).toISOString()
        };
    }
    async function route({req,path,send,now,ip}){
        if(!path.startsWith('/v1/family/coop/'))return false;
        prune(now);
        // Separate bounded budget for short state polling; ordinary online
        // profile, score and family-duel limits remain unchanged.
        if(limited('coop-ip:'+ip,600,now))throw error(429,'rate_limited');
        if(path==='/v1/family/coop/create'&&req.method==='POST'){
            anonymous(req);
            if(limited('coop-create:'+ip,8,now,3600000)||rooms.size>=MAX_ROOMS)throw error(429,'rate_limited');
            const b=await body(req);
            if(!shape(b,['level','difficulty'])||!Number.isInteger(b.level)||b.level<0||b.level>7||!['easy','normal','hard'].includes(b.difficulty))throw error(400,'invalid_level');
            if(rooms.size>=MAX_ROOMS)throw error(429,'rate_limited');
            const at=clock(),code=randomBytes(8).toString('hex'),config={level:b.level,seed:randomInt(0,2**32),difficulty:b.difficulty,rules:3};
            const sim=createSimulation(config),room={code,config,sim,board:sim.board(),seats:[],until:at.getTime()+TTL,phase:'lobby',reason:null,result:null,last:at.getTime(),ticks:0,actions:0};
            rooms.set(code,room);room.timer=setTimeout(()=>drop(room),TTL);room.timer.unref();const token=seat(room,at);
            send(201,{token,...view(room,room.seats[0],at)});return true;
        }
        if(path==='/v1/family/coop/join'&&req.method==='POST'){
            anonymous(req);
            if(limited('coop-join:'+ip,30,now))throw error(429,'rate_limited');
            const b=await body(req);
            if(!shape(b,['code'])||typeof b.code!=='string'||!(/^[0-9a-f]{16}$/).test(b.code))throw error(400,'invalid_code');
            const room=rooms.get(b.code),at=clock();if(!room||room.until<=at.getTime())throw error(404,'coop_unavailable');
            if(room.seats.length!==1)throw error(409,'coop_full');
            const token=seat(room,at);send(200,{token,...view(room,room.seats[1],at)});return true;
        }
        const {room,s}=auth(req);
        if(limited('coop-seat:'+s.key,180,now))throw error(429,'rate_limited');
        if(path==='/v1/family/coop/room'&&req.method==='DELETE'){drop(room);send(200,{deleted:true});return true;}
        if(path==='/v1/family/coop/room'&&req.method==='GET'){
            const at=clock();advance(room,at);s.seen=at.getTime();send(200,view(room,s,at));return true;
        }
        if(path==='/v1/family/coop/action'&&req.method==='POST'){
            const b=await body(req),at=clock();
            if(!current(room,s))throw error(404,'coop_unavailable');
            if(!Number.isSafeInteger(b.seq)||b.seq<1||!['ready','pause','depart','rotate'].includes(b.type)||!shape(b,b.type==='rotate'?['seq','type','tile','sign','expected']:['seq','type']))throw error(400,'invalid_action');
            advance(room,at);s.seen=at.getTime();
            if(b.seq===s.seq){send(200,view(room,s,at));return true;}
            if(b.seq!==s.seq+1)throw error(409,'stale_action');
            if(room.phase==='won'||room.phase==='lost')throw error(409,'coop_finished');
            if(b.type==='ready'){
                if(!['lobby','paused'].includes(room.phase))throw error(409,'coop_active');
                s.ready=true;
                if(room.seats.length===2&&room.seats.every(p=>p.ready&&at.getTime()-p.seen<=AWAY)){
                    if(room.phase==='lobby')room.sim.beginPlanning();
                    room.phase='active';room.reason=null;room.last=at.getTime();
                    for(const p of room.seats){p.ready=false;p.departReady=false;}
                }
            }else if(b.type==='depart'){
                if(room.phase!=='active'||room.sim.mode()!=='count')throw error(409,'coop_not_planning');
                s.departReady=true;
                if(room.seats.length===2&&room.seats.every(p=>p.departReady&&at.getTime()-p.seen<=AWAY)){
                    room.sim.action({tick:room.ticks,depart:true});
                    for(const p of room.seats)p.departReady=false;
                }
            }else if(b.type==='pause'){
                if(room.phase!=='active')throw error(409,'coop_inactive');
                pause(room,'player');
            }else{
                if(room.phase!=='active')throw error(409,'coop_inactive');
                if(!Number.isSafeInteger(b.tile)||b.tile<0||b.tile>=room.board.w*room.board.h||![-1,1].includes(b.sign)||!Number.isInteger(b.expected)||b.expected<0||b.expected>5)throw error(400,'invalid_action');
                const owner=b.tile%room.board.w<Math.ceil(room.board.w/2)?0:1;
                if(room.seats[owner]!==s)throw error(403,'wrong_zone');
                const state=room.sim.snapshot();
                if(state.tiles[b.tile]!==b.expected)throw error(409,'stale_tile');
                if(room.actions>=MAX_ACTIONS)throw error(409,'coop_action_limit');
                try{room.sim.action({tick:room.ticks,i:b.tile,sign:b.sign});}catch{throw error(409,'track_locked');}
                room.actions++;
                if(room.sim.mode()==='count')for(const p of room.seats)p.departReady=false;
            }
            s.seq=b.seq;send(200,view(room,s,at));return true;
        }
        throw error(404,'not_found');
    }
    return {route,prune,clear(){for(const room of rooms.values())drop(room);seats.clear();}};
}
module.exports={createCoopRooms,AWAY,TTL};
