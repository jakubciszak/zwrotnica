'use strict';

// Stage rules only. Each new board gets its own routes, switches and initial turns.
const levels = Array.from({length: 20}, (_, n) => ({
    w: 7 + Math.floor((2 * n + 1) / 3),
    h: 4 + Math.floor((n + 1) / 3),
    trains: n < 7 ? 1 : n < 13 ? 2 : 3,
    m: 5 + n
}));

const difficulties = {
    easy:   {name: 'Łatwy',    delay: 1.5,  speed: 0.75, spacing: 1.25},
    normal: {name: 'Normalny', delay: 1,    speed: 1,    spacing: 1},
    hard:   {name: 'Trudny',   delay: 0.6,  speed: 1.35, spacing: 0.85}
};

function timetable(n, difficulty) {
    const settings = difficulties[difficulty];
    // Each stage grows the board. Allow extra planning time for each new
    // train and keep the final tier's allowance after the first loop.
    const planningSeconds = 30 + 2 * n + 4 * (levels[n].trains - 1) + (n >= 16 ? 4 : 0);
    return {
        limit: Math.round(planningSeconds * settings.delay),
        speed: (0.94 + n * 0.071) * settings.speed,
        spacing: (5 - (n - 7) * 0.18) * settings.spacing
    };
}

// Score rules are shared by the rendered game and server-side replay. Historical
// challenges use rules 1; newly versioned challenges use rules 2. Points for a
// train's first visit to a track are counted once, avoiding loop farming.
function routeScore({fields,station,bridge,moves,target,remaining,won,rules=2}) {
    const trackPoints=fields*10,stationBonus=station?150:0,bridgeBonus=bridge?100:0;
    // A declining, bounded efficiency bonus stays useful even on large boards.
    // Equal rounded totals retain the existing fewer-moves tie breaker.
    const efficiency=won&&rules>=2?Math.round(600*(target+10)/(target+10+moves)):0;
    // The timer is the original planning countdown at the moment of departure,
    // not the duration of the animation or time gifted by workshop upgrades.
    const seconds=won&&rules>=2?Math.max(0,Math.floor(remaining+1e-7)):0;
    const timeBonus=seconds*4;
    return {trackPoints,stationBonus,bridgeBonus,efficiency,seconds,timeBonus,total:trackPoints+stationBonus+bridgeBonus+efficiency+timeBonus};
}

// Ideal score among authored routes on this exact board. Decoy rails and
// player-created paths are not exhaustively searched, so this is deliberately
// a reference rather than a proof of the absolute mathematical maximum.
// Assume optimal bidirectional turns, immediate departure and correct task
// timing, not workshop powers. Repeated visits award no additional tile points.
function campaignScoreReference(board,planningSeconds,{mountain=false,operation=null}={}){
    const choices=board.services.map(s=>[s,s.alternative,s.loopAlternative].filter(Boolean));
    let best=null;
    const turnCost=(i,from,to)=>{
        if(from===to)return 0;
        if(i===board.gate?.bridge)return Infinity;
        const options=board.sw?.[i];
        if(options){
            const a=options.indexOf(from),b=options.indexOf(to);
            if(a<0||b<0)return Infinity;
            const distance=Math.abs(a-b);return Math.min(distance,options.length-distance);
        }
        if(from<0||to<0||(from<4)!==(to<4))return Infinity;
        const distance=Math.abs(from-to);
        return from<4?Math.min(distance,4-distance):1;
    };
    function evaluate(routes){
        const detour=board.detour,branch=detour&&routes[detour.train];
        const marker=!!branch&&branch.path.includes(detour.marker);
        if(mountain&&detour&&!marker)return;
        if(board.gate&&!routes[board.gate.from].path.includes(board.gate.key))return;
        if(operation&&!routes[operation.train].path.includes(operation.tile))return;
        const rails=Array.from(board.grid,v=>v==='.'?-1:Number(v));
        let moves=0,fields=0;
        for(const route of routes){
            fields+=new Set(route.path).size;
            for(let k=0;k<route.path.length;k++){
                const i=route.path[k],need=Number(route.turns[k]),cost=turnCost(i,rails[i],need);
                if(!Number.isFinite(cost))return;
                moves+=cost;rails[i]=need;
            }
        }
        const target=board.m+(marker?(branch===board.services[detour.train].loopAlternative?3:2):0);
        const station=board.bonus!==null&&!!branch&&branch.path.includes(board.bonus);
        const score=routeScore({fields,station,bridge:!!board.gate,moves,target,remaining:planningSeconds,won:true});
        const task=operation?(operation.kind==='cargo'?150:operation.kind==='station'?100:120):0;
        const total=score.total+task;
        if(!best||total>best.total)best={total,fields,moves,target,station,bridge:!!board.gate,operation:task,timeBonus:score.timeBonus,efficiency:score.efficiency};
    }
    function enumerate(routes){
        if(routes.length===choices.length){evaluate(routes);return}
        for(const route of choices[routes.length])enumerate([...routes,route]);
    }
    enumerate([]);
    return best;
}
function campaignScoreGrade(score,reference){
    if(!Number.isFinite(reference)||reference<=0)return 1;
    return score*100>=reference*90?3:score*100>=reference*75?2:1;
}

