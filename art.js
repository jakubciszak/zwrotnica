'use strict';
const S=48,half=S/2,ink='#201d30',dark='#382536',cream='#fff0b0',yellow='#ffbd30';
function bevel(g,x,y,w,h,body,hi,lo,edge=ink,th=2){
    box(g,edge,x+2,y,w-4,h);
    box(g,edge,x,y+2,w,h-4);
    box(g,body,x+th,y+th,w-th*2,h-th*2);
    box(g,hi,x+th,y+th,w-th*2,2);
    box(g,hi,x+th,y+th,1,h-th*2);
    box(g,lo,x+th,y+h-th-3,w-th*2,3);
    box(g,lo,x+w-th-2,y+th,2,h-th*2);
}
function turf(g,x,y,n,i){
    let r=rng(9817+n*500+i*27);
    for(let k=0;k<110;k++){
        let a=x+r(S-2),b=y+r(S-2);
        box(g,['#8bb234','#72ab37','#c9de57','#b7d348'][floor(r(4))],a,b,r(2)+1,1);
    }
    const p=forest[i%3];
    switch((i+n)%5){
        case 0:
        case 3:
            oval(g,'#729735',x+26,y+37,19,6);
            fir(g,x+32,y+35,28,forest[1],r);
            fir(g,x+17,y+40,39,p,r);
            bush(g,x+32,y+40,7,5,forest[2],r);
            break;
        case 1:
            oval(g,'#799a35',x+25,y+34,19,5);
            bush(g,x+16,y+25,10,9,forest[2],r);
            rock(g,x+29,y+27,12,10);
            rock(g,x+15,y+33,7,5);
            rock(g,x+37,y+37,4,3);
            break;
        case 2:
            oval(g,'#789b38',x+24,y+36,17,5);
            fir(g,x+22,y+38,36,forest[0],r);
            rock(g,x+34,y+37,6,4);
            break;
        default:
            oval(g,'#7fa837',x+24,y+36,15,4);
            bush(g,x+27,y+30,13,12,p,r);
            bush(g,x+14,y+35,9,7,forest[2],r);
            rock(g,x+35,y+35,6,4);
    }
    for(let j=0;j<5;j++)flower(g,x+5+r(36),y+(j===0?7:37)+r(5),j%3===0?'#fffbd9':'#ffb229');
}
function paver(g,x,y,n,i){
    const r=rng(2+i*1991+n*479);
    const color=['#f1cc86','#f2ce88','#f0c77e','#eec57e'][floor(r(4))];
    box(g,'#ab7547',x,y,S,S);
    box(g,'#c99757',x+1,y+1,S-2,S-1);
    box(g,color,x+1,y+1,S-2,S-3);
    box(g,'#ffe49e',x+2,y+1,S-4);
    box(g,'#ffe199',x+1,y+2,1,S-5);
    box(g,'#e1ad62',x+S-2,y+2,1,S-4);
    for(let j=0;j<30;j++){
        let a=x+4+floor(r(S-9)),b=y+3+floor(r(S-7));
        box(g,j%2?'#e7b970':'#ffda90',a,b,1+r(2));
        if(j%8==0){
            box(g,'#d7a359',a,b,2);
            box(g,'#ffe39a',a,b+1,2);
        }
    }
    for(let j=0;j<4;j++){
        const a=x+(j%2?S-2:0),b=y+(j>1?S-2:0);
        box(g,'#b17f4b',a,b,2,2);
    }
}
const trackCache=new Map();
function track(t,glow=false){
    const key=t+(glow?10:0);
    if(trackCache.has(key))return trackCache.get(key);
    const c=make(S,S),g=ctx(c),straight=t>3;
    const cornerX=t===1||t===0?S:0,cornerY=t===0||t===3?0:S;
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const u=x+.5,v=y+.5,X=Math.abs(cornerX-u),Y=Math.abs(cornerY-v);
        const d=straight?(t===4?u:v)-half:Math.hypot(X,Y)-half;
        const arc=straight?(t===4?v:u):Math.atan2(Y,X)*half;
        const step=straight?8:PI*half/10;
        const ds=Math.abs(arc%step-step/2);
        const r=Math.abs(d),rail=Math.abs(r-7);
        let color;
        if(ds<2.77&&r<12.5)color='#bf8e55';
        if(ds<2.48&&r<11.75){
            color='#482b29';
            if(ds<1.53&&r<10.75)color=arc%step<step/2?'#c88044':'#8d4a2d';
            if(ds<.7&&r<10.5)color='#a55e34';
            if(ds<.63&&r>8.5&&r<10)color='#422731';
        }
        if(rail<2.14){
            color='#342535';
            if(rail<1.1)color=r<7?(glow?'#b4f9ec':'#fffcdd'):(glow?'#31af9e':'#9199a4');
        }
        if(color)box(g,color,x,y);
    }
    trackCache.set(key,c);
    return c;
}
function scenery(g,x,y,n,i,theme){
    if(['mountain','hills','fields','lake','forest'].includes(theme)){turf(g,x,y,n,i);return}
    const r=rng(6219+n*500+i*27);
    if(theme==='city'||theme==='industry'){
        box(g,'#7d9e7a',x,y,S,S);
        box(g,'#9baf97',x+2,y+2,44,44);
        box(g,'#566878',x+5,y+5,38,38);
        box(g,'#42556a',x+8,y+18,33,25);
        box(g,'#cbd6c3',x+10,y+19,30,22);
        box(g,'#526e85',x+10,y+10,29,12);
        box(g,'#f2b573',x+8,y+7,34,6);
        for(let j=0;j<3;j++){
            box(g,'#3f6586',x+13+j*9,y+24,6,6);
            box(g,'#aecfce',x+14+j*9,y+25,4,2);
        }
        box(g,'#4e5965',x+21,y+33,7,8);
        if(i%3===0){box(g,'#606c6c',x+1,y+1,46,46);box(g,'#92ae78',x+4,y+4,40,40);
            fir(g,x+14,y+35,28,forest[1],r);fir(g,x+31,y+40,30,forest[2],r)}
    }else{
        box(g,'#678d99',x,y,S,S);box(g,'#91afb0',x+2,y+2,44,44);
        if(i%3===0){
            box(g,'#27769b',x+3,y+3,42,42);
            for(let j=0;j<7;j++)box(g,'#78b7bb',x+5+r(26),y+5+j*5,9,1);
            box(g,'#d7ad79',x+4,y+4,40,4);box(g,'#805e44',x+4,y+8,40,2);
        }else{
            for(let j=0;j<2;j++){
                const yy=y+5+j*19,body=['#ca6543','#477b97','#c19b43'][(i+j)%3];
                box(g,'#455664',x+4,yy,40,16);box(g,body,x+6,yy+1,36,13);
                for(let z=8;z<42;z+=5)box(g,'#3b505a',x+z,yy+2,1,11);
                box(g,'#ecd193',x+7,yy+2,31,2);
            }
        }
    }
}
function fixedBoard(l,grid,n,portrait,theme='mountain'){
    const w=l.w*S,h=l.h*S,c=make(w+20,h+26),g=ctx(c);
    bevel(g,1,6,w+18,h+20,'#744138','#a85c3a','#47283a','#271e2b',3);
    bevel(g,1,1,w+18,h+18,'#c88745','#ffcd70','#945536','#342133',3);
    bevel(g,7,7,w+6,h+6,'#a6cb48','#70432a','#683a2c','#60332b',2);
    let z=0;
    for(let i=0;i<grid.length;i++){
        const x=10+i%l.w*S,y=10+floor(i/l.w)*S;
        if(grid[i]<0){g.save();if(portrait){g.translate(x,y+S);g.rotate(-PI/2);scenery(g,0,0,n,z++,theme)}else scenery(g,x,y,n,z++,theme);g.restore()}
        else paver(g,x,y,n,i);
    }
    for(let x of [6,w+13])for(let y of [6,h+13]){
        box(g,'#663827',x-1,y-1,3,3);
        box(g,'#ffde87',x-1,y-1,2);
        box(g,'#ed9841',x-1,y,2);
    }
    return c;
}
function trestle(g,x,y,w){
    for(let j=0;j<w-10;j+=21){
        box(g,'#402639',x+j+4,y+9,8,11);
        box(g,'#9b5736',x+j+5,y+9,5,10);
        line(g,'#57302a',x+j+10,y+18,x+j+16,y+12,3);
    }
    box(g,ink,x,y-13,w,29);
    for(let a=1;a<w-1;a+=6){
        box(g,'#905435',x+a,y-12,5,26);
        box(g,'#d89b55',x+a,y-12,5,22);
        box(g,'#ffc471',x+a,y-12,1,23);
    }
    for(let a=0;a<w;a+=S){
        let size=Math.min(S,w-a);
        g.drawImage(track(5),0,0,size,S,x+a,y-24,size,S);
    }
}
function trainSprite(wheels=0,id=0,skin='classic'){
    if(typeof internationalTrainSprite==='function'){const model=internationalTrainSprite(skin,wheels,id);if(model)return model;}
    if(typeof collectionTrainSprite==='function'){const model=collectionTrainSprite(skin,wheels,id);if(model)return model;}
    const c=make(60,40),g=ctx(c),B=(col,...p)=>box(g,col,...p);
    const [red,cr,orange]=fleetColors[id],blue=skin==='brass'?'#98622a':skin==='midnight'?'#152b46':'#3a4357';
    const metallic=skin==='brass'?'#ffcd72':skin==='midnight'?'#7295d0':'#71788a';
    // Roof, cab and boiler
    B(ink,5,5,19,23);
    B(red,7,6,15,19);B(orange,7,6,14,2);
    B(ink,9,9,11,11);
    B('#77cee0',11,10,7,8);B('#dbfaf6',11,10,7,2);
    B('#4193b2',11,16,7,2);B(ink,14,10,1,9);
    B(cream,7,21,15);B('#f99c21',7,22,15);
    B(ink,2,2,25,5);B(ink,4,1,21);
    B(orange,4,3,21,2);B(red,3,4,22,2);
    B(ink,2,20,5,7);
    B(ink,22,12,29,16);B(ink,48,14,5,11);
    B(blue,24,14,24,10);B(metallic,24,14,23,2);
    B('#242639',24,21,25,4); B(skin==='brass'?'#ffe2a1':skin==='midnight'?'#b4d7f0':'#aca89f',25,14,22);
    for(let x of [26,35,45]){
        B(ink,x-1,13,4,13);
        B('#df7d29',x,13,2,12);B('#ffdd51',x,14,2,4);
    }
    B(ink,29,8,7,5);B(ink,30,7,5);
    B(yellow,30,9,5,3);B(cream,31,9,2,2);
    B(ink,39,4,9,10);B(ink,37,2,13,5);
    B(blue,41,6,5,6);B('#62677a',39,3,9,2);B(yellow,40,7,7);
    B(ink,50,12,5,9);B('#ff9b24',51,13,3,7);B(cream,52,14,3,4);
    B(ink,0,25,56,6);B(red,2,26,52,3);B(orange,2,26,51);
    poly(g,ink,49,28,55,28,59,35,48,35);
    poly(g,red,51,29,54,29,57,34,51,34);
    for(let [x,v] of [[13,8],[30,7],[44,6]]){
        let y=39-v;
        oval(g,ink,x,y,v);
        oval(g,'#a6a4a0',x,y,v-2);
        oval(g,cr,x,y,v-3);
        for(let j=0;j<6;j++){
            let a=wheels+j*PI/3;
            line(g,orange,x,y,x+cos(a)*(v-3),y+sin(a)*(v-3));
        }
        oval(g,ink,x,y,2);
        B(yellow,x-1,y-1,2,2);
    }
    let dx=round(3*cos(wheels)),dy=round(3*sin(wheels));
    B(ink,12+dx,30+dy,21,4);
    B('#d4cac3',13+dx,31+dy,19,2);
    B('#fff3c9',13+dx,31+dy,18,1);
    return c;
}
// Small, riveted equipment plates fitted to a locomotive's body. Each
// upgrade has a unique glyph and rank pips; livery and silhouette stay intact.
const workshopModuleArt=Object.freeze({
    precision:{color:'#78d6e5',glyph:['##..','.#..','..#.','..##']},
    switchman:{color:'#adc5ff',glyph:['#.#.','.##.','..#.','..#.']},
    brake:{color:'#ff8276',glyph:['####','#..#','#..#','####']},
    warning:{color:'#ffc750',glyph:['.##.','####','.##.','.##.']},
    departure:{color:'#8cf0ad',glyph:['..#.','.##.','###.','..#.']},
    undo:{color:'#f9a7e5',glyph:['.#..','####','#.#.','..#.']},
    shield:{color:'#9de3d5',glyph:['####','####','.##.','.#..']},
    freight:{color:'#e4ae77',glyph:['####','#.##','####','#.#.']},
    perfect:{color:'#ffe388',glyph:['.#..','####','.##.','#..#']}
});
function drawFittedUpgrades(g,ranks){
    const fittings=Object.entries(ranks).filter(([id,rank])=>workshopModuleArt[id]&&rank>0);
    if(fittings.length>3){
        // Compact color-coded plates show every owned module and its rank
        // without obscuring the body of the locomotive.
        for(let i=0;i<fittings.length;i++){
            const [id,rank]=fittings[i],x=7+i*5,y=23;
            box(g,'#1c2330',x,y,5,7);
            box(g,workshopModuleArt[id].color,x+1,y+1,3,2);
            for(let pip=0;pip<rank;pip++)box(g,'#fff0b0',x+1+pip,y+4,1,1);
        }
        return;
    }
    for(let i=0;i<fittings.length;i++){
        const [id,rank]=fittings[i],{color,glyph}=workshopModuleArt[id],x=12+i*13,y=19;
        box(g,'#1c2330',x,y,11,10);
        box(g,'#9b7954',x+1,y+1,9,8);
        box(g,'#324153',x+2,y+2,7,6);
        box(g,'#dfba7d',x+1,y+1,1,1);box(g,'#dfba7d',x+9,y+8,1,1);
        for(let gy=0;gy<glyph.length;gy++)for(let gx=0;gx<glyph[gy].length;gx++)
            if(glyph[gy][gx]==='#')box(g,color,x+3+gx,y+2+gy,1,1);
        for(let pip=0;pip<rank;pip++)box(g,'#fff0b0',x+2+pip*2,y+7,1,1);
    }
}
function station(id=0){
    const [main,deep,light]=fleetColors[id];
    const c=make(70,68),g=ctx(c);
    function B(col,...p){box(g,col,...p)}
    B(ink,4,55,65,10);
    B('#a27054',5,56,63,7);
    B('#f0b765',6,56,61,3);
    B(ink,45,13,9,16);B('#aa4533',46,15,6,14);
    B(ink,44,12,11,4);B('#d0653d',45,13,9,2);
    B(ink,9,28,51,30);B('#ffd884',11,30,47,26);
    B('#d58341',11,32,47,6);B('#9d5035',11,53,47,3);
    B('#fcf2bc',13,39,44,2);
    for(let x of [12,47]){
        B(ink,x,41,10,10);
        B('#458499',x+1,42,8,7);B('#9dd4e0',x+1,42,7,3);B('#734334',x+4,42,2,7);
        B('#9d5035',x-1,50,12,2);
    }
    poly(g,ink,4,35,11,19,57,19,65,35,64,37,4,37);
    poly(g,deep,6,34,12,21,56,21,62,34);
    for(let k=0;k<4;k++){
        B(main,12-k*1.5,21+k*3,45+k*3,2);
        for(let i=0;i<6;i++)B(deep,14+i*8-k%2*4,21+k*3,1,2);
    }
    B(ink,32,0,2,19);
    B(ink,33,1,15,9);B(main,34,2,13,6);B(light,34,2,12,1);
    B('#a35131',23,30,23,28);B('#ffe399',25,30,19,25);
    poly(g,ink,17,31,33,14,35,14,51,31,51,34,17,34);
    poly(g,main,19,31,34,16,49,31,49,32,19,32);
    poly(g,'#ffe59c',23,33,34,21,45,33,45,36,23,36);
    oval(g,ink,34,32,7);oval(g,'#c88644',34,32,6);oval(g,'#fff6ca',34,32,5);
    B(ink,34,28,1,5);B(ink,34,32,4);
    B(ink,28,41,13,17);B('#7f422e',30,43,9,13);
    B('#3c4152',31,44,7,11);B('#598697',31,44,7,5);
    B(yellow,37,51,1,2);
    B(ink,24,57,21,3);B('#ebbd77',25,57,19,2);B(ink,22,60,25,3);B('#bf8962',23,60,23,2);
    return c;
}
function signal(g,x,y,green){
    box(g,ink,x-2,y-21,4,22);
    box(g,'#fff9c9',x-1,y-19,2,18);
    for(let i=0;i<3;i++)box(g,'#d24232',x-1,y-4-5*i,2,3);
    bevel(g,x-5,y-26,10,13,'#43435a','#6b7b81','#313045',ink,1);
    oval(g,ink,x,y-20,4);
    oval(g,green?'#57ef63':'#ff4c29',x,y-20,3);
    box(g,'#ffffc7',x-1,y-22,2,2);
    box(g,ink,x-4,y-2,8,3);
}
const glyphs={
    'E':'11111/10000/10000/11110/10000/10000/11111',
    'H':'10001/10001/10001/11111/10001/10001/10001',
    'Y':'10001/10001/01010/00100/00100/00100/00100',
    'B':'11110/10001/10001/11110/10001/10001/11110',
    'Z':'11111/00001/00010/00100/01000/10000/11111',
    'W':'10001/10001/10001/10101/10101/11111/01010',
    'R':'11110/10001/10001/11110/10100/10010/10001',
    'O':'01110/10001/10001/10001/10001/10001/01110',
    'T':'11111/00100/00100/00100/00100/00100/00100',
    'N':'10001/11001/11001/10101/10011/10011/10001',
    'I':'111/010/010/010/010/010/111',
    'C':'01111/10000/10000/10000/10000/10000/01111',
    'A':'01110/10001/10001/11111/10001/10001/10001',
    'D':'11110/10001/10001/10001/10001/10001/11110',
    'J':'00111/00010/00010/00010/00010/10010/01100',
    'P':'11110/10001/10001/11110/10000/10000/10000',
    'U':'10001/10001/10001/10001/10001/10001/01110',
    'S':'01111/10000/10000/01110/00001/00001/11110',
    '0':'01110/10001/10011/10101/11001/10001/01110',
    '1':'00100/01100/00100/00100/00100/00100/01110',
    '2':'01110/10001/00001/00010/00100/01000/11111',
    '3':'11110/00001/00001/01110/00001/00001/11110',
    '4':'00010/00110/01010/10010/11111/00010/00010',
    '5':'11111/10000/10000/11110/00001/00001/11110',
    '6':'01110/10000/10000/11110/10001/10001/01110',
    '7':'11111/00001/00010/00100/01000/01000/01000',
    '8':'01110/10001/10001/01110/10001/10001/01110',
    '9':'01110/10001/10001/01111/00001/00001/01110',
    ':':'00/11/11/00/11/11/00','/':'0001/0001/0010/0010/0100/0100/1000'
};
function lettering(c,str,color,logo=false){
    const k=logo?4:2;
    let coords=[],width=0;
    for(const ch of str){
        let rows=glyphs[ch].split('/');
        rows.forEach((s,i)=>[...s].forEach((a,j)=>{if(a==='1')coords.push([width+j*k,i*k])}));
        width+=rows[0].length*k+(logo?6:2);
    }
    c.width=width+(logo?15:0);c.height=7*k+(logo?17:2);
    let g=ctx(c);
    if(logo){
        function layer(offset,pad,color){
            for(const [x,y] of coords){
                for(let j=0;j<k;j++){
                    const u=x+6+floor((28-y-j)/6),v=y+j+4;
                    box(g,color,u-pad,v+offset-pad,6+2*pad,1+2*pad);
                }
            }
        }
        layer(6,3,'#151c2d');
        layer(3,3,'#1c2033');
        layer(0,3,'#1c2033');
        layer(5,0,'#7e302b');
        layer(3,0,'#bb4823');
        layer(1,0,'#ea671c');
        for(const [x,y] of coords){
            for(let j=0;j<k;j++){
                const v=y+j;
                box(g,v<10?'#fff4bc':v<14?'#ffde70':v<22?'#ffbf35':'#ff9421',x+6+floor((28-v)/6),4+v,k+2);
            }
        }
        for(const [x,y] of coords){
            if(!coords.some(([a,b])=>a===x&&b===y-4))box(g,'#fffde1',x+6+floor((28-y)/6),4+y,k+2);
        }
    }else{
        for(let [x,y] of coords)box(g,'#0004',x,y+2,k+1,k);
        for(let [x,y] of coords)box(g,color,x,y,k+1,k);
    }
}


