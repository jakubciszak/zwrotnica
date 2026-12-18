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
    return {
        limit: Math.round((30 - n) * settings.delay),
        speed: (0.94 + n * 0.071) * settings.speed,
        spacing: (5 - (n - 7) * 0.18) * settings.spacing
    };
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
    const forks = trains === 2 ? [4 + int(w - 8)] : [3 + int(3), Math.floor(w * 0.6) + int(3)];
    const services = [];
    function branch(path, x, y, top, bottom, count, depth) {
        const stop = count === 1 ? w - 1 : forks[depth];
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
        path.push(y * w + x);
        if (count === 1) {
            services.push({path, end: y});
            return;
        }
        const upper = 1 + int(count - 1);
        const boundary = top + Math.round((bottom - top + 1) * upper / count);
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
    shuffle(services);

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

    // Practice switches lead to sidings, with a connecting rail at the mouth.
    let extras = n < 4 ? 0 : n < 7 ? n - 3 : n < 13 ? Math.floor((n - 7) / 2) : Math.floor((n - 12) / 2);
    for (const i of shuffle([...entry.keys()])) {
        if (!extras) break;
        if (i % w === 0 || i % w === w - 1 || switches[i]) continue;
        if (offsets.some(d => switches[i + d])) continue;
        const from = entry.get(i);
        for (const d of shuffle([0, 1, 2, 3])) {
            const j = i + offsets[d];
            if (d === from || piece(from, d) === grid[i] || grid[j] !== -1) continue;
            switches[i] = [grid[i], piece(from, d)];
            const incoming = (d + 2) % 4;
            grid[j] = piece(incoming, (incoming + 1 + int(3)) % 4);
            extras--;
            break;
        }
    }

    // Scramble only reachable orientations. The planned solution costs exactly
    // m clockwise clicks, including switches that must change during the run.
    for (const [i, options] of Object.entries(switches)) {
        if (n >= 7 && (n <= 8 || int(4) === 0)) continue;
        grid[i] = options[1];
        budget--;
    }
    const movable = shuffle([...entry.keys()].filter(i => !switches[i]));
    for (const i of movable) {
        if (!budget) break;
        const steps = grid[i] < 4 && n >= 9 && budget > 1 && int(5) === 0 ? 2 : 1;
        grid[i] = grid[i] < 4 ? (grid[i] + 4 - steps) % 4 : 9 - grid[i];
        budget -= steps;
    }

    // Leave room for scenery and grow decoy rails near the real routes.
    const empty = shuffle(grid.map((v, i) => i).filter(i => grid[i] < 0));
    const trees = Math.floor(w * h * (0.31 + 0.0035 * n));
    while (empty.length > trees) {
        const k = empty.findIndex(i => grid[i - w] >= 0 || grid[i + w] >= 0 ||
            (i % w && grid[i - 1] >= 0) || (i % w < w - 1 && grid[i + 1] >= 0));
        grid[empty.splice(k, 1)[0]] = int(6);
    }
    return {
        w, h, start, m, services,
        sw: Object.keys(switches).length ? switches : null,
        grid: grid.map(t => t < 0 ? '.' : t).join('')
    };
}
