'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../country-map.js'),'utf8');
const {internationalCountryMaps,renderInternationalMap}=vm.runInNewContext(source+'\n({internationalCountryMaps,renderInternationalMap})');

function ringData(outline){
    return outline.trim().split(/\s*Z\s*/).filter(Boolean).map(r=>{
        const values=r.replace(/[ML]/g,' ').trim().split(/\s+/).map(Number);
        assert.equal(values.length%2,0);
        const points=[];
        for(let i=0;i<values.length;i+=2)points.push([values[i],values[i+1]]);
        return points;
    });
}
function inside(p,ring){
    let crossing=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [ax,ay]=ring[i],[bx,by]=ring[j];
        if((ay>p.y)!==(by>p.y)&&p.x<(bx-ax)*(p.y-ay)/(by-ay)+ax)crossing=!crossing;
    }
    return crossing;
}
function dist(p,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy;
    const t=d?Math.min(1,Math.max(0,((p.x-a[0])*dx+(p.y-a[1])*dy)/d)):0;
    return Math.hypot(p.x-a[0]-t*dx,p.y-a[1]-t*dy);
}
function nearLand(p,rings){
    return rings.some(r=>inside(p,r)||r.some((a,i)=>dist(p,a,r[(i+1)%r.length])<=2));
}
test('real GB and lower-48 US outline coordinates fit map and contain every city pin',()=>{
    for(const id of ['gb','us']){
        const m=internationalCountryMaps[id],rings=ringData(m.outline);
        assert.ok(rings.length>1);
        assert.ok(rings[0].length>40,'coastline must retain meaningful detail');
        for(const [x,y] of rings.flat()){
            assert.ok(Number.isFinite(x)&&x>=0&&x<=360, x);
            assert.ok(Number.isFinite(y)&&y>=0&&y<=330, y);
        }
        assert.equal(m.places.length,id==='gb'?11:3);
        assert.ok(m.places.every((p,i)=>p.number===i+1&&['left','right','below'].includes(p.labelPosition)));
        for(const p of m.places)assert.ok(nearLand(p,rings),p.city+' must fall within actual map boundary');
        // Tracks begin and end exactly at the corresponding geographic pin, not
        // arbitrary city coordinates.
        for(let i=0;i<(id==='gb'?11:2);i++){
            const numbers=m.tracks[i].match(/-?\d+(?:\.\d+)?/g).map(Number);
            assert.deepEqual(numbers.slice(0,2),[m.places[i].x,m.places[i].y]);
            if(id==='us')assert.deepEqual(numbers.slice(-2),[m.places[i+1].x,m.places[i+1].y]);
        }
    }
    const [london,fort,liverpool]=internationalCountryMaps.gb.places;
    assert.ok(london.y>liverpool.y&&liverpool.y>fort.y&&london.x>liverpool.x&&liverpool.x>fort.x);
    const [chicago,denver,seattle]=internationalCountryMaps.us.places;
    assert.ok(chicago.x>denver.x&&denver.x>seattle.x&&seattle.y<chicago.y);
});
test('renderer is country-specific, accessible, translated and honours each unlocked segment',()=>{
    for(const id of ['gb','us']){
        const m=internationalCountryMaps[id];
        const node='<button data-campaign="demo">Demo</button>';
        const html=renderInternationalMap(id,node,[true,false],x=>'translated: '+x);
        assert.ok(html.includes('data-map-country="'+id+'"'));
        assert.ok(html.includes('role="group" aria-label="translated: '+m.mapLabel+'"'));
        assert.ok(html.includes('viewBox="0 0 360 330"'));
        assert.ok(html.includes('aria-hidden="true"'));
        assert.ok(html.includes(node));
        assert.equal((html.match(/class="map-track map-track-open"/g)||[]).length,1);
        assert.equal((html.match(/class="map-track "/g)||[]).length,id==='gb'?10:1);
        assert.equal((renderInternationalMap(id,node,[true,true],x=>x).match(/class="map-track map-track-open"/g)||[]).length,2);
        assert.ok(renderInternationalMap(id,node,[false,false],x=>x+'<script>').includes('&lt;script&gt;'));
    }
    assert.ok(renderInternationalMap('pl','',[],x=>x).includes('data-map-country="pl"'));
    assert.equal(renderInternationalMap('constructor','',[],x=>x),'');
});

test('precise Polish coastline retains Hel and the Rysy point lies on the southern border, with 11 distinct station anchors',()=>{
    const m=internationalCountryMaps.pl,rings=ringData(m.outline);
    assert.equal(m.places.length,11);assert.equal(m.tracks.length,11);
    assert.ok(rings[0].length>300);
    assert.ok(m.places.every((c,i)=>nearLand(c,rings)&&c.number===i+1));
    const hel={x:m.hel[0],y:m.hel[1]},rysy={x:m.rysy[0],y:m.rysy[1]},gdynia=m.places[2],chabowka=m.places[1];
    assert.ok(nearLand(hel,rings));assert.ok(nearLand(rysy,rings));
    assert.ok(hel.x>gdynia.x&&hel.y<gdynia.y);assert.ok(rysy.y>chabowka.y);
    // The thin finger of land is visible in the actual outline, not only a
    // fabricated label: coast approaches both sides of the peninsula.
    assert.ok(rings[0].filter(([x,y])=>Math.abs(x-hel.x)<5&&Math.abs(y-hel.y)<5).length>=5);
    assert.ok(renderInternationalMap('pl','',[true],x=>x).includes('Rysy (2499 m)'));
    assert.equal((renderInternationalMap('pl','',[true],x=>x).match(/class="map-track map-track-open"/g)||[]).length,1);
});

test('Eleven UK region pins use geographic stations with clear mobile positions and a corridor each',()=>{
    const m=internationalCountryMaps.gb;
    assert.equal(m.places.length,11);assert.equal(m.tracks.length,11);
    assert.deepEqual(Array.from(m.places,p=>p.city),['Londyn','Fort William','Liverpool','Truro','Cardiff','York','Sheffield','Norwich','Exeter','Oxenholme','Edinburgh']);
    const pins=m.places.map(p=>[p.pinX??p.x,p.pinY??p.y]);
    for(const [x,y] of pins){assert.ok(x>=14&&x<=346&&y>=14&&y<=316);}
    for(let i=0;i<pins.length;i++)for(let j=0;j<i;j++)assert.ok(Math.hypot(pins[i][0]-pins[j][0],pins[i][1]-pins[j][1])>=28,'pins overlap: '+i+','+j);
    assert.equal((renderInternationalMap('gb','',Array(11).fill(true),x=>x).match(/class="map-track map-track-open"/g)||[]).length,11);
});