function generateLevel(n, random = Math.random, campaignVariant = null) {
    const {w, h, trains, m} = levels[n];
    const int = max => Math.floor(random() * max);
    function shuffle(items) {
        for (let k = items.length - 1; k > 0; k--) {
            const j = int(k + 1);
            [items[k], items[j]] = [items[j], items[k]];
        }
        return items;
    }

    // Build the solution from left to right. At each fork the two branches
    // enter disjoint row ranges, so they cannot merge or cross again.
    const start = 1 + int(h - 2);
    const forks = trains === 2 ? [3 + int(w - 7)] : [3 + int(3), w - 7 + int(3)];
    const services = [], clear = new Set();
    const specialTop = int(2) === 0;
    const loop = n >= 16 && n !== 17;
    let bonus = null, gate = null, detour = null;

    // Reserve a private section after the shared fork. A shortcut and a
    // longer branch share two points. A return loop uses them in reverse.
    function buildSection(path, x, y, top, bottom, type) {
        const row = trains === 1 ? 1 + int(h - 2) : top === 0 ? 0 : h - 1;
        const sign = row - top < bottom - row ? 1 : -1;
        const room = sign > 0 ? bottom - row : row - top;
        const depth = type === 'loop' ? 2 : 1 + int(Math.min(2, room));
        const varied=type==='optional'&&campaignVariant;
        const stepped=varied&&room>=2&&campaignVariant.shape==='stepped';
        const first = x + 1;
        const last = type === 'loop' ? w - 3 : type === 'key' ? first + 2 + int(2) :
            first + 2 + int(w - first - 2);
        // Keep the approach clear of the return leg.
        while (y !== row) {
            path.push(y * w + x);
            y += Math.sign(row - y);
        }
        path.push(row * w + x);
        const left = row * w + first, right = row * w + last;
        const line = Array.from({length: last - first + 1}, (_, j) => left + j);
        const side = [];
        // A stepped private route bends inside its reserved row band. It is
        // monotonic along the main axis; no self-intersections or neighbouring
        // train's tracks. The old rectangle path remains byte-identical.
        const farDepth=stepped?Math.min(room,3):depth;
        let branchDepth=stepped?(int(2)?farDepth:1):depth,peak=branchDepth;
        for(let d=1;d<branchDepth;d++)side.push(left+sign*d*w);
        const changeAt=stepped?1+int(line.length-2):-1;
        for(const [j,i] of line.entries()){
            side.push(i+sign*branchDepth*w);
            if(j===changeAt){
                const nextDepth=branchDepth===1?farDepth:1;
                while(branchDepth!==nextDepth){branchDepth+=Math.sign(nextDepth-branchDepth);side.push(i+sign*branchDepth*w);}
                peak=Math.max(peak,branchDepth);
            }
        }
        for(let d=branchDepth-1;d>0;d--)side.push(right+sign*d*w);
        const tail = Array.from({length: w - last - 1}, (_, j) => right + 1 + j);
        const via = [...path, left, ...side, right, ...tail];
        const direct = [...path, ...line, ...tail];
        const marker = side[Math.floor(side.length / 2)];
        const service = {end: row, path: direct};
        if (type === 'optional') {
            service.alternative = {end: row, path: via};
            detour = {left, right, marker,...(varied?{variant:campaignVariant.loop?'loop':'branch',shape:stepped?'stepped':'rectangular'}:{})};
            if (n >= 6) bonus = marker;
        } else {
            gate = {key: marker, loop, left, right};
            if (loop) {
                service.path = [...path, ...line, ...side.reverse(), ...line, ...tail];
            } else {
                service.path = via;
                service.bypass = direct;
            }
        }
        for (let col = first - 1; col <= last + 1 && col < w; col++) {
            for (let d = 0; d <= Math.min(room, peak + 1); d++) clear.add((row + d * sign) * w + col);
        }
        services.push(service);
    }
    function branch(path, x, y, top, bottom, count, depth) {
        let stop = count === 1 ? w - 1 : forks[depth];
        let section = null;
        if (n >= 4 && count === 1) {
            if (trains === 1 || (trains === 2 && (top === 0) === specialTop)) section = 'optional';
            if (trains === 3 && depth === 1) section = loop ? 'loop' : 'key';
            if (trains === 3 && depth === 2 && (top === 0 || bottom === h - 1)) section = 'optional';
            if (section === 'optional') {
                const min = trains === 1 ? 3 : x;
                stop = min + int(w - 3 - min);
            }
            if (section === 'key') stop = x + int(2);
            if (section === 'loop') stop = w - 8 - int(2);
        }
        const columns = Array.from({length: stop - x}, (_, i) => x + i);
        const frequency = trains === 1 ? 0.45 + n * 0.045 : 0.48 + random() * 0.23;
        const bends = new Set(shuffle(columns).slice(0, Math.ceil(columns.length * frequency)));
        while (x < stop) {
            path.push(y * w + x);
            if (trains > 1 && x === w - 2) {
                // Keep neighbouring station sprites and labels apart.
                let end;
                if (top === 0) end = int(2);
                else if (bottom === h - 1) end = bottom - int(2);
                else {
                    const min = Math.max(top, 3), max = Math.min(bottom, h - 4);
                    end = min + int(max - min + 1);
                }
                while (y !== end) {
                    y += Math.sign(end - y);
                    path.push(y * w + x);
                }
            } else if (bends.has(x)) {
                const sign = y === top ? 1 : y === bottom ? -1 : int(2) ? 1 : -1;
                const room = sign > 0 ? bottom - y : y - top;
                const length = 1 + int(Math.min(room, 2 + Number(n > 2)));
                for (let j = 0; j < length; j++) {
                    y += sign;
                    path.push(y * w + x);
                }
            }
            x++;
        }
        if (section) {
            buildSection(path, x, y, top, bottom, section);
            return;
        }
        path.push(y * w + x);
        if (count === 1) {
            services.push({path, end: y});
            return;
        }
        const upper = count === 3 && !specialTop ? 2 : 1;
        const boundary = count === 3 && loop ? (specialTop ? 4 : h - 4) :
            top + Math.round((bottom - top + 1) * upper / count);
        const split = (low, high, size) => {
            const next = path.slice();
            const row = Math.max(low, Math.min(high, y));
            for (let j = y; j !== row;) {
                j += Math.sign(row - j);
                next.push(j * w + x);
            }
            branch(next, x + 1, row, low, high, size, depth + 1);
        };
        split(top, boundary - 1, upper);
        split(boundary, bottom, count - upper);
    }
    branch([], 0, start, 0, h - 1, trains, 0);
    if (gate) {
        // With the loop, B takes the private branch and the first switch
        // must be restored in time for C. Otherwise A opens C's bridge.
        const opener = services.splice(services.findIndex(s => s.path.includes(gate.key)), 1)[0];
        if (loop) shuffle(services);
        else services.sort((a, b) => Number(!!b.alternative) - Number(!!a.alternative));
        services.splice(loop ? 1 : 0, 0, opener);
        gate.from = services.indexOf(opener);
        gate.to = loop ? gate.from : 2;
        gate.bridge = services[gate.to].path.at(-1);
    } else {
        shuffle(services);
    }
    if (detour) detour.train = services.findIndex(s => s.alternative);

    // Directions are N, E, S, W. A corner is identified by its clockwise
    // first side. Vertical and horizontal straights are 4 and 5.
    const offsets = [-w, 1, w, -1];
    const piece = (a, b) => (a + 2) % 4 === b ? 4 + a % 2 : (a + 1) % 4 === b ? a : b;
    const grid = Array(w * h).fill(-1);
    const entry = new Map(), lastTurn = new Map(), switches = {};
    let budget = m;
    for (const service of services) {
        service.turns = service.path.map((i, k, path) => {
            const from = k ? offsets.indexOf(path[k - 1] - i) : 3;
            const to = k + 1 < path.length ? offsets.indexOf(path[k + 1] - i) : 1;
            const turn = piece(from, to);
            if (!entry.has(i)) {
                entry.set(i, from);
                grid[i] = turn;
            } else if (turn !== lastTurn.get(i)) {
                switches[i] ??= [grid[i], turn];
                budget--; // Count every change, including A -> B -> A.
            }
            lastTurn.set(i, turn);
            return turn;
        }).join('');
    }

    // Only the two endpoints differ on shared rails. Keep the optional
    // branch connected so taking it costs exactly two additional clicks.
    for (const service of services) {
        const other = service.alternative?.path || service.bypass;
        if (!other) continue;
        const turns = other.map((i, k) => {
            const from = k ? offsets.indexOf(other[k - 1] - i) : 3;
            const to = k + 1 < other.length ? offsets.indexOf(other[k + 1] - i) : 1;
            const turn = piece(from, to);
            if (grid[i] === -1) grid[i] = turn;
            else if (grid[i] !== turn && !switches[i]) switches[i] = [grid[i], turn];
            return turn;
        }).join('');
        if (service.alternative) service.alternative.turns = turns;
    }

    // Practice switches lead to sidings, with a connecting rail at the mouth.
    let extras = n < 6 ? 0 : n < 13 ? 1 : 2;
    for (const i of shuffle([...entry.keys()])) {
        if (!extras) break;
        if (clear.has(i)) continue;
        if (i % w === 0 || i % w === w - 1 || switches[i]) continue;
        if (offsets.some(d => switches[i + d])) continue;
        const from = entry.get(i);
        for (const d of shuffle([0, 1, 2, 3])) {
            const j = i + offsets[d];
            if (d === from || piece(from, d) === grid[i] || grid[j] !== -1 || clear.has(j)) continue;
            switches[i] = [grid[i], piece(from, d)];
            const incoming = (d + 2) % 4;
            grid[j] = piece(incoming, (incoming + 1 + int(3)) % 4);
            extras--;
            break;
        }
    }

    // Track the actual clockwise cost. Short approaches can use fewer
    // clicks than the stage budget. Keep both detour switches straight.
    for (const [i, options] of Object.entries(switches)) {
        if (Number(i) === detour?.left || Number(i) === detour?.right) continue;
        if (Number(i) === gate?.left || Number(i) === gate?.right) {
            if (loop && Number(i) === gate.left) continue;
        } else if (n >= 7 && (n <= 8 || int(4) === 0)) continue;
        grid[i] = options[1];
        budget--;
    }
    const movable = shuffle([...entry.keys()].filter(i => !switches[i] && i !== gate?.bridge && i !== gate?.key &&
        !(detour && i > detour.left && i < detour.right)));
    for (const i of movable) {
        if (!budget) break;
        const steps = grid[i] < 4 && n >= 9 && budget > 1 && int(5) === 0 ? 2 : 1;
        grid[i] = grid[i] < 4 ? (grid[i] + 4 - steps) % 4 : 9 - grid[i];
        budget -= steps;
    }

    // Leave room for scenery and grow decoy rails near the real routes.
    const empty = shuffle(grid.map((v, i) => i).filter(i => grid[i] < 0 && !clear.has(i)));
    const trees = Math.floor(w * h * (0.31 + 0.0035 * n));
    const fill = Math.max(0, grid.filter(v => v < 0).length - trees);
    for (let j = 0; j < fill && empty.length; j++) {
        const k = empty.findIndex(i => grid[i - w] >= 0 || grid[i + w] >= 0 ||
            (i % w && grid[i - 1] >= 0) || (i % w < w - 1 && grid[i + 1] >= 0));
        grid[empty.splice(k, 1)[0]] = int(6);
    }
    return {
        w, h, start, m: m - budget, services, detour, bonus, gate,
        sw: Object.keys(switches).length ? switches : null,
        grid: grid.map(t => t < 0 ? '.' : t).join('')
    };
}


