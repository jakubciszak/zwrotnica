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
    const efficiency=won&&rules===2?Math.round(600*(target+10)/(target+10+moves)):0;
    // The timer is the original planning countdown at the moment of departure,
    // not the duration of the animation or time gifted by workshop upgrades.
    const seconds=won&&rules===2?Math.max(0,Math.floor(remaining+1e-7)):0;
    const timeBonus=seconds*4;
    return {trackPoints,stationBonus,bridgeBonus,efficiency,seconds,timeBonus,total:trackPoints+stationBonus+bridgeBonus+efficiency+timeBonus};
}

function generateLevel(n, random = Math.random) {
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
        for (let d = 1; d < depth; d++) side.push(left + sign * d * w);
        for (const i of line) side.push(i + sign * depth * w);
        for (let d = depth - 1; d > 0; d--) side.push(right + sign * d * w);
        const tail = Array.from({length: w - last - 1}, (_, j) => right + 1 + j);
        const via = [...path, left, ...side, right, ...tail];
        const direct = [...path, ...line, ...tail];
        const marker = side[Math.floor(side.length / 2)];
        const service = {end: row, path: direct};
        if (type === 'optional') {
            service.alternative = {end: row, path: via};
            detour = {left, right, marker};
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
            for (let d = 0; d <= Math.min(room, depth + 1); d++) clear.add((row + d * sign) * w + col);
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


// The campaign adds a third legal way around the existing private rectangle:
// take the straight, take the detour forwards, or go straight then circle back.
// This does not change board geometry, initial rails, IDs or classic/online
// generator output. The return is an actual connected sequence, not a teleport.
function campaignLoopBoard(board) {
    const d=board.detour;
    if(!d||board.optionalLoop)return board;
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

// Later regions teach a different operational skill without changing a route's
// generated geometry or saved identity. Use a private, first-visit straight
// on every solution for the chosen train; never place an operation on a key,
// bridge, switch, another train's route, or close to the destination.
function campaignOperation(board,region,stage) {
    const kind=['port','zachodnie-pomorze','gorny-slask'].includes(region)&&stage>=2?'cargo':
        ['podlasie','wielkopolska','mazury'].includes(region)&&stage>=2?'crossing':
        ['mountain','dolny-slask','bieszczady','malopolska'].includes(region)&&stage>=3?'station':null;
    if(!kind)return null;
    const paths=s=>[s.path,s.alternative?.path,s.loopAlternative?.path].filter(Boolean);
    const forbidden=new Set([board.bonus,board.detour?.marker,board.gate?.key,board.gate?.bridge]);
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
    const selected=candidates[0];
    return {kind,train:selected.train,tile:selected.tile,track:selected.track,window:kind==='crossing'?{near:1.5,far:5.5}:null,dwell:kind==='cargo'?4:kind==='station'?3:0};
}
