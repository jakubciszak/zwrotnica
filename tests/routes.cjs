'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../levels.js'), 'utf8');
const campaignSource = ['countries.js','international-locomotives.js','locomotives.js','campaigns.js'].map(x=>fs.readFileSync(path.join(__dirname,'..',x),'utf8')).join('\n');
const {generateLevel, timetable, levels,allCampaignBoards,mountainBoards} = vm.runInNewContext(source + '\n' + campaignSource + '\n({generateLevel, timetable, levels,allCampaignBoards:countryList.flatMap(c=>{selectCampaignCountry(c.id);return campaignList.flatMap(c=>c.tiers.map((_,stage)=>campaignBoard(c.id,stage).board))}),mountainBoards:countryList.flatMap(country=>{selectCampaignCountry(country.id);return campaignList.filter(c=>["mountain","dolny-slask","bieszczady"].includes(c.id)).flatMap(c=>c.tiers.map((_,stage)=>campaignBoard(c.id,stage).board))})})');

function simulate({w, h, start, services, sw, grid, m, gate, detour, bonus}, long = false) {
    const rails = [...grid].map(Number);
    const used = new Map();
    const offsets = [-w, 1, w, -1];
    let clicks = 0;
    assert.equal(grid.length, w * h);
    const stations = services.map(s => s.end).sort((a, b) => a - b);
    assert.ok(stations.every((y, j) => y >= 0 && y < h && (!j || y - stations[j - 1] >= 2)));
    if (gate) {
        assert.equal(services[gate.to].path.at(-1), gate.bridge);
        assert.ok(services[gate.from].path.includes(gate.key));
        assert.ok(!sw[gate.bridge]);
        assert.equal(rails[gate.bridge], 5);
    }
    for (const [id, service] of services.entries()) {
        const {path, turns, end} = long && service.alternative ? service.alternative : service;
        if (bonus !== null) assert.equal(path.includes(bonus), long && id === detour.train);
        let i = start * w, from = 3;
        assert.equal(path.length, turns.length);
        if (gate?.loop && id === gate.from) {
            assert.equal(path.indexOf(gate.left) < path.indexOf(gate.key), true);
            assert.equal(path.indexOf(gate.key) < path.lastIndexOf(gate.left), true);
            assert.equal(path.length - new Set(path).size, gate.right - gate.left + 1);
        } else {
            assert.equal(path.length, new Set(path).size);
        }
        for (const [k, expected] of path.entries()) {
            assert.equal(i, expected);
            assert.ok(i >= 0 && i < w * h);
            const goal = Number(turns[k]);
            const options = sw?.[i];
            if (options) {
                assert.equal(new Set(options).size, 2);
                assert.ok(options.includes(rails[i]) && options.includes(goal));
                clicks += Number(rails[i] !== goal);
            } else {
                assert.ok(Number.isInteger(rails[i]));
                assert.equal(rails[i] < 4, goal < 4);
                if (used.has(i)) assert.equal(rails[i], goal);
                clicks += goal < 4 ? (goal - rails[i] + 4) % 4 : Number(rails[i] !== goal);
            }
            if (used.has(i) && i !== gate?.left) assert.equal(used.get(i), from);
            used.set(i, from);
            rails[i] = goal;
            const a = goal % 4, b = (a + (goal < 4 ? 1 : 2)) % 4;
            assert.ok(a === from || b === from);
            const out = a === from ? b : a;
            if (k === path.length - 1) {
                assert.equal(i, end * w + w - 1);
                assert.equal(out, 1);
            } else {
                assert.ok(!(out === 1 && i % w === w - 1));
                assert.ok(!(out === 3 && i % w === 0));
                from = (out + 2) % 4;
                i += offsets[out];
            }
        }
    }
    assert.equal(clicks, m + (long ? 2 : 0));
    return services.reduce((total, service) =>
        total + new Set(long && service.alternative ? service.alternative.path : service.path).size, 0);
}