// A later campaign junction starts every consist on a separate approach.
 // All routes join a common eastbound trunk, optionally diverging again.
 // Signals are on each private approach, before its first shared tile.
function generateJunctionLevel(n,random,variant){
    const {w,h,trains,m}=levels[n];
    if(trains<2||n<10)return null;
    const int=k=>Math.floor(random()*k);
    const shuffle=arr=>{for(let i=arr.length-1;i>0;i--){const j=int(i+1);[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;};
    const rows=[];
    for(let i=0;i<trains;i++){
        const min=i?rows[i-1]+2:0,max=h-1-2*(trains-1-i);
        rows.push(min+int(max-min+1));
    }
    const trunk=trains===3?rows[1]:rows[int(2)],other=rows.filter(r=>r!==trunk);
    const first=6+int(2),joins=new Map(other.map((r,j)=>[r,first+j*2]));
    const separate=variant!=='common',split=new Map(other.map((r,j)=>[r,w-4-j*2]));
    // Three-train mixed layouts send one consist to a separate terminus.
    const distinct=variant==='mixed'?[other[int(other.length)]]:separate?other:[];
    const bendRow=other[int(other.length)],bendSide=shuffle([-1,1]).find(d=>bendRow+d>=0&&bendRow+d<h&&!rows.includes(bendRow+d));
    const bend=typeof bendSide==='number'&&random()<.65,curveEnd=3+int(2);
    const services=shuffle(rows.slice()).map(start=>{
        const path=[],add=(x,y)=>{const i=y*w+x;if(path.at(-1)!==i)path.push(i);};
        const join=joins.get(start)??0,end=distinct.includes(start)?start:trunk;
        // Occasionally route one feeder around a private scenic dogleg.
        if(bend&&start===bendRow&&join>=curveEnd+1){
            add(0,start);add(1,start);add(1,start+bendSide);
            for(let x=2;x<=curveEnd;x++)add(x,start+bendSide);
            add(curveEnd,start);for(let x=curveEnd+1;x<=join;x++)add(x,start);
        }else for(let x=0;x<=join;x++)add(x,start);
        for(let y=start;y!==trunk;){y+=Math.sign(trunk-y);add(join,y);}
        const exit=split.get(end)??w-1;
        for(let x=join;x<=exit;x++)add(x,trunk);
        for(let y=trunk;y!==end;){y+=Math.sign(end-y);add(exit,y);}
        for(let x=exit;x<w;x++)add(x,end);
        return {start,end,path};
    });
    const grid=Array(w*h).fill(-1),options={},uses=new Map(),sw={},offsets=[-w,1,w,-1];
    const piece=(a,b)=>(a+2)%4===b?4+a%2:(a+1)%4===b?a:b;
    let moves=0;
    for(const route of services){
        route.turns=route.path.map((i,k)=>{
            const a=k?offsets.indexOf(route.path[k-1]-i):3,b=k+1<route.path.length?offsets.indexOf(route.path[k+1]-i):1;
            const t=piece(a,b);
            uses.set(i,(uses.get(i)||0)+1);
            if(grid[i]<0)grid[i]=t;
            (options[i]??=new Set()).add(t);
            return t;
        }).join('');
    }
    if(services.some(r=>new Set(r.path).size!==r.path.length))return null;
    for(const [i,set] of Object.entries(options))if(set.size>1)sw[i]=[...set];
    const signals=services.map((r,train)=>{
        const k=r.path.findIndex(i=>uses.get(i)>1);
        return {train,tile:r.path[k-1],junction:r.path[k]};
    });
    if(signals.some(s=>!Number.isInteger(s.tile)||uses.get(s.tile)!==1||sw[s.tile]))return null;
    const initial=grid.slice();
    for(const r of services)for(let k=0;k<r.path.length;k++){
        const i=r.path[k],t=Number(r.turns[k]);
        if(initial[i]!==t){moves++;initial[i]=t;}
    }
    // Reserve room for the coordination moves, scramble only actual private
    // or common straight/corner rails, and leave the signal tiles readable.
    const movable=shuffle([...uses.keys()].filter(i=>!sw[i]&&!signals.some(s=>s.tile===i)));
    for(const i of movable){
        if(moves>=m)break;
        grid[i]=grid[i]<4?(grid[i]+1)%4:9-grid[i];moves++;
    }
    const empty=shuffle(grid.map((v,i)=>v<0?i:-1).filter(i=>i>=0));
    const fill=Math.max(0,empty.length-Math.floor(w*h*.35));
    for(let k=0;k<fill;k++)grid[empty[k]]=int(6);
    return {w,h,start:services[0].start,m:moves,grid:grid.map(t=>t<0?'.':t).join(''),sw,services,signals,junctionVariant:variant,departures:services.map((_,i)=>n>=15?0:i*.25),detour:null,bonus:null,gate:null};
}

// The campaign adds a third legal way around the existing private rectangle:
// take the straight, take the detour forwards, or go straight then circle back.
// This does not change board geometry, initial rails, IDs or classic/online
// generator output. The return is an actual connected sequence, not a teleport.
function campaignLoopBoard(board) {
    const d=board.detour;
    if(!d||board.optionalLoop||d.variant==='branch')return board;
    const service=board.services[d.train],via=service.alternative;
    if(!via)return board;
    const first=service.path.indexOf(d.left),last=service.path.indexOf(d.right);
    const viaFirst=via.path.indexOf(d.left),viaLast=via.path.indexOf(d.right);
    if(first<0||last<=first||viaFirst<0||viaLast<=viaFirst)return board;
    const straight=service.path.slice(first,last+1),side=via.path.slice(viaFirst+1,viaLast);
    if(straight.length<3||side.length<3)return board;
    const path=[...service.path.slice(0,last+1),...side.slice().reverse(),...service.path.slice(first)];
    const offsets=[-board.w,1,board.w,-1];
    const piece=(a,b)=>(a+2)%4===b?4+a%2:(a+1)%4===b?a:b;
    const turns=path.map((i,k)=>piece(k?offsets.indexOf(path[k-1]-i):3,k+1<path.length?offsets.indexOf(path[k+1]-i):1));
    const exit=turns[last],returnTurn=turns[last+side.length+1];
    const sw={...board.sw,[d.left]:[...board.sw[d.left],returnTurn],[d.right]:[...board.sw[d.right],exit]};
    if(new Set(sw[d.left]).size!==3||new Set(sw[d.right]).size!==3)return board;
    const services=board.services.map((s,i)=>i===d.train?{...s,loopAlternative:{end:s.end,path,turns:turns.join('')}}:s);
    return {...board,services,sw,optionalLoop:{train:d.train,left:d.left,right:d.right,returnTurn,exit,first,last,sideLength:side.length}};
}

// Decorative road routing is separate from the railway generator. Connect the
// two opposite board edges through the original operation, with a straight
// crossing perpendicular to the intended railway. Route around landmarks and
// favour grass; unavoidable rail cells are explicitly grade-separated.
function crossingRoad(board,tile,rail){
    const {w,h,grid}=board,vertical=rail===5,axis=i=>vertical?Math.floor(i/w):i%w,origin=axis(tile),limit=(vertical?h:w)-1;
    if(rail!==4&&rail!==5)return null;
    const protectedCells=new Set([board.start*w,...board.services.map(s=>(s.start??board.start)*w),...((board.signals||[]).map(s=>s.tile)),...board.services.map(s=>s.end*w+w-1),board.bonus,board.detour?.marker,board.gate?.key,board.gate?.bridge]);
    const vector=[[0,-1],[1,0],[0,1],[-1,0]];
    function halfPath(sign){
        const goal=sign<0?0:limit,first=vertical?(sign<0?0:2):(sign<0?3:1);
        if(origin===goal)return [tile];
        const initial={i:tile,dir:first,cost:0,path:[tile]},queue=[initial],best=new Map();
        while(queue.length){
            // Stable ties keep the visual road identical on replay/reload.
            queue.sort((a,b)=>a.cost-b.cost||a.i-b.i||a.dir-b.dir);
            const current=queue.shift(),key=current.i*4+current.dir;
            if(best.has(key)&&best.get(key)<current.cost)continue;
            if(axis(current.i)===goal)return current.path;
            const x=current.i%w,y=Math.floor(current.i/w);
            for(const dir of current.path.length===1?[first]:[0,1,2,3]){
                if(dir===(current.dir+2)%4)continue;
                const nx=x+vector[dir][0],ny=y+vector[dir][1],i=ny*w+nx;
                if(nx<0||nx>=w||ny<0||ny>=h||(axis(i)-origin)*sign<=0||protectedCells.has(i)||current.path.includes(i))continue;
                // Prefer a quiet country road and only bridge another railway
                // if a detour would be significantly less coherent.
                const railCost=grid[i]==='.'?0:board.sw?.[i]?90:36;
                const cost=current.cost+3+railCost+(dir!==current.dir?4:0),nextKey=i*4+dir;
                if(best.has(nextKey)&&best.get(nextKey)<=cost)continue;
                best.set(nextKey,cost);queue.push({i,dir,cost,path:[...current.path,i]});
            }
        }
        return null;
    }
    const a=halfPath(-1),b=halfPath(1);if(!a||!b)return null;
    const cells=[...a.slice().reverse(),...b.slice(1)];
    return {cells,crossingIndex:a.length-1,vertical,underpasses:cells.filter(i=>i!==tile&&grid[i]!=='.')};
}

// Later regions teach a different operational skill without changing a route's
// generated geometry or saved identity. Use a private, first-visit straight
// on every solution for the chosen train; never place an operation on a key,
// bridge, switch, another train's route, or close to the destination.
function campaignOperationKind(region,stage){
    return ['port','zachodnie-pomorze','gorny-slask','gb-lowlands'].includes(region)&&stage>=2?'cargo':
        ['podlasie','wielkopolska','mazury','gb-cornwall','gb-yorkshire','gb-east-anglia'].includes(region)&&stage>=2?'crossing':
        ['mountain','dolny-slask','bieszczady','malopolska','gb-wales','gb-peak','gb-devon','gb-lake-district'].includes(region)&&stage>=3?'station':null;
}
function campaignOperation(board,region,stage) {
    const kind=campaignOperationKind(region,stage);
    if(!kind)return null;
    const paths=s=>[s.path,s.alternative?.path,s.loopAlternative?.path].filter(Boolean);
    const forbidden=new Set([board.bonus,board.detour?.marker,board.gate?.key,board.gate?.bridge,...(board.signals||[]).map(s=>s.tile)]);
    // Later freight stages may place their terminal on the private side
    // branch: both the forward detour and the real return loop can serve it,
    // while the shortcut misses the mandatory load. Keep the same grid.
    if(kind==='cargo'&&stage>=5&&board.optionalLoop){
        const train=board.optionalLoop.train,s=board.services[train],via=s.alternative,loop=s.loopAlternative;
        const other=new Set(board.services.flatMap((v,i)=>i===train?[]:paths(v).flat()));
        for(const [k,i] of via.path.entries()){
            if(s.path.includes(i)||forbidden.has(i)||board.sw?.[i]||Number(via.turns[k])<4)continue;
            const visits=[via,loop];
            if(!visits.every(r=>{const j=r.path.indexOf(i);return j>=4&&j<=r.path.length-4&&j===r.path.lastIndexOf(i)&&Number(r.turns[j])===Number(via.turns[k])&&!other.has(r.path[j-1])&&!other.has(r.path[j-2]);}))continue;
            return {kind,train,tile:i,track:Number(via.turns[k]),branchRequired:true,window:null,dwell:4};
        }
    }
    const candidates=[];
    for(const [train,s] of board.services.entries()){
        const other=new Set(board.services.flatMap((v,i)=>i===train?[]:paths(v).flat()));
        for(const [k,i] of s.path.entries()){
            if(k<4||k>s.path.length-4||other.has(i)||forbidden.has(i)||board.sw?.[i])continue;
            const variants=paths(s);
            if(!variants.every(p=>{const j=p.indexOf(i);return j>=4&&j<=p.length-4&&j===p.lastIndexOf(i)&&!other.has(p[j-1])&&!other.has(p[j-2]);}))continue;
            if(Number(s.turns[k])<4)continue;
            // Every variant must enter/leave in the same direction. Avoid
            // operations on parts of the loop traversed in reverse.
            if(!variants.every(p=>{const j=p.indexOf(i);return p[j-1]===s.path[k-1]&&p[j+1]===s.path[k+1]}))continue;
            candidates.push({train,tile:i,track:Number(s.turns[k]),offset:k,remaining:s.path.length-k});
        }
    }
    // Prefer a private section sufficiently far from the shared approach.
    candidates.sort((a,b)=>b.offset-a.offset||a.train-b.train||a.tile-b.tile);
    if(!candidates.length)return null;
    // Preserve the established operation location if it can connect safely.
    // Rarely, use the next equally legal straight to avoid a protected landmark.
    let selected=candidates[0],road=null;
    if(kind==='crossing'){for(const candidate of candidates){road=crossingRoad(board,candidate.tile,candidate.track);if(road){selected=candidate;break;}}if(!road)return null;}
    return {kind,train:selected.train,tile:selected.tile,track:selected.track,window:kind==='crossing'?{near:1.5,far:5.5}:null,dwell:kind==='cargo'?4:kind==='station'?3:0,...(road?{road}:{})};
}

// Street traffic is an independent, decorative simulation. Distances are in
// board pixels and advance on game time only; there are no train callbacks.
function createStreetTraffic(board,road,size=48){
    const center=i=>[(i%board.w+.5)*size,(Math.floor(i/board.w)+.5)*size];
    const raw=road.cells.map(center),crossCenter=raw[road.crossingIndex];
    const first=raw[0],last=raw.at(-1),extend=18;
    raw.unshift(road.vertical?[first[0],-extend]:[-extend,first[1]]);
    raw.push(road.vertical?[last[0],board.h*size+extend]:[board.w*size+extend,last[1]]);
    // Round the vehicle path through square pixel-art road corners, keeping
    // the crossing centre exact and the lane inside the paved shoulder.
    const points=[raw[0]],unit=(a,b)=>{const d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/d,(b[1]-a[1])/d]};
    for(let i=1;i<raw.length-1;i++){
        const a=raw[i-1],b=raw[i],c=raw[i+1],u=unit(a,b),v=unit(b,c);
        if(u[0]===v[0]&&u[1]===v[1]){points.push(b);continue;}
        const enter=[b[0]-10*u[0],b[1]-10*u[1]],exit=[b[0]+10*v[0],b[1]+10*v[1]];
        points.push(enter);
        for(let j=1;j<=4;j++){const t=j/4;points.push([0,1].map(k=>(1-t)**2*enter[k]+2*t*(1-t)*b[k]+t*t*exit[k]));}
    }
    points.push(raw.at(-1));
    const distances=[0];let crossing=0;
    for(let i=1;i<points.length;i++){
        distances.push(distances.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
        if(points[i][0]===crossCenter[0]&&points[i][1]===crossCenter[1])crossing=distances.at(-1);
    }
    const length=distances.at(-1),stop=[crossing-20,length-crossing-20],cars=[];
    for(let lane=0;lane<2;lane++)for(let id=0;id<3;id++)cars.push({lane,id,at:stop[lane]-22-id*28,waiting:false});
    return {raw,points,distances,length,crossing,stop,cars};
}
function advanceStreetTraffic(traffic,dt,closed){
    if(!traffic||!Number.isFinite(dt)||dt<=0)return;
    const gap=18;
    for(let lane=0;lane<2;lane++){
        const cars=traffic.cars.filter(c=>c.lane===lane).sort((a,b)=>b.at-a.at||a.id-b.id);
        let ahead=Infinity;
        for(const car of cars){
            // A car already beyond the barrier continues safely out of the
            // crossing. Approaching cars wait at the line and queue behind it.
            const gate=closed&&car.at<=traffic.stop[lane]+.0001?traffic.stop[lane]:Infinity;
            const speed=32+car.id*3,limit=Math.min(gate,ahead-gap),next=Math.max(car.at,Math.min(car.at+speed*dt,limit));
            car.waiting=closed&&next<car.at+speed*dt-.0001;car.at=next;ahead=next;
        }
        for(const car of cars)if(car.at>traffic.length+12){car.at=Math.min(-12,...cars.filter(c=>c!==car).map(c=>c.at-gap-8));car.waiting=false;}
    }
}
function streetCarPosition(traffic,car){
    if(car.at<0||car.at>traffic.length)return null;
    const distance=car.lane===0?car.at:traffic.length-car.at;
    let i=traffic.distances.findIndex(d=>d>=distance);i=Math.max(1,i);
    const a=traffic.points[i-1],b=traffic.points[i],len=traffic.distances[i]-traffic.distances[i-1],t=(distance-traffic.distances[i-1])/len;
    const sign=car.lane===0?1:-1,dx=(b[0]-a[0])/len*sign,dy=(b[1]-a[1])/len*sign;
    // Right-hand traffic, following the rounded tangent through each corner.
    return {x:a[0]+(b[0]-a[0])*t-dy*5,y:a[1]+(b[1]-a[1])*t+dx*5,angle:Math.atan2(dy,dx)};
}

// Container packing is transient campaign gameplay, not part of the seeded
// railway, workshop economy, saved progress or online replay protocol. Each
// manifest has an exact-cover witness; pieces may be placed in any legal fit.
const cargoDeckPatterns=[
    {w:4,h:2,rects:[[0,0,3,1],[3,0,1,2],[0,1,3,1]]},
    {w:4,h:3,rects:[[0,0,2,2],[2,0,2,1],[2,1,2,2],[0,2,1,1],[1,2,1,1]]},
    {w:5,h:3,rects:[[0,0,3,2],[3,0,2,1],[3,1,1,2],[4,1,1,2],[0,2,3,1]]},
    {w:6,h:3,rects:[[0,0,3,2],[3,0,3,1],[3,1,2,2],[5,1,1,1],[5,2,1,1],[0,2,3,1]]},
    {w:6,h:4,rects:[[0,0,3,2],[3,0,3,1],[3,1,2,2],[5,1,1,3],[0,2,3,1],[0,3,3,1],[3,3,2,1]]},
    {w:6,h:4,rects:[[0,0,3,2],[3,0,3,1],[3,1,2,2],[5,1,1,3],[0,2,1,2],[1,2,2,1],[1,3,2,1],[3,3,2,1]]}
];
function cargoLayout(board,region,stage){
    const pattern=cargoDeckPatterns[Math.max(0,Math.min(cargoDeckPatterns.length-1,stage-2))];
    let seed=2166136261;
    for(const c of String(region)+':'+stage+':'+String(board.grid||''))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    const flipX=random()<.5,flipY=random()<.5;
    const entries=pattern.rects.map(([x,y,w,h],i)=>{
        const id=i+1,rotate=w!==h&&random()<.5;
        return {piece:{id,w:rotate?h:w,h:rotate?w:h,color:i%8},solution:{id,x:flipX?pattern.w-x-w:x,y:flipY?pattern.h-y-h:y,turn:rotate?1:0}};
    });
    for(let i=entries.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[entries[i],entries[j]]=[entries[j],entries[i]];}
    return {w:pattern.w,h:pattern.h,pieces:entries.map(x=>x.piece),solution:entries.map(x=>x.solution)};
}
function cargoDimensions(layout,id,turn=0){
    const p=layout.pieces.find(p=>p.id===id);if(!p||![0,1].includes(turn))return null;
    return {w:turn?p.h:p.w,h:turn?p.w:p.h};
}
function cargoTryPlace(layout,placements,id,x,y,turn=0){
    const d=cargoDimensions(layout,id,turn);
    if(!d||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x+d.w>layout.w||y+d.h>layout.h||placements.some(p=>p.id===id))return null;
    for(const p of placements){const q=cargoDimensions(layout,p.id,p.turn);if(!q||x<p.x+q.w&&x+d.w>p.x&&y<p.y+q.h&&y+d.h>p.y)return null;}
    return [...placements,{id,x,y,turn}];
}
function cargoComplete(layout,placements){
    if(placements.length!==layout.pieces.length)return false;
    let valid=[],area=0;
    for(const p of placements){valid=cargoTryPlace(layout,valid,p.id,p.x,p.y,p.turn);if(!valid)return false;const d=cargoDimensions(layout,p.id,p.turn);area+=d.w*d.h;}
    return area===layout.w*layout.h;
}