// Road scenery uses the same logical coordinates as the board. Cache the
// static road once per layout; portrait rendering rotates it with the rails.
const streetMargin=32;
function streetSurface(board,traffic){
    const c=make(board.w*S+2*streetMargin,board.h*S+2*streetMargin),g=ctx(c);
    g.translate(streetMargin,streetMargin);
    function band(width,color){
        for(let i=1;i<traffic.raw.length;i++){
            const [x,y]=traffic.raw[i-1],[a,b]=traffic.raw[i];
            // Layer entire bands (not individual tiles) to join every curb
            // and asphalt bend without small gaps at cell boundaries.
            box(g,color,Math.min(x,a)-width/2,Math.min(y,b)-width/2,Math.abs(a-x)+width,Math.abs(b-y)+width);
        }
    }
    band(28,'#665b4c');band(26,'#d7c8a9');band(22,'#7c807b');band(20,'#525a65');
    // Centre-line paint follows the street, including right-angled bends.
    for(let i=1;i<traffic.raw.length;i++){
        const [x,y]=traffic.raw[i-1],[a,b]=traffic.raw[i],dx=Math.sign(a-x),dy=Math.sign(b-y),distance=Math.abs(a-x)+Math.abs(b-y);
        for(let t=5;t<distance-3;t+=13){const end=Math.min(t+6,distance-2);line(g,'#e3d8a4',x+dx*t,y+dy*t,x+dx*end,y+dy*end,1);}
    }
    return c;
}
const streetDeckCache=new Map();
function streetRailDeck(t){
    // The railway spans the road on a separate level. Match the rotating
    // straight/curve geometry of track(t) so none of the legal connections
    // are obscured or represented as a second at-grade crossing.
    if(streetDeckCache.has(t))return streetDeckCache.get(t);
    const c=make(S,S),g=ctx(c),straight=t>=4,cx=t===1||t===0?S:0,cy=t===0||t===3?0:S;
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
        const u=x+.5,v=y+.5,d=straight?(t===4?u:v)-half:Math.hypot(Math.abs(cx-u),Math.abs(cy-v))-half,r=Math.abs(d);
        if(r>=15.8)continue;
        let col=r>=14?'#343e47':r>=12.5?(d<0?'#c3c6b8':'#77828b'):'#69747c';
        if(r>=12.5&&((straight?(t===4?y:x):Math.floor(Math.atan2(Math.abs(cy-v),Math.abs(cx-u))*half))%8===0))col='#4b555d';
        box(g,col,x,y);
    }
    streetDeckCache.set(t,c);return c;
}
function streetTunnelPortal(g,x,y,road,i,w){
    // Dark portals at the ends of separated sections make it clear that
    // street traffic runs underneath the railway, never through an extra gate.
    // Draw them before rails and switch indicators so controls stay legible.
    const k=road.cells.indexOf(i),prev=road.cells[k-1],next=road.cells[k+1];
    const dir=(other,first)=>other===undefined?(road.vertical?(first?0:2):(first?3:1)):other===i-w?0:other===i+1?1:other===i+w?2:3;
    for(const [other,first] of [[prev,true],[next,false]]){
        if(road.underpasses.includes(other))continue;
        g.save();g.translate(x+half,y+half);g.rotate(dir(other,first)*PI/2);
        box(g,'#626c73',-13,-24,26,10);box(g,'#c7c9bc',-13,-24,26,2);
        box(g,'#303943',-10,-22,20,7);box(g,'#777e81',-13,-22,3,8);box(g,'#777e81',10,-22,3,8);
        g.restore();
    }
}
const streetCarColors=['#edb444','#3ca0c9','#b64f45','#6cab62','#c6c6d1','#8974ca'];
function streetCars(g,board,road,traffic,below){
    if(!traffic)return;
    for(const car of traffic.cars){
        const p=streetCarPosition(traffic,car);if(!p)continue;
        const col=Math.floor(p.x/S),row=Math.floor(p.y/S),tile=row*board.w+col;
        const under=col>=0&&col<board.w&&row>=0&&row<board.h&&road.underpasses.includes(tile);
        if(under!==below)continue;
        const paint=streetCarColors[car.lane*3+car.id];
        g.save();g.translate(round(p.x),round(p.y));g.rotate(p.angle);
        // Small overhead car: wheels, colour, two windows and headlights.
        box(g,'#303039',-6,-3,13,7);box(g,ink,-4,-4,3,2);box(g,ink,2,-4,3,2);box(g,ink,-4,3,3,2);box(g,ink,2,3,3,2);
        box(g,paint,-5,-3,11,6);box(g,'#def1ef',2,-2,2,4);box(g,'#374f63',-4,-2,2,4);
        box(g,'#f9efc6',5,-3,1,1);box(g,'#f9efc6',5,2,1,1);
        box(g,car.waiting?'#ff3e37':'#a64840',-5,-3,1,1);box(g,car.waiting?'#ff3e37':'#a64840',-5,2,1,1);
        g.restore();
    }
}