test('Each successive stage gives more planning time in all three modes', () => {
    const modes = ['easy', 'normal', 'hard'];
    for (const mode of modes) {
        for (let n = 1; n < levels.length; n++) {
            const current = timetable(n, mode).limit;
            assert.ok(current > timetable(n - 1, mode).limit, mode + ' stage ' + (n + 1));
        }
    }
    for (const [stage, limits] of [
        [1, [45, 30, 18]],
        [8, [72, 48, 29]],
        [14, [96, 64, 38]],
        [17, [111, 74, 44]],
        [20, [120, 80, 48]]
    ]) {
        assert.deepEqual(modes.map(mode => timetable(stage - 1, mode).limit), limits);
    }
});

test('Each difficulty advances departure and increases train speed', () => {
    for (let n = 0; n < levels.length; n++) {
        const easy = timetable(n, 'easy'), normal = timetable(n, 'normal'), hard = timetable(n, 'hard');
        assert.ok(easy.limit > normal.limit && normal.limit > hard.limit && hard.limit > 0);
        assert.ok(easy.speed < normal.speed && normal.speed < hard.speed);
        assert.ok(easy.spacing > normal.spacing && normal.spacing > hard.spacing);
        // The slowest clearance takes two tile lengths (one straight and the engine).
        for (const t of [easy, normal, hard]) assert.ok(t.spacing - 2 / t.speed > 1);
    }
});

test('All 20 stages produce different, solvable routes within the click target', () => {
    let seed = 0xdecade;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    assert.equal(levels.length, 20);
    for (let n = 0; n < levels.length; n++) {
        const routes = new Set();
        for (let j = 0; j < 500; j++) {
            const board = generateLevel(n, random);
            assert.equal(board.w + board.h, 11 + n);
            assert.equal(board.services.length, n < 7 ? 1 : n < 13 ? 2 : 3);
            assert.equal(Boolean(board.sw), n >= 4);
            routes.add(board.services[0].path.join(','));
            assert.equal(Boolean(board.detour), n >= 4);
            assert.equal(board.bonus !== null, n >= 6);
            assert.equal(Boolean(board.gate), n >= 13);
            const shortLength = simulate(board);
            if (board.detour) assert.ok(simulate(board, true) > shortLength);
        }
        assert.ok(routes.size > 100);
    }
});

test('All 136 campaign seeds satisfy every route and the exact click budget',()=>{
    assert.equal(allCampaignBoards.length,136);
    for(const board of allCampaignBoards){
        const direct=simulate(board);
        if(board.detour)assert.ok(simulate(board,true)>direct);
    }
});

test('All 40 mountain missions provide a distinct mandatory detour',()=>{
    assert.equal(mountainBoards.length,40);
    for(const board of mountainBoards){
        assert.ok(board.detour);
        const {train,marker}=board.detour,service=board.services[train];
        assert.equal(service.path.includes(marker),false);
        assert.equal(service.alternative.path.includes(marker),true);
        if(board.bonus!==null)assert.equal(board.bonus,marker);
        assert.ok(simulate(board,true)>simulate(board,false));
    }
});

test('24 independently salted saves preserve every route constraint and generate distinct layouts',()=>{
    const worlds=vm.runInNewContext(source+'\n'+campaignSource+`\nArray.from({length:24},(_,i)=>countryList.flatMap(country=>{
        selectCampaignCountry(country.id);
        const p=createCampaignProgress(null);
        p.layoutSeed=(Math.imul(i+1,0x9e3779b9) ^ country.seeds[0])>>>0 || 1;
        return campaignList.flatMap(c=>c.tiers.map((_,stage)=>campaignBoard(c.id,stage,p)));
    }))`);
    const seen=Array.from({length:136},()=>new Set());
    for(const world of worlds){
        assert.equal(world.length,136);
        for(const [i,{level,board}] of world.entries()){
            const baseline=allCampaignBoards[i];
            assert.equal(board.w,baseline.w);assert.equal(board.h,baseline.h);
            assert.equal(board.m,baseline.m);assert.equal(board.services.length,baseline.services.length);
            assert.equal(Boolean(board.detour),Boolean(baseline.detour));assert.equal(Boolean(board.gate),Boolean(baseline.gate));
            assert.equal(Boolean(board.gate?.loop),Boolean(baseline.gate?.loop));
            const direct=simulate(board);
            if(board.detour)assert.ok(simulate(board,true)>direct);
            seen[i].add(board.services.map(s=>s.path.join(',')).join('|'));
        }
    }
    assert.ok(seen.every(layouts=>layouts.size>1));
});
