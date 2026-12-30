'use strict';
const http=require('node:http');
const {DatabaseSync}=require('node:sqlite');
const {readFileSync,statSync}=require('node:fs');
const {createHash,randomBytes,randomInt}=require('node:crypto');
const {replay}=require('./replay.cjs');
const {createGoogleAuth}=require('./google-auth.cjs');
const {canonical,countryOK,backupFormat,modernBackup,usesBritishExpansion}=require('./cloud-campaign.cjs');
const {createFamilyRooms}=require('./family-rooms.cjs');
const attempts=require('./attempts.cjs');
const {createCoopRooms}=require('./coop-rooms.cjs');
const {routePostcards}=require('./public-postcards.cjs');
const hash=s=>createHash('sha256').update(s).digest('hex');
const day=(date=new Date())=>date.toISOString().slice(0,10);
const DAY=86400000;
const difficulties=['easy','normal','hard'];
const dailyConfig=(date,rules=1)=>{
    const seed=parseInt(hash('switchyard-v1:'+date).slice(0,8),16)>>>0;
    return {id:(rules>1?'d'+rules+':':'d:')+date,kind:'daily',level:seed%20,seed,difficulty:'normal',...(rules>1?{rules}:{})};
};
function createServer({dbPath=':memory:',allowedOrigins=['https://jakubciszak.github.io','https://appassets.androidplatform.net','https://zwrotnica.miedzykodem.dev'],trustProxy=false,clock=()=>new Date(),googleOptions={},playReleaseFile=null,postcardRoot=null}={}){
    const db=new DatabaseSync(dbPath);
    db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
        CREATE TABLE IF NOT EXISTS players(id INTEGER PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, alias TEXT UNIQUE NOT NULL, created TEXT NOT NULL, last_seen TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS duels(code TEXT PRIMARY KEY, host INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            guest INTEGER REFERENCES players(id) ON DELETE SET NULL, level INTEGER NOT NULL, seed INTEGER NOT NULL, difficulty TEXT NOT NULL, created TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS results(challenge TEXT NOT NULL, player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE, points INTEGER NOT NULL, moves INTEGER NOT NULL, stars INTEGER NOT NULL, submitted TEXT NOT NULL,
            PRIMARY KEY(challenge,player));
        CREATE INDEX IF NOT EXISTS result_challenge ON results(challenge,points DESC,moves ASC);
        CREATE TABLE IF NOT EXISTS attempt_state(challenge TEXT NOT NULL, player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE, state TEXT NOT NULL, PRIMARY KEY(challenge,player));
        CREATE TABLE IF NOT EXISTS campaign_backups(player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
            country TEXT NOT NULL, revision INTEGER NOT NULL, save TEXT NOT NULL, PRIMARY KEY(player,country));`);
    // Existing duels retain their original scoring and challenge identifiers.
    if(!db.prepare('PRAGMA table_info(duels)').all().some(c=>c.name==='rules'))db.exec('ALTER TABLE duels ADD COLUMN rules INTEGER NOT NULL DEFAULT 1');
    const st=sql=>db.prepare(sql);
    const showResult=r=>({alias:r.alias,points:r.points,moves:r.moves,stars:r.stars,...(r.failures!==null&&r.failures!==undefined?{failures:r.failures}:{})});
    const getDuel=code=>st('SELECT * FROM duels WHERE code=?').get(code);
    const duelId=d=>(d.rules>1?'f'+d.rules+':':'f:')+d.code;
    const duelConfig=d=>({id:duelId(d),kind:'duel',code:d.code,level:d.level,seed:d.seed,difficulty:d.difficulty,...(d.rules>1?{rules:d.rules}:{})});
    const getAttempt=(id,p)=>{const row=st('SELECT state FROM attempt_state WHERE challenge=? AND player=?').get(id,p);return row?JSON.parse(row.state):attempts.fresh();};
    const putAttempt=(id,p,s,now)=>{
        db.exec('BEGIN');
        try{
            st('INSERT INTO attempt_state(challenge,player,state) VALUES (?,?,?) ON CONFLICT(challenge,player) DO UPDATE SET state=excluded.state').run(id,p,JSON.stringify(s));
            const adjusted=attempts.score(s.best,s.failures);
            if(adjusted)st('INSERT INTO results(challenge,player,points,moves,stars,submitted) VALUES (?,?,?,?,?,?) ON CONFLICT(challenge,player) DO UPDATE SET points=excluded.points,moves=excluded.moves,stars=excluded.stars,submitted=excluded.submitted').run(id,p,adjusted.points,adjusted.moves,adjusted.stars,now.toISOString());
            db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
    };
    const liveProgress=new Map(),liveKey=(id,p)=>id+':'+p;
    const liveView=(id,p,s,now)=>attempts.live(s,liveProgress.get(liveKey(id,p)),now.getTime());
    const duelView=(d,now=clock())=>({config:duelConfig(d),players:[d.host,d.guest].filter(x=>x!==null).map(id=>{
        const p=st('SELECT alias FROM players WHERE id=?').get(id),r=st('SELECT points,moves,stars FROM results WHERE challenge=? AND player=?').get(duelId(d),id);
        if(d.rules===3){const s=getAttempt(duelId(d),id);return {alias:p.alias,result:attempts.score(s.best,s.failures),live:liveView(duelId(d),id,s,now)};}
        return {alias:p.alias,result:r||null};
    })});
    const expires=now=>new Date(now.getTime()-30*DAY).toISOString();
    const buckets=new Map();
    let lastPrune=0;
    function prune(now){
        const t=now.getTime();if(t-lastPrune<3600000)return;lastPrune=t;
        const oldDate=day(new Date(t-120*DAY));
        for(const [key,value] of liveProgress)if(t-value.at>attempts.LIVE_TTL)liveProgress.delete(key);
        db.exec('BEGIN');
        try{
            st("DELETE FROM results WHERE challenge LIKE 'd:%' AND challenge < ?").run('d:'+oldDate);
            st("DELETE FROM results WHERE challenge LIKE 'd2:%' AND challenge < ?").run('d2:'+oldDate);
            st("DELETE FROM results WHERE challenge LIKE 'd3:%' AND challenge < ?").run('d3:'+oldDate);
            st("DELETE FROM attempt_state WHERE challenge LIKE 'd3:%' AND challenge < ?").run('d3:'+oldDate);
            st("DELETE FROM attempt_state WHERE challenge IN (SELECT 'f3:'||code FROM duels WHERE created < ?)").run(expires(now));
            st("DELETE FROM results WHERE challenge IN (SELECT (CASE WHEN rules=3 THEN 'f3:' WHEN rules=2 THEN 'f2:' ELSE 'f:' END)||code FROM duels WHERE created < ?)").run(expires(now));
            st('DELETE FROM duels WHERE created < ?').run(expires(now));
            st('DELETE FROM players WHERE last_seen < ? AND id NOT IN (SELECT player FROM results) AND id NOT IN (SELECT player FROM google_identities)').run(new Date(t-120*DAY).toISOString());
            google.prune(now);
            db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
    }
    function limited(key,max,now,windowMs=60000){
        const t=now.getTime();
        for(const [k,b] of buckets){if(b.until<=t)buckets.delete(k);}
        if(!buckets.has(key)&&buckets.size>=20000)return true;
        const b=buckets.get(key)||{count:0,until:t+windowMs};
        b.count++;buckets.set(key,b);return b.count>max;
    }
    function error(status,code){return Object.assign(new Error(code),{status,code});}
    async function body(req){
        if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))throw error(415,'json_required');
        let size=0,chunks=[];
        for await(const chunk of req){size+=chunk.length;if(size>100000){throw error(413,'body_too_large');}chunks.push(chunk);}
        try{const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!b||typeof b!=='object'||Array.isArray(b))throw 0;return b;}catch{throw error(400,'invalid_json');}
    }
    function auth(req,now){
        const token=String(req.headers.authorization||'').match(/^Bearer ([0-9a-f]{64})$/)?.[1];
        const p=token&&st('SELECT id,alias,EXISTS(SELECT 1 FROM google_identities WHERE player=players.id) AS googleLinked,EXISTS(SELECT 1 FROM player_sessions WHERE player=players.id AND token_hash=?) AS googleSession FROM players WHERE token_hash=? OR id=(SELECT player FROM player_sessions WHERE token_hash=?)').get(hash(token),hash(token),hash(token));
        if(!p)throw error(401,'unauthorized');
        st('UPDATE players SET last_seen=? WHERE id=?').run(now.toISOString(),p.id);return p;
    }
    function getConfig(id,p,now,requestedRules){
        if(typeof id!=='string')throw error(400,'invalid_challenge');
        // New clients still submit already queued legacy replays unchanged.
        const daily=id.match(/^(d[23]|d):(\d{4}-\d{2}-\d{2})$/);
        if(daily){const rules=Number(daily[1].slice(1))||1,date=daily[2];if(rules>requestedRules)throw error(426,'scoring_update_required');
            if(date===day(now)||(date===day(new Date(now.getTime()-DAY))&&now.getUTCHours()===0))return dailyConfig(date,rules);}
        const code=id.match(/^f[23]?:([0-9a-f]{16})$/)?.[1];
        const d=code&&getDuel(code);
        if(d&&id===duelId(d)&&(p.id===d.host||p.id===d.guest)&&d.created>=expires(now)){if(d.rules>requestedRules)throw error(426,'scoring_update_required');return duelConfig(d);}
        throw error(404,'challenge_unavailable');
    }
    const coop=createCoopRooms({body,error,limited,clock});
    const family=createFamilyRooms({dailyConfig,day,body,error,limited,replay});
    const google=createGoogleAuth({db,options:googleOptions,clock,body,auth,limited});
    // Separate from the server/client build: this file is updated only after
    // an actual Play rollout has been confirmed. No requests write the file,
    // modify player profiles, log identity information, or select a user.
    function publishedPlayRelease(){
        if(!playReleaseFile)return null;
        try{
            if(statSync(playReleaseFile).size>2048)return null;
            const source=JSON.parse(readFileSync(playReleaseFile,'utf8'));
            if(source?.schema!==1)return null;
            const feed={schema:1};
            for(const channel of ['internal','production']){
                const item=source[channel];
                if(item===null||item===undefined){feed[channel]=null;continue;}
                if(!Number.isSafeInteger(item.code)||item.code<1||item.code>2147483647||typeof item.version!=='string'||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(item.version))return null;
                feed[channel]={code:item.code,version:item.version};
            }
            return feed;
        }catch{return null;}
    }
    const server=http.createServer(async(req,res)=>{
        res.setHeader('content-type','application/json; charset=utf-8');res.setHeader('cache-control','no-store');res.setHeader('x-content-type-options','nosniff');res.setHeader('referrer-policy','no-referrer');res.setHeader('vary','Origin');
        const origin=req.headers.origin;
        const send=(status,value)=>{res.statusCode=status;res.end(JSON.stringify(value));};
        if(origin){const ownConfirm=origin===google.confirmOrigin&&req.method==='POST'&&req.url==='/api/v1/auth/google/confirm';if(!allowedOrigins.includes(origin)&&!ownConfirm)return send(403,{error:'origin_not_allowed'});if(allowedOrigins.includes(origin))res.setHeader('access-control-allow-origin',origin);}
        if(routePostcards(req,res,send,postcardRoot))return;
        if(req.method==='OPTIONS'){
            res.setHeader('access-control-allow-methods','GET,POST,DELETE,OPTIONS');res.setHeader('access-control-allow-headers','Authorization,Content-Type');res.setHeader('access-control-max-age','600');res.statusCode=204;return res.end();
        }
        const now=clock(),ip=trustProxy?String(req.headers['x-forwarded-for']||req.socket.remoteAddress).split(',').at(-1).trim().slice(0,80):req.socket.remoteAddress;
        try{
            const url=new URL(req.url,'http://localhost'),urlPath=url.pathname;
            if(!urlPath.startsWith('/api/'))throw error(404,'not_found');
            const path=urlPath.slice(4);
            if(path==='/health'&&req.method==='GET')return send(200,{ok:true,rules:3});
            if(path==='/v1/play-release'&&req.method==='GET'){const feed=publishedPlayRelease();return feed?send(200,feed):send(404,{error:'release_unavailable'});}
            const requestedRules=['2','3'].includes(url.searchParams.get('rules'))?Number(url.searchParams.get('rules')):1;
            if(await coop.route({req,path,send,now,ip}))return;
            if(limited('ip:'+ip,120,now))throw error(429,'rate_limited');
            prune(now);
            if(await family.route({req,path,send,now,ip,requestedRules}))return;
            if(await google.route({req,res,url,path,send,now,ip}))return;
            if(path==='/v1/players'&&req.method==='POST'){
                if(limited('new:'+ip,8,now,3600000))throw error(429,'rate_limited');
                await body(req);
                const token=randomBytes(32).toString('hex'),alias='Rail-'+randomBytes(6).toString('hex').toUpperCase();
                st('INSERT INTO players(token_hash,alias,created,last_seen) VALUES (?,?,?,?)').run(hash(token),alias,now.toISOString(),now.toISOString());
                return send(201,{token,alias});
            }
            const p=auth(req,now);
            if(limited('player:'+p.id,60,now))throw error(429,'rate_limited');
            if(path==='/v1/me'&&req.method==='GET')return send(200,{alias:p.alias,googleLinked:!!p.googleLinked,googleSession:!!p.googleSession});
            if(path==='/v1/me'&&req.method==='DELETE'){
                // Remove the deleted player's private matches, including their opponent's round.
                db.exec('BEGIN');
                try{
                    st("DELETE FROM results WHERE challenge IN (SELECT (CASE WHEN rules=3 THEN 'f3:' WHEN rules=2 THEN 'f2:' ELSE 'f:' END)||code FROM duels WHERE host=? OR guest=?)").run(p.id,p.id);
                    st("DELETE FROM attempt_state WHERE challenge IN (SELECT 'f3:'||code FROM duels WHERE host=? OR guest=?)").run(p.id,p.id);
                    for(const d of st('SELECT code FROM duels WHERE host=? OR guest=?').all(p.id,p.id))for(const key of liveProgress.keys())if(key.startsWith('f3:'+d.code+':'))liveProgress.delete(key);
                    st('DELETE FROM duels WHERE host=? OR guest=?').run(p.id,p.id);
                    st('DELETE FROM players WHERE id=?').run(p.id);db.exec('COMMIT');
                }catch(e){db.exec('ROLLBACK');throw e;}
                return send(200,{deleted:true});
            }
            if(path==='/v1/campaigns'&&req.method==='GET'){
                if(!p.googleLinked||!p.googleSession)throw error(403,'google_session_required');
                const format=url.searchParams.get('format');
                if(format!==null&&!['2','3','4','5'].includes(format))throw error(400,'invalid_campaign_format');
                const catalog=url.searchParams.get('catalog');
                if(catalog!==null&&catalog!=='gb2')throw error(400,'invalid_campaign_catalog');
                const campaigns={};
                for(const row of st('SELECT country,revision,save FROM campaign_backups WHERE player=?').all(p.id)){
                    const saved=JSON.parse(row.save);
                    if(backupFormat(saved)>Number(format||1)||(catalog!=='gb2'&&usesBritishExpansion(row.country,saved)))throw error(426,'campaign_update_required');
                    const save=format?modernBackup(row.country,saved,Number(format)):canonical(row.country,saved,1);
                    if(!save)throw error(500,'invalid_stored_campaign');
                    campaigns[row.country]={revision:row.revision,save};
                }
                return send(200,{...(format?{format:Number(format)}:{}),...(catalog?{catalog}:{}),campaigns});
            }
            const campaignMatch=path.match(/^\/v1\/campaigns\/([a-z]{2})$/);
            if(campaignMatch&&req.method==='POST'){
                if(!p.googleLinked||!p.googleSession)throw error(403,'google_session_required');
                const country=campaignMatch[1],b=await body(req);
                if(!countryOK(country)||!Number.isSafeInteger(b.revision)||b.revision<0||b.revision>=Number.MAX_SAFE_INTEGER||Object.keys(b).some(k=>k!=='revision'&&k!=='save'))throw error(400,'invalid_campaign');
                const format=url.searchParams.get('format');
                if(format!==null&&!['2','3','4','5'].includes(format))throw error(400,'invalid_campaign_format');
                const catalog=url.searchParams.get('catalog');
                if(catalog!==null&&catalog!=='gb2')throw error(400,'invalid_campaign_catalog');
                const save=canonical(country,b.save,Number(format||1));if(!save)throw error(400,'invalid_campaign');
                if(catalog!=='gb2'&&usesBritishExpansion(country,save))throw error(426,'campaign_update_required');
                // Recheck authentication after reading a potentially slow body.
                const current=auth(req,now);if(current.id!==p.id||!current.googleSession||!current.googleLinked)throw error(403,'google_session_required');
                // Check after body/auth and immediately before the synchronous
                // CAS. An older client with a stale GET or guessed revision can
                // never overwrite an account's migrated workshop backup.
                if(st('SELECT country,save FROM campaign_backups WHERE player=?').all(p.id).some(r=>{const stored=JSON.parse(r.save);return backupFormat(stored)>Number(format||1)||(catalog!=='gb2'&&usesBritishExpansion(r.country,stored));}))throw error(426,'campaign_update_required');
                const changed=b.revision===0?st('INSERT OR IGNORE INTO campaign_backups (player,country,revision,save) VALUES (?,?,1,?)').run(p.id,country,JSON.stringify(save)).changes:
                    st('UPDATE campaign_backups SET revision=revision+1,save=? WHERE player=? AND country=? AND revision=?').run(JSON.stringify(save),p.id,country,b.revision).changes;
                if(changed!==1)throw error(409,'campaign_conflict');
                return send(200,{revision:b.revision+1});
            }
            if(path==='/v1/daily'&&req.method==='GET'){
                const config=dailyConfig(day(now),requestedRules);
                const rows=st("SELECT p.alias,r.points,r.moves,r.stars,json_extract(a.state,'$.failures') AS failures FROM results r JOIN players p ON p.id=r.player LEFT JOIN attempt_state a ON a.challenge=r.challenge AND a.player=r.player WHERE r.challenge=? ORDER BY r.points DESC,r.moves ASC,r.submitted ASC LIMIT 50").all(config.id).map(showResult);
                const own=requestedRules===3?(()=>{const s=getAttempt(config.id,p.id);return attempts.score(s.best,s.failures)})():st('SELECT points,moves,stars FROM results WHERE challenge=? AND player=?').get(config.id,p.id)||null;
                const prefix=(requestedRules>1?'d'+requestedRules+':':'d:')+day(now).slice(0,7)+'-%';
                const standings=st('SELECT p.alias,SUM(r.points) AS points,SUM(r.moves) AS moves,COUNT(*) AS rounds FROM results r JOIN players p ON p.id=r.player WHERE challenge LIKE ? GROUP BY r.player ORDER BY points DESC,moves ASC,p.alias ASC LIMIT 50').all(prefix);
                return send(200,{config,date:day(now),season:day(now).slice(0,7),rows,own,standings,...(requestedRules===3?{attemptFailures:getAttempt(config.id,p.id).failures}:{})});
            }
            if(path==='/v1/duels'&&req.method==='POST'){
                const b=await body(req);
                if(!Number.isSafeInteger(b.level)||b.level<0||b.level>19||!difficulties.includes(b.difficulty))throw error(400,'invalid_level');
                if(limited('duel:'+p.id,15,now,3600000))throw error(429,'rate_limited');
                const code=randomBytes(8).toString('hex');
                st('INSERT INTO duels(code,host,level,seed,difficulty,created,rules) VALUES (?,?,?,?,?,?,?)').run(code,p.id,b.level,randomInt(0,2**32),b.difficulty,now.toISOString(),requestedRules);
                return send(201,duelView(getDuel(code)));
            }
            if(path==='/v1/duels'&&req.method==='GET'){
                const list=st('SELECT * FROM duels WHERE (host=? OR guest=?) AND created >= ? AND rules<=? ORDER BY created DESC LIMIT 20').all(p.id,p.id,expires(now),requestedRules);
                return send(200,{duels:list.map(d=>duelView(d,now))});
            }
            const match=path.match(/^\/v1\/duels\/([0-9a-f]{16})(\/join)?$/);
            if(match){
                const d=getDuel(match[1]);
                if(!d||d.created<expires(now))throw error(404,'duel_unavailable');
                if(d.rules>requestedRules)throw error(426,'scoring_update_required');
                if(req.method==='POST'&&match[2]){
                    await body(req);
                    if(p.id!==d.host&&p.id!==d.guest){
                        const changed=st('UPDATE duels SET guest=? WHERE code=? AND guest IS NULL').run(p.id,d.code).changes;
                        if(changed!==1)throw error(409,'duel_full');
                    }
                    return send(200,duelView(getDuel(d.code)));
                }
                if(req.method==='GET'&&!match[2]&&(p.id===d.host||p.id===d.guest))return send(200,duelView(d));
                throw error(404,'duel_unavailable');
            }
            if(path==='/v1/attempts'&&req.method==='POST'){
                if(limited('attempt:'+p.id,15,now))throw error(429,'rate_limited');
                const b=await body(req);if(auth(req,clock()).id!==p.id)throw error(401,'unauthorized');const config=getConfig(b.id,p,now,requestedRules);
                if(config.rules!==3||Object.keys(b).length!==2||!attempts.attemptOK(b.attempt))throw error(400,'invalid_attempt');
                const before=getAttempt(config.id,p.id),s=attempts.start(before,b.attempt);if(!s)throw error(429,'attempt_limit');
                if(s!==before){putAttempt(config.id,p.id,s,now);if(config.kind==='duel'&&(liveProgress.size<5000||liveProgress.has(liveKey(config.id,p.id))))liveProgress.set(liveKey(config.id,p.id),{attempt:s.attempt,at:now.getTime(),phase:'planning',progress:0});}
                return send(200,attempts.receipt(s));
            }
            if(path==='/v1/attempts/live'&&req.method==='POST'){
                const b=await body(req);if(auth(req,clock()).id!==p.id)throw error(401,'unauthorized');const config=getConfig(b.id,p,now,requestedRules);
                if(config.rules!==3||Object.keys(b).length!==4||!attempts.attemptOK(b.attempt)||!attempts.progressOK(b)||config.kind==='daily'&&b.phase!=='failed')throw error(400,'invalid_progress');
                let s=getAttempt(config.id,p.id);if(s.attempt!==b.attempt)throw error(409,'stale_attempt');
                if(b.phase==='failed'&&s.status==='open'){s=attempts.abandon(s);putAttempt(config.id,p.id,s,now);}
                if(config.kind==='duel'&&s.status==='open'){
                    const t=now.getTime();for(const [k,v] of liveProgress)if(t-v.at>attempts.LIVE_TTL)liveProgress.delete(k);
                    if(liveProgress.size<5000||liveProgress.has(liveKey(config.id,p.id)))liveProgress.set(liveKey(config.id,p.id),{attempt:s.attempt,at:t,phase:b.phase,progress:b.progress});
                }
                return send(200,{...attempts.receipt(s),...(config.kind==='duel'?{duel:duelView(getDuel(config.code),now)}:{})});
            }
            if(path==='/v1/results'&&req.method==='POST'){
                if(limited('result:'+p.id,8,now))throw error(429,'rate_limited');
                const b=await body(req),config=getConfig(b.id,p,now,requestedRules);
                if(config.rules===3){
                    if(auth(req,clock()).id!==p.id)throw error(401,'unauthorized');
                    if(Object.keys(b).length!==3||!attempts.attemptOK(b.attempt))throw error(400,'invalid_attempt');
                    let s=getAttempt(config.id,p.id);if(s.attempt!==b.attempt||!['open','won'].includes(s.status))throw error(409,'stale_attempt');
                    if(s.status==='won')return send(200,{result:attempts.score(s.last,s.failures),best:attempts.score(s.best,s.failures),improved:false});
                    let result;try{result=replay(config,b.proof);}catch{throw error(422,'invalid_replay');}
                    const settled=attempts.accept(s,b.attempt,result);putAttempt(config.id,p.id,settled,now);
                    return send(200,{result:attempts.score(result,settled.failures),best:attempts.score(settled.best,settled.failures),improved:settled.best!==s.best});
                }
                let result;try{result=replay(config,b.proof);}catch{throw error(422,'invalid_replay');}
                const existing=st('SELECT points,moves,stars FROM results WHERE challenge=? AND player=?').get(config.id,p.id);
                // Duels use the same best-of-attempts rule for both participants;
                // repeated submissions cannot accumulate points.
                const improved=!existing||result.points>existing.points||(result.points===existing.points&&result.moves<existing.moves);
                if(improved)st('INSERT INTO results(challenge,player,points,moves,stars,submitted) VALUES (?,?,?,?,?,?) ON CONFLICT(challenge,player) DO UPDATE SET points=excluded.points,moves=excluded.moves,stars=excluded.stars,submitted=excluded.submitted').run(config.id,p.id,result.points,result.moves,result.stars,now.toISOString());
                return send(200,{result,improved,best:improved?{points:result.points,moves:result.moves,stars:result.stars}:existing});
            }
            throw error(404,'not_found');
        }catch(e){
            if(!res.headersSent)send(e.status||500,{error:e.status?e.code:'server_error'});else res.end();
            if(!e.status)console.error('Online service error:',e.name);
        }
    });
    server.requestTimeout=15000;server.headersTimeout=10000;
    const pruning=setInterval(()=>{try{prune(clock());family.prune(clock());coop.prune(clock());}catch(e){console.error('Online prune error:',e.name);}},3600000);pruning.unref();
    server.on('close',()=>{clearInterval(pruning);family.clear();coop.clear();db.close();});
    return server;
}
if(require.main===module){
    const allowedOrigins=(process.env.ALLOWED_ORIGINS||'https://jakubciszak.github.io,https://appassets.androidplatform.net,https://zwrotnica.miedzykodem.dev').split(',').filter(Boolean);
    const server=createServer({dbPath:process.env.DB_PATH||'/data/switchyard.db',allowedOrigins,trustProxy:process.env.TRUST_PROXY==='1',playReleaseFile:process.env.PLAY_RELEASE_FILE||'/data/play-release.json',postcardRoot:process.env.POSTCARD_ROOT||'/data/postcards',googleOptions:{clientId:process.env.GOOGLE_CLIENT_ID,clientSecret:process.env.GOOGLE_CLIENT_SECRET,publicBaseUrl:process.env.GOOGLE_PUBLIC_BASE_URL}});
    server.listen(Number(process.env.PORT||8080),process.env.HOST||'0.0.0.0',()=>console.log('Switchyard service ready'));
}
module.exports={createServer,dailyConfig};
