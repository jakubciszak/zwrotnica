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
    if(['mountain','hills','fields','lake','forest','coast'].includes(theme)){turf(g,x,y,n,i);return}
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

// Original pixel-art interpretations of real station exteriors (sources in
// docs/station-architecture.md). Architecture has its own palette; the board's
// independent colored flag/arrival badge continues to identify each train.
const stationArchitecture=Object.freeze({
    'pl-warszawa-centralna':'centralna','pl-warszawa-wschodnia':'wschodnia','pl-gdynia-glowna':'gdynia',
    'pl-wroclaw-glowny':'wroclaw','pl-zakopane':'zakopane','pl-wolsztyn':'wolsztyn','pl-leszno':'leszno','pl-leszno-historic':'leszno-historic','gb-london-st-pancras':'pancras',
    'gb-glasgow-queen-street':'glasgow','gb-liverpool-lime-street':'liverpool',
    'gb-st-erth':'st-erth','gb-cardiff-central':'cardiff','gb-pontypridd':'pontypridd',
    'gb-york':'york','gb-scarborough':'scarborough','gb-sheffield':'sheffield','gb-norwich':'norwich',
    'gb-dawlish':'dawlish','gb-windermere':'windermere','gb-edinburgh-waverley':'waverley',
    'gb-corrour':'corrour','gb-glenfinnan':'glenfinnan',
    'us-chicago-union':'chicago','us-denver-union':'denver','us-seattle-king-street':'seattle','us-portland-union':'portland'
});
const stationFacadeCache=new Map(),stationBoardCache=new Map(),stationPortraitCache=new Map();
function stationFacade(id){
    if(!Object.hasOwn(stationArchitecture,id))return null;
    if(stationFacadeCache.has(id))return stationFacadeCache.get(id);
    const c=make(140,112),g=ctx(c),kind=stationArchitecture[id];
    const edge='#282638',stone='#d7c8aa',stoneHi='#f1e2c5',stoneLo='#ad9880',brick='#ad5944',brickHi='#d98155',brickLo='#793c3e',glass='#355d75',glassHi='#79afbb',glassLo='#243e56',roof='#45505e';
    const B=(col,x,y,w,h)=>box(g,col,x,y,w,h),P=(col,...coords)=>poly(g,col,...coords);
    function wall(x,y,w,h,body,hi,lo){B(edge,x,y,w,h);B(body,x+2,y+2,w-4,h-4);B(hi,x+2,y+2,w-5,2);B(lo,x+w-5,y+4,3,h-6);B(lo,x+2,y+h-5,w-4,3);}
    function band(x,y,w,col=stone){B(edge,x,y,w,5);B(col,x+1,y+1,w-2,2);B(stoneLo,x+1,y+3,w-2,1);}
    function window(x,y,w,h,trim=stoneHi){B(edge,x,y,w,h);B(trim,x+1,y+1,w-2,1);B(glass,x+1,y+2,w-2,h-3);B(glassHi,x+1,y+2,w-2,2);B(glassLo,x+w-3,y+4,2,h-5);B(trim,x+Math.floor(w/2),y+3,1,h-4);B(trim,x,y+h,w,1);}
    function arch(x,y,w,h,trim=stoneHi,point=false){const m=Math.floor(w/2),r=point?Math.min(m,7):Math.min(m,5);for(let i=0;i<r;i++){const d=point?r-i:Math.max(0,Math.floor(r-Math.sqrt(Math.max(0,r*r-(r-i)*(r-i)))));B(edge,x+d,y+i,w-d*2,1);}B(edge,x,y+r,w,h-r);for(let i=1;i<r;i++){const d=point?r-i:Math.max(0,Math.floor(r-Math.sqrt(Math.max(0,r*r-(r-i)*(r-i)))));B(trim,x+d+1,y+i,w-d*2-2,1);}B(trim,x+1,y+r,w-2,h-r-1);B(glass,x+3,y+r,w-6,h-r-2);B(glassHi,x+3,y+r,w-6,2);B(glassLo,x+w-5,y+r+2,2,h-r-4);B(trim,x+m,y+r,1,h-r);}
    function clock(x,y,r){oval(g,edge,x,y,r+2);oval(g,stoneLo,x,y,r+1);oval(g,'#fff0c1',x,y,r);B(edge,x,y-r+2,1,r-1);B(edge,x,y,r-2,1);B(edge,x-1,y+r-2,2,1);}
    function pitched(x,y,w,h,col=roof){const m=x+Math.floor(w/2);P(edge,x,y+h,m,y,x+w,y+h);P(col,x+4,y+h-2,m,y+3,x+w-4,y+h-2);P('#647280',x+4,y+h-2,m,y+3,m+1,y+7,x+11,y+h-2);B(edge,x-2,y+h,w+5,3);}
    function pilaster(x,y,h,w=5){B(edge,x,y,w,h);B(stoneHi,x+1,y+2,Math.max(1,w-2),h-4);B(stoneLo,x+w-2,y+2,1,h-4);B(stone,x-1,y,w+2,3);B(stoneLo,x-1,y+h-3,w+2,3);}
    // Sparse masonry and slate marks, kept inside walls rather than painting
    // windows. These new UK sprites use the same local indexed pixel palette.
    function texture(x,y,w,h,light,shade,step=5){
        for(let yy=y+2;yy<y+h-2;yy+=step){
            const offset=((yy-y)/step|0)%2?3:0;
            for(let xx=x+2+offset;xx<x+w-4;xx+=7){B(shade,xx,yy,4,1);B(light,xx+1,yy+1,3,1);}
        }
    }
    function hip(x,y,w,h,col=roof){
        const inset=Math.floor(w*.18);P(edge,x,y+h,x+inset,y,x+w-inset,y,x+w,y+h);
        P(col,x+3,y+h-2,x+inset+1,y+2,x+w-inset-1,y+2,x+w-3,y+h-2);
        P('#647783',x+3,y+h-2,x+inset+1,y+2,x+inset+4,y+2,x+inset,y+h-2);
        for(let yy=y+4;yy<y+h-1;yy+=4){const d=Math.floor(inset*(1-(yy-y)/h));B('#394653',x+d+3,yy,w-2*d-6,1);}
        B(edge,x-1,y+h,w+2,3);B('#9ca6a6',x,y+h,w,1);
    }
    function fascia(x,y,w,trim='#d9dbc6',iron='#334751'){
        B(edge,x,y,w,5);B(trim,x+1,y+1,w-2,2);
        for(let xx=x+2;xx<x+w-1;xx+=4){B(trim,xx,y+3,2,2);B(iron,xx+2,y+2,1,1);}
    }
    function canopyPosts(x,y,w,height,trim='#c7d0c4'){
        for(let xx=x+3;xx<x+w-1;xx+=20){B(edge,xx,y,3,height);B(trim,xx+1,y+1,1,height-2);B(ironColor,xx-2,y+height-2,7,2);P(edge,xx,y+2,xx+5,y+2,xx+2,y+7);}
    }
    const ironColor='#4b4a47';
    function roofDome(x,y,w,h){
        const m=x+w/2;
        for(let yy=0;yy<h;yy++){
            const t=(yy+1)/h,dx=Math.floor((w/2)*Math.sqrt(1-(1-t)*(1-t)));
            B(edge,Math.floor(m-dx),y+yy,dx*2,1);if(dx>2)B('#657582',Math.floor(m-dx)+1,y+yy,dx*2-2,1);
            if(dx>4)B('#9da8aa',Math.floor(m-dx)+3,y+yy,2,1);
        }B(edge,x-1,y+h,w+2,3);B('#9aa1a0',x,y+h,w,1);
    }
    // Plinth below every building; neutral trim instead of repainting historic masonry.
    B(edge,5,101,130,7);B('#756e70',7,102,126,4);B('#b8ab94',8,102,124,1);
    switch(kind){
        case 'centralna': { // Broad floating late-modernist roof over a glazed hall.
            wall(17,57,106,46,'#c4c4bd','#e7e6d7','#9aa4a5');
            B(edge,20,50,100,35);B(glass,22,52,96,31);B(glassHi,22,53,96,5);
            for(let x=23;x<119;x+=10){B('#a3b6b5',x,51,2,34);B(glassLo,x+5,58,5,24);B(glassHi,x+1,58,3,7);}
            // Polygonal canopy underside, thin freestanding steel supports.
            P(edge,3,47,19,30,121,30,137,47,130,58,10,58);P('#e1ded1',7,46,22,33,118,33,133,46,128,50,12,50);
            P('#a9acaa',8,48,132,48,128,55,12,55);B('#f8ebd3',12,47,116,2);
            for(let x of [19,45,95,119]){B(edge,x,55,3,43);B('#e6dfc9',x+1,56,1,40);}
            B(edge,51,60,37,8);B('#294b68',52,61,35,6);B(glassHi,55,63,29,1);B('#f0e2bd',55,65,21,1);
            for(let x=43;x<=88;x+=8)window(x,83,8,18);B(stoneHi,18,98,104,3);break;
        }
        case 'wschodnia': { // Lubelska suburban hall: long glass facade under the distinctive folded canopy.
            wall(12,65,116,39,'#b5b4aa','#dfded3','#8d9496');
            B(edge,16,50,108,43);B(glass,18,52,104,39);for(let x=18;x<122;x+=9){B('#a6b0af',x,51,2,42);B(glassHi,x+2,54,5,9);B(glassLo,x+5,70,3,20);}
            P(edge,3,52,27,34,49,46,70,34,91,46,113,34,137,52,137,58,3,58);
            P('#e5dfce',7,52,27,38,49,50,70,38,91,50,113,38,133,52,133,54,7,54);B('#acb2ae',6,55,128,2);
            for(let x=29;x<115;x+=20)pilaster(x,56,43,3);for(let x=42;x<96;x+=9)window(x,84,8,18);
            B(edge,47,66,46,7);B('#2c5972',48,67,44,5);break;
        }
        case 'gdynia': { // Postwar modernist/classical symmetry, central tall glazed entrance, low wings.
            wall(7,55,126,49,'#c6c3b4','#e6dec6','#a2a19a');wall(32,32,76,71,'#dad0b9','#f3e7d0','#ada795');
            band(30,31,80);band(5,54,27);band(108,54,27);band(31,43,78,'#b9b7aa');
            for(let x=14;x<30;x+=8)window(x,64,6,14);for(let x=111;x<130;x+=8)window(x,64,6,14);
            for(let x=14;x<30;x+=8)window(x,85,6,15);for(let x=111;x<130;x+=8)window(x,85,6,15);
            for(let x=42;x<103;x+=11)window(x,49,8,33);for(let x of [37,51,65,79,93,103])pilaster(x,46,51,4);
            B(edge,43,83,54,19);B(glass,45,85,50,15);for(let x=46;x<95;x+=10)B(stoneHi,x,84,2,17);
            B(edge,47,37,46,5);B('#676e75',49,38,42,3);B(stoneHi,8,99,124,3);break;
        }
        case 'wolsztyn': { // Modernist rail/bus station rebuilt 2019–2020: white block, black-red canopies and freestanding clock tower.
            const white='#e1ddd2',whiteHi='#fff2d6',whiteLo='#b6b8b2',black='#343342',red='#b9473d';
            wall(20,37,77,65,white,whiteHi,whiteLo);B(edge,18,35,81,4);B(whiteHi,20,36,77,1);
            for(let x=28;x<94;x+=12){window(x,46,9,20,'#a5a9a8');B(glassHi,x+1,48,5,4);}
            B(edge,26,70,66,29);B(glass,28,72,62,25);for(let x=30;x<90;x+=12){B(black,x,71,2,27);B(glassHi,x+2,74,7,8);}
            // Angular continuous canopy connecting the glass hall to the bus shelter.
            P(edge,7,67,100,67,132,75,137,86,7,86);P(black,9,69,100,69,131,77,134,83,9,83);B(red,10,81,123,2);
            wall(99,85,33,18,black,'#68666d','#262a37');for(let x=103;x<131;x+=8)window(x,87,7,13,'#c7c7ba');B(red,118,86,5,15);
            for(let x of [11,33,72,97,131]){B(edge,x,85,4,17);B('#777984',x+1,86,1,15);}
            wall(7,22,12,80,black,'#6e717b','#262835');B(edge,5,19,16,6);B(black,6,20,14,4);clock(13,30,5);B(red,10,42,6,2);
            B(edge,37,65,39,5);B('#4c5158',39,66,35,3);B(whiteHi,44,67,25,1);B(whiteLo,21,99,75,3);break;
        }
        case 'leszno': { // Current modernist station after 2010–2012 modernization; orange upper facade and dark glazed base.
            const orange='#dc783d',orangeHi='#f4a052',orangeLo='#ad592f';
            wall(8,56,124,47,'#43474b','#6b7779','#303238');wall(11,31,118,36,orange,orangeHi,orangeLo);
            P(edge,129,31,137,37,137,67,129,67);P(orangeLo,130,34,136,39,136,65,130,65);B(orangeHi,12,32,115,2);
            B(edge,34,40,67,18);B(glass,36,42,63,14);for(let x=37;x<99;x+=4)B('#9ba8a6',x,42,1,14);for(let y=45;y<56;y+=4)B('#bab9a6',36,y,63,1);
            B(edge,8,66,125,4);B('#4f555c',9,66,123,2);for(let x=14;x<126;x+=10)window(x,72,8,26,'#959e9b');
            B(edge,53,75,31,26);B(glass,55,77,27,22);for(let x=56;x<82;x+=8)B('#b8c5bd',x,77,1,22);
            B('#aaa99e',38,99,61,3);B(edge,57,27,28,5);B('#7399ad',59,28,24,2);break;
        }
        case 'leszno-historic': { // Original interpretation of documented castle-like front: square corner turrets, parapets, tall central arch and entrance canopy.
            const masonry='#be9b72',light='#e8ca9e',shadow='#927557';
            wall(7,50,126,54,masonry,light,shadow);wall(36,39,68,65,masonry,light,shadow);
            // Low wings, stone cornice, repeated crenellations; paired projecting towers have their own tiny corner turrets.
            for(let x=8;x<133;x+=8){B(edge,x,45,4,7);B(light,x+1,46,2,5);}band(7,52,126,light);
            for(let x of [30,89]){
                wall(x,20,20,84,masonry,light,shadow);band(x-1,31,22,light);band(x-1,61,22,light);
                for(let tx of [x-2,x+17]){wall(tx,13,6,17,masonry,light,shadow);B(edge,tx-1,11,8,4);B(light,tx,12,6,2);}
                window(x+6,37,8,15,light);window(x+6,68,8,16,light);B(shadow,x+2,91,16,2);
            }
            for(let x=51;x<89;x+=7){B(edge,x,34,4,8);B(light,x+1,35,2,6);}band(50,42,39,light);
            // Centre: broad round-headed window arch, then the documented low entrance canopy.
            for(let yy=0;yy<18;yy++){
                const d=18-Math.floor(Math.sqrt(18*18-(17-yy)*(17-yy)));
                B(edge,52+d,51+yy,36-d*2,1);if(36-d*2>4)B(light,54+d,52+yy,32-d*2,1);
                if(yy>=4){const inner=15-Math.floor(Math.sqrt(15*15-(17-yy)*(17-yy)));B(glass,55+inner,51+yy,30-inner*2,1);}
            }
            B(edge,52,68,36,12);B(light,54,68,32,12);B(glass,56,68,28,12);B(light,56,68,28,1);B(light,69,56,2,23);
            P(edge,49,78,91,78,97,86,43,86);P(roof,50,80,90,80,93,84,47,84);B(light,47,85,46,1);
            B(edge,51,86,38,18);B(glassLo,53,88,34,14);for(let x of [54,65,76,87])B(light,x,87,2,16);
            for(let x of [9,20,112,123]){window(x,62,8,15,light);arch(x,83,8,19,light);}
            // Narrow ornamental band below western and eastern parapets; relief rather than an invented exact coat of arms.
            for(let x of [10,17,24,111,118,125])B(shadow,x,56,3,4);B(light,9,100,122,2);break;
        }
        case 'wroclaw': { // Castle-like neo-Gothic ochre facade, crenellated parapets and paired turrets.
            const gold='#c78a4c',goldHi='#edc17a',goldLo='#a36446';
            wall(6,54,128,50,gold,goldHi,goldLo);wall(46,32,48,72,gold,goldHi,goldLo);
            for(let x of [15,43,85,113]){wall(x,37,13,65,gold,goldHi,goldLo);for(let xx=x;xx<x+13;xx+=5)B(edge,xx,32,3,6);for(let xx=x+1;xx<x+13;xx+=5)B(goldHi,xx,33,2,4);arch(x+3,46,7,16,goldHi,true);}
            for(let x=7;x<134;x+=7){B(edge,x,50,4,5);B(goldHi,x+1,51,2,4);}for(let x=47;x<94;x+=7){B(edge,x,28,4,5);B(goldHi,x+1,29,2,4);}
            band(6,64,128,goldHi);band(46,43,48,goldHi);
            for(let x of [8,29,101,124])arch(x,72,8,22,goldHi,true);
            for(let x of [52,65,78])arch(x,49,11,26,goldHi,true);arch(54,79,32,25,goldHi,true);clock(70,38,5);
            B(goldHi,7,98,126,3);break;
        }
        case 'zakopane': { // Original masonry two-storey main block, lower side wing, tiled pitched roofs.
            const plaster='#ead9ae';wall(9,65,122,39,plaster,'#f8eaca','#b5a080');wall(14,48,66,56,plaster,'#faf0d0','#b9a17c');
            pitched(7,28,80,23,'#a65540');pitched(78,49,61,19,'#9b4e3e');
            for(let x of [20,39,58]){window(x,54,12,16,'#f5e5c4');window(x,77,12,20,'#f5e5c4');}
            for(let x of [86,101,116])window(x,76,11,21,'#f5e5c4');B(edge,40,81,15,23);B('#663e30',42,83,11,19);B(glassHi,44,84,7,7);
            B('#d4bd96',15,72,64,2);B(edge,77,71,49,7);B('#405a64',78,72,47,5);B('#e8d9b1',84,73,35,2);break;
        }
        case 'pancras': { // Gothic Revival former hotel: brick gables, spires, huge asymmetric clock tower.
            wall(10,55,120,49,brick,brickHi,brickLo);wall(18,36,82,69,brick,brickHi,brickLo);
            for(let x of [19,47,75]){pitched(x-4,17,28,25,roof);wall(x,40,20,62,brick,brickHi,brickLo);arch(x+5,43,10,17,stoneHi,true);arch(x+4,64,12,19,stoneHi,true);}
            for(let x=8;x<96;x+=16){arch(x,84,13,18,stoneHi,true);B(stoneLo,x-1,81,15,2);}
            wall(101,18,27,86,brick,brickHi,brickLo);pitched(97,2,35,18,'#39495b');B(edge,114,0,2,7);B(stoneHi,103,20,23,3);clock(114,32,8);band(100,43,29,stoneHi);
            arch(107,52,14,24,stoneHi,true);arch(107,80,14,22,stoneHi,true);for(let y of [63,80])band(15,y,84,stoneHi);
            for(let x of [14,42,70,99,128]){B(stoneLo,x,41,3,63);B(stoneHi,x,43,1,57);}break;
        }
        case 'glasgow': { // Angular glass facade over Victorian barrel-shed silhouette.
            P(edge,13,61,20,32,42,19,70,15,98,19,120,32,127,61);P(roof,17,60,24,35,44,23,70,19,96,23,116,35,123,60);
            P(edge,4,42,112,29,136,51,136,103,4,103);P(glass,7,45,111,33,133,53,133,100,7,100);
            for(let x=9;x<133;x+=10){B('#859eab',x,51,2,49);B(glassHi,x+2,55,6,17);B(glassLo,x+4,78,4,21);}for(let y=58;y<100;y+=14)B('#a9b5b0',7,y,126,2);
            P(edge,3,42,112,27,137,50,134,55,110,35,4,49);P('#d7dad1',4,43,111,29,132,48,111,33,4,46);
            B(edge,31,81,78,22);B(glassLo,33,83,74,19);for(let x=34;x<108;x+=12)B('#c4c8bd',x,83,2,19);break;
        }
        case 'liverpool': { // Chateau-like front of former railway hotel, shed arch visible alongside.
            P(edge,74,61,80,41,91,31,108,27,124,32,136,46,139,61,139,102,74,102);P(roof,77,60,83,44,93,35,108,31,122,36,133,48,136,60);
            arch(81,42,51,59,'#a3aea7');for(let x=87;x<128;x+=8)B('#82959c',x,56,1,43);
            wall(6,48,80,56,stone,stoneHi,stoneLo);wall(19,35,28,69,stone,stoneHi,stoneLo);wall(59,39,23,65,stone,stoneHi,stoneLo);
            pitched(15,16,35,23,'#3f505c');pitched(55,23,32,19,'#3f505c');pitched(5,35,15,15);pitched(44,34,16,14);
            for(let x of [11,25,36,49,64,74]){window(x,52,8,16);arch(x,76,8,23,stoneHi);}band(6,69,80);clock(34,40,5);break;
        }
        case 'st-erth': { // Granite station of c.1852, hipped Delabole slate, ornate canopies.
            const granite='#96978e',hi='#c4c0aa',lo='#6c746f';
            wall(13,62,107,42,granite,hi,lo);texture(15,64,103,37,'#a8a99a','#777e76');
            wall(93,52,32,51,granite,hi,lo);texture(96,54,27,45,'#a8a99a','#767e76');
            hip(9,43,86,20);hip(88,34,40,19);
            for(let x of [25,75,103]){wall(x,37,8,15,granite,hi,lo);B(edge,x-1,35,10,3);B('#b8b2a1',x,35,8,1);}
            for(let x of [19,47,63,100])arch(x,72,13,22,hi);
            for(let x of [34,78]){arch(x,67,13,36,hi);B('#576558',x+4,81,5,20);B('#b7cfc2',x+4,72,5,5);}
            P(edge,7,69,123,69,132,78,132,85,7,85);P('#647883',9,71,122,71,129,78,9,78);fascia(6,79,128,'#d7dbc5');
            canopyPosts(7,84,126,18);B('#8eAAA2',15,99,108,2);B(edge,58,87,27,5);B('#e4dabe',60,88,23,2);
            break;
        }
        case 'cardiff': { // Portland stone classical 1930s frontage, two pedimented end pavilions.
            const pale='#ded3b6',h='#faeacd',l='#a9a69a';
            wall(8,51,124,53,pale,h,l);texture(11,54,118,45,'#e8dcc0','#c9bea6',7);
            hip(21,36,98,19,'#58646e');
            for(let x of [7,98]){wall(x,35,35,69,pale,h,l);pitched(x-1,25,37,16,'#c6bda8');band(x-1,42,37,h);
                for(let j=0;j<3;j++){arch(x+5+j*9,48,8,19,'#eee5cd');pilaster(x+2+j*10,44,31,3);}
                B('#536675',x+4,78,27,19);for(let xx=x+5;xx<x+31;xx+=8)B(h,xx,77,2,22);}
            wall(44,55,52,48,pale,h,l);clock(70,34,6);B(edge,54,48,32,5);B('#877963',56,49,28,2);
            for(let x of [46,58,70,82])arch(x,57,10,24,h);
            P(edge,41,75,99,75,104,80,104,84,37,84);P('#68818a',41,77,99,77,102,81,39,81);fascia(37,80,67,'#d0d5c7');
            for(let x=45;x<95;x+=10)window(x,87,9,15,h);
            B('#6f7473',8,99,124,3);B('#aaa9a1',8,99,124,1);break;
        }
        case 'pontypridd': { // Edwardian curved island platform, brick and terracotta buildings beneath canopy.
            const terracotta='#bb7a57',tHi='#e3ad7a',tLo='#804f46',dark='#4d5361';
            wall(15,56,110,48,terracotta,tHi,tLo);texture(17,58,105,43,'#c98e69','#9b644f');
            for(let x=16;x<126;x+=18){B(edge,x,55,3,3);B(tHi,x,56,3,2);B(edge,x,60,3,37);B(tHi,x+1,61,1,35);}
            band(14,62,112,tHi);
            for(let x of [23,45,87,109]){window(x,72,11,15,tHi);P(tHi,x-1,72,x+5,67,x+12,72);B(tLo,x,94,11,2);}
            for(let x of [62,76]){window(x,71,10,30,tHi);B('#884c43',x+2,87,6,13);}
            // Long segmental pierced canopy, exposed trusses and curved edge.
            P(edge,5,57,16,42,48,34,89,34,123,42,135,57,135,65,5,65);
            P(dark,9,56,18,44,49,37,89,37,121,44,131,56);P('#819097',19,43,49,36,89,36,121,43,120,47,89,41,49,41,20,47);
            fascia(4,58,132,'#d4c6a9');canopyPosts(8,64,125,39,'#9b9d91');for(let x of [25,65,105]){B(edge,x,94,13,2);B('#857f6d',x+1,92,11,2);}
            B(edge,40,79,25,6);B('#ede4cc',42,80,21,3);B('#7e807b',6,100,128,3);break;
        }
        case 'york': { // Yellow Scarborough brick arcaded portico backed by glazed train shed.
            const yellow='#c9ac75',hi='#ebd19a',lo='#99805f';
            P(edge,5,57,11,38,25,21,44,14,70,11,96,14,115,21,129,38,135,57,135,85,5,85);
            P('#7a919a',8,56,14,40,27,24,45,17,70,14,95,17,113,24,126,40,132,56,132,83,8,83);
            for(let x=15;x<126;x+=10){const dy=Math.abs(x-70);const y=17+Math.floor(dy*dy/105);B('#425966',x,y,2,58-y);B('#c3d6cf',x+2,y+3,4,Math.max(3,41-y));}
            P('#41535e',7,54,17,37,32,23,48,16,70,13,92,16,108,23,123,37,133,54,129,56,119,40,105,27,90,20,70,17,50,20,35,27,21,40,11,56);
            wall(5,62,130,42,yellow,hi,lo);texture(8,65,124,36,'#dbbe85','#b39566');band(5,65,130,hi);
            for(let x=11;x<131;x+=14){arch(x,73,11,27,hi);B(hi,x+5,81,1,20);B('#ddc285',x+4,72,3,2);pilaster(x-2,70,32,3);}
            for(let x=8;x<134;x+=8){B(edge,x,57,4,6);B(hi,x+1,58,2,4);}band(5,61,130,hi);
            P(edge,7,75,133,75,137,80,3,80);P('#759197',8,76,132,76,134,78,6,78);
            clock(42,72,4);B(edge,58,85,24,18);B(glassLo,60,87,20,15);B(hi,69,87,2,16);break;
        }
        case 'scarborough': { // Three classical pavilions; 1882 Baroque clock tower with lead dome.
            const sandstone='#c7b18b',hi='#eddbb6',lo='#9b8973';
            wall(7,62,126,42,sandstone,hi,lo);texture(10,65,119,36,'#d1bf9c','#ad9b7d');
            for(let x of [8,99]){wall(x,48,31,56,sandstone,hi,lo);pitched(x-2,38,35,14,'#8a9495');band(x-1,54,33,hi);for(let xx=x+6;xx<x+27;xx+=13)arch(xx,68,11,31,hi);}
            for(let x of [42,53,84,95])window(x,74,7,19,hi);
            wall(56,44,28,60,sandstone,hi,lo);band(54,48,32,hi);arch(61,74,18,29,hi);
            wall(60,18,20,33,sandstone,hi,lo);band(57,18,26,hi);band(57,45,26,hi);clock(70,32,7);
            roofDome(57,3,26,15);B(edge,68,0,4,4);B('#a3abaf',69,0,2,3);
            for(let x of [58,79])pilaster(x,22,24,4);
            P(edge,38,68,58,68,58,75,38,75);P('#71909b',40,69,57,69,57,72,40,72);
            P(edge,82,68,103,68,103,75,82,75);P('#71909b',83,69,101,69,101,72,83,72);break;
        }
        case 'sheffield': { // Edwardian gritstone porte-cochère, repeated elliptical glazing and coped gables.
            const grit='#baa884',hi='#e4cfaa',lo='#8d7b68';
            wall(7,51,126,53,grit,hi,lo);texture(9,54,121,45,'#c9b797','#a6937c');
            for(let x=10;x<130;x+=20){
                P(edge,x-2,53,x+8,37,x+18,53);P(grit,x,51,x+8,40,x+16,51);P(hi,x,50,x+8,40,x+9,43,x+3,50);
                oval(g,lo,x+8,48,3);B(hi,x+7,47,1,2);
                arch(x+1,62,17,36,hi);B(grit,x+8,70,2,29);B('#7f9497',x+4,71,4,11);B('#8f9b9d',x+11,71,3,9);
            }
            for(let x of [8,29,49,69,89,109,130]){pilaster(x-1,57,44,4);oval(g,lo,x+1,50,3);B(hi,x,48,2,2);}
            band(7,56,126,hi);clock(18,46,5);B(edge,61,47,18,7);B(hi,64,48,12,4);
            P(edge,8,95,132,95,137,101,3,101);P('#9e978d',9,97,131,97,134,99,6,99);B('#ddd3bb',5,100,130,2);break;
        }
        case 'norwich': { // 1886 red brick and stucco, central dome lantern and clocked pediment.
            const red='#aa5848',hi='#d58c64',lo='#793c3e';
            wall(6,42,128,62,red,hi,lo);texture(8,46,124,55,'#c27756','#944b43');
            wall(45,28,50,76,red,hi,lo);roofDome(47,4,46,25);wall(65,0,10,9,'#888f94','#c4c9bd','#505e68');
            for(let x of [7,33,95,121])pilaster(x,42,59,5);
            for(let x of [15,25,38,100,113]){window(x,51,8,16,stoneHi);P(stoneHi,x-1,50,x+4,46,x+9,50);arch(x,76,9,25,stoneHi);}
            for(let x of [48,61,75,88]){pilaster(x-1,39,40,3);window(x+3,48,9,22,stoneHi);}
            band(6,69,128,stoneHi);band(44,31,52,stoneHi);
            P(edge,58,38,70,22,82,38);P(stoneHi,60,36,70,24,80,36);clock(70,32,4);
            wall(39,77,62,27,stone,stoneHi,stoneLo);for(let x of [43,62,81])arch(x,82,16,20,stoneHi);
            band(38,77,64,stoneHi);for(let x=41;x<101;x+=6){B(edge,x,71,3,6);B(stoneHi,x+1,72,1,4);}
            for(let x of [10,33,105,126]){B(edge,x,30,7,13);B(red,x+1,31,5,10);B(stoneHi,x,30,7,2);}break;
        }
        case 'dawlish': { // Italianate two-storey stucco and granite, platform and seawall motif.
            const cream='#e8ddc1',hi='#fff1ce',lo='#aeb0a4',slate='#566675';
            wall(10,46,77,57,cream,hi,lo);texture(13,48,70,50,'#efe5cd','#c6bda5',7);hip(6,29,85,18,slate);
            for(let x of [16,49,68]){B(edge,x,23,7,18);B(cream,x+1,25,5,14);B('#a96858',x+1,23,5,3);}
            for(let x of [18,36,54,72]){window(x,56,11,15,hi);B(hi,x-1,54,13,2);arch(x,77,11,23,hi);}
            band(9,73,79,hi);wall(90,66,42,38,cream,hi,lo);pitched(88,48,46,19,slate);for(let x of [95,110,123])window(x,75,8,25,hi);
            P(edge,6,76,89,76,98,82,98,87,6,87);P('#6f858c',8,78,87,78,95,82,8,82);fascia(5,83,95,'#d8d1b4');canopyPosts(8,87,88,15);
            // Sloped battered stone base is exaggerated as the signature coastal edge.
            P('#4d5f67',5,98,135,98,138,103,2,108);P('#a6aaa2',7,99,133,99,136,102,4,106);
            for(let x=7;x<134;x+=8)B('#777f80',x,102,3,1);break;
        }
        case 'windermere': { // Current modest local-stone shelter at the modern branch terminus.
            const slateStone='#92978a',hi='#bfc0aa',lo='#637368';
            wall(17,62,92,41,slateStone,hi,lo);texture(20,65,86,35,'#a7af9b','#747f71');
            pitched(12,40,101,23,'#4e626b');wall(25,70,35,33,slateStone,hi,lo);
            B(edge,31,76,23,26);B('#536a73',33,78,19,22);B('#91b1af',35,80,6,13);B('#c5d0c0',43,78,2,22);
            B(edge,62,73,36,19);B(glass,64,75,32,15);B('#b9cbc2',65,75,30,3);for(let x=72;x<95;x+=10)B(hi,x,74,1,17);
            P(edge,104,78,132,78,138,85,138,89,104,89);P('#839aa3',106,80,131,80,135,84,106,84);canopyPosts(103,89,34,13);B('#d5c8ae',110,95,20,2);
            B(edge,68,56,30,6);B('#d8e1cf',70,57,26,3);
            B('#514f4a',6,100,128,4);B('#d8caa9',7,100,126,1);break;
        }
        case 'waverley': { // Low glazed trainshed roofs between Edinburgh's city levels, with stone booking hall.
            const pale='#c6b28d',hi='#ead8b0',lo='#96886f';
            // Wide slate/iron roof valleys, pitched end-light gables, low silhouette.
            wall(7,66,126,37,pale,hi,lo);texture(10,70,119,30,'#d9c4a0','#ac987e',6);
            for(let x of [6,38,70,102]){
                P(edge,x,65,x+16,44,x+32,65);P('#71949c',x+3,64,x+16,47,x+29,64);P('#bdcfca',x+4,63,x+16,48,x+18,51,x+10,63);B('#344f61',x+15,49,2,16);B('#536e79',x+4,60,24,1);
                for(let xx=x+3;xx<x+30;xx+=6)B('#9bafa9',xx,64,1,4);
            }
            band(6,65,128,lo);for(let x of [12,26,40,56,74,90,104,118])arch(x,76,10,23,hi);
            wall(42,56,56,47,pale,hi,lo);band(42,60,56,hi);for(let x of [48,64,80])arch(x,68,13,32,hi);
            for(let x of [44,61,78,94])pilaster(x,64,38,4);clock(70,58,4);B('#6e7879',7,99,126,3);break;
        }
        case 'corrour': { // Estate-style 1894 waiting room and tall square Type 6b tower, rendered/striped brick.
            const pale='#ddc8a9',h='#f2e4c4',low='#a48673',red='#aa5e49';
            wall(11,63,78,40,pale,h,low);texture(13,66,73,35,'#e7d2b1','#c4b197',6);pitched(7,42,87,22,'#647681');
            for(let x of [17,76]){wall(x,35,8,25,pale,h,low);B(red,x-1,34,10,3);B('#653c37',x+1,30,2,5);B('#653c37',x+5,30,2,5);}
            for(let y of [65,90])B(red,13,y,74,2);
            arch(40,71,20,32,red);B('#596d5b',44,85,12,17);window(19,77,14,15,h);window(68,77,13,15,h);
            wall(88,60,16,43,pale,h,low);wall(100,31,28,72,pale,h,low);hip(95,13,38,19,'#61737e');band(98,33,32,red);
            for(let x=103;x<126;x+=7)window(x,39,6,20,h);B(edge,99,64,30,3);B(red,100,64,28,1);
            window(106,74,16,20,h);B(red,101,91,26,2);B(h,10,100,119,2);break;
        }
        case 'glenfinnan': { // 1901 Swiss-chalet waiting room and timber signal box, deep Scottish eaves.
            const wood='#a46e47',h='#d5a77b',low='#775544';
            wall(9,60,83,44,wood,h,low);
            for(let x=13;x<89;x+=5)B(low,x,63,1,38);
            pitched(3,35,94,27,'#415b67');P('#7e8d8a',9,61,50,39,89,61,84,61,50,45,15,61);
            for(let x of [17,36,69])window(x,72,13,24,'#e7d8b8');B(edge,51,69,16,34);B('#648171',53,71,12,31);B('#d4c5a5',55,73,8,12);
            P(edge,5,76,96,76,100,81,4,81);P('#647b80',8,77,93,77,96,80,7,80);fascia(4,80,96,'#ddd8c0');canopyPosts(5,85,94,18,'#d0c0a3');
            wall(101,39,28,65,'#88765a','#c6ac80','#635442');for(let y=42;y<102;y+=4)B('#6c5e4d',103,y,24,1);hip(95,19,40,20,'#4c6570');
            B(edge,101,45,28,25);for(let x=104;x<126;x+=7)window(x,47,6,20,'#e5d7b8');
            // Side access stair and rail to the signal cabin.
            P(edge,91,100,101,79,105,78,97,100);for(let y=81;y<99;y+=4){const x=101-Math.floor((y-81)/2);B(h,x-3,y,9,2);}B(edge,92,101,16,2);break;
        }
        case 'chicago': { // Canal Street headhouse: flat Beaux-Arts entablature, massive colonnade.
            wall(6,34,128,70,stone,stoneHi,stoneLo);wall(17,28,106,11,'#bfb49e','#eee1c4','#9d8b73');
            band(4,36,132,stoneHi);B(edge,14,43,112,11);B('#c0b59b',16,44,108,9);B(stoneHi,17,44,105,1);
            for(let x=15;x<126;x+=12){window(x+3,58,9,30,stoneLo);pilaster(x,53,43,5);}band(6,96,128);
            for(let x=47;x<94;x+=12)arch(x,78,10,23,stoneHi);B('#857b6b',12,100,116,2);B(stoneHi,8,102,124,2);break;
        }
        case 'denver': { // 1914 Beaux-Arts granite front; raised central parapet, tripartite arches.
            wall(6,60,128,44,'#c0aa8d','#ddceb5','#8c7c69');wall(36,38,68,66,'#c8b296','#e7d8bd','#9f8c75');
            P(edge,31,39,31,33,43,33,43,29,97,29,97,33,109,33,109,39);P(stoneHi,34,37,34,35,45,35,45,31,95,31,95,35,106,35,106,37);
            band(33,43,74,stone);band(6,59,30,stone);band(104,59,30,stone);clock(70,52,5);
            for(let x of [44,61,78])arch(x,60,15,31,stoneHi);for(let x of [12,25,109,121])arch(x,69,10,24,stoneHi);
            for(let x of [38,57,76,95])pilaster(x,58,42,4);B(edge,48,89,44,14);B(glassLo,50,91,40,11);for(let x=51;x<90;x+=10)B(stoneHi,x,90,1,12);break;
        }
        case 'seattle': { // Italianate campanile set beside a pressed red-brick, granite-trimmed station.
            wall(13,62,118,42,brick,brickHi,brickLo);wall(17,51,110,13,roof,'#6c7377','#2f4650');
            for(let x=22;x<127;x+=13){window(x,67,9,12);window(x,85,9,15);}band(13,81,118,stoneHi);
            wall(17,17,24,87,brick,brickHi,brickLo);pitched(14,4,30,15,'#52656b');B(edge,28,1,2,7);band(16,19,26,stoneHi);clock(29,31,7);band(16,44,26,stoneHi);
            for(let y of [50,65,80])window(24,y,10,11,stoneHi);B(stoneLo,14,94,117,8);B(stoneHi,14,94,117,2);arch(62,85,24,19,stoneHi);break;
        }
        case 'portland': { // Romanesque brick wings and pale square clock tower with red brick trim.
            wall(7,57,126,47,brick,brickHi,brickLo);pitched(4,38,69,21,'#4e5867');pitched(72,38,66,21,'#4e5867');
            for(let x of [12,27,42,90,105,120]){arch(x,64,10,16,stoneHi);arch(x,83,10,19,stoneHi);}band(7,80,126,stoneHi);
            wall(57,26,27,78,stone,stoneHi,stoneLo);pitched(53,5,35,23,'#53616a');B(edge,69,0,2,10);band(55,28,31,brickHi);clock(70,40,7);band(55,50,31,brickHi);arch(64,55,12,23,brickHi,true);arch(59,83,22,21,brickHi);break;
        }
    }
    stationFacadeCache.set(id,c);return c;
}
function stationSprite(stationId,fleetIndex=0){
    const facade=stationFacade(stationId);if(!facade)return station(fleetIndex);
    const key=stationId+':'+fleetIndex;if(stationBoardCache.has(key))return stationBoardCache.get(key);
    const c=make(70,68),g=ctx(c),[main,deep,light]=fleetColors[fleetIndex];g.imageSmoothingEnabled=false;
    g.drawImage(facade,0,7,70,56);
    // Same identifying flag palette and sign as the generic stations. Keep
    // it separate from the architectural silhouette (and above the platform).
    box(g,ink,65,1,2,23);box(g,ink,52,1,14,10);box(g,main,53,2,12,7);box(g,light,53,2,12,1);box(g,deep,53,8,12,1);
    box(g,ink,27,60,16,4);box(g,main,28,61,14,2);stationBoardCache.set(key,c);return c;
}
function drawStationPortrait(stationId){
    const facade=stationFacade(stationId);if(!facade)return null;
    if(stationPortraitCache.has(stationId))return stationPortraitCache.get(stationId);
    const c=make(220,138),g=ctx(c),kind=stationArchitecture[stationId];g.imageSmoothingEnabled=false;
    const B=(col,x,y,w,h)=>box(g,col,x,y,w,h),P=(col,...coords)=>poly(g,col,...coords);
    // These are region-inspired backdrops, not depictions of the station's
    // exact street or a claim that the distant landmarks can be seen from it.
    const scenes={
        centralna:['#83aabf','#b9d1cf','#dcd8bb','#a3acaa','#738990','#5f777d','city'],
        wschodnia:['#dfa98a','#e8c2a0','#f4e0b0','#9e9690','#867b86','#685c69','brick'],
        gdynia:['#6d9db3','#a9c8d0','#d3ded0','#a2b3a5','#6a99a2','#5e7882','coast'],
        leszno:['#94b6c8','#c4d6d4','#e7dfc8','#aeb0a6','#9aabb1','#6b808a','city'],
        'leszno-historic':['#d0b490','#e3c9a1','#f2ddb5','#b6a48b','#9c907a','#776d5f','old-town'],
        wolsztyn:['#9abccc','#c4d8cb','#e3dfbb','#a6b0a1','#7f9e87','#5a7d6a','river'],
        wroclaw:['#a8b8c2','#c9cebf','#e7d8b0','#aa9e8d','#978e85','#776d70','old-town'],
        zakopane:['#85b9cb','#b4d7d4','#dfede3','#a6b0a2','#78998e','#557968','tatras'],
        pancras:['#7e94a9','#b1b8c0','#e3c9ad','#9e8d86','#868291','#645867','brick'],
        glasgow:['#7c95ac','#abbcc6','#ced5ce','#939997','#77878a','#626b76','sandstone'],
        liverpool:['#dcaa84','#e8c6a5','#f3d9ae','#b5a28a','#958d88','#776d70','coast'],
        'st-erth':['#8fbcca','#bed4d0','#e3e1c4','#acb4a7','#71948d','#54776e','cornish'],
        cardiff:['#869faf','#c5c6bf','#e3d3b5','#acaaa1','#8c918f','#676c73','old-town'],
        pontypridd:['#7faaa8','#b2c9b8','#dcdcb5','#aeb29d','#78948a','#5d796c','valley'],
        york:['#aba4a5','#d0bfb1','#e9d8b2','#b3ac9b','#9c9886','#706d66','old-town'],
        scarborough:['#86abbc','#b9d1c9','#e9dfbc','#b5b4a6','#76939a','#5c7881','seaside'],
        sheffield:['#8e9da9','#bfc4bd','#dfd8c2','#ada7a0','#899395','#667177','brick'],
        norwich:['#d4b28e','#e6cead','#f1e0b9','#b1ae9b','#a69580','#776f65','old-town'],
        dawlish:['#89bed0','#bbdbcf','#f3e5ba','#b1b8aa','#b68e70','#698b87','devon-coast'],
        windermere:['#7fadb7','#c0d8c8','#e3e5bd','#a6b1a2','#77988a','#536f62','lakes'],
        waverley:['#8c99aa','#bfc2bd','#d9d3ba','#aeb0a5','#99988a','#6c7274','old-town'],
        corrour:['#7d9bac','#bbcec0','#dfdcba','#a2aa92','#8f9e88','#5c7669','moor'],
        glenfinnan:['#88aab7','#b8d0ca','#e0e0c3','#a3ac99','#839c90','#59796e','highland'],
        chicago:['#84aabf','#bdcfd5','#e2dece','#b8aca0','#899aa3','#677788','city'],
        denver:['#dca179','#f0c39b','#f4dfbc','#b8a594','#ac8c91','#876d7d','rockies'],
        seattle:['#7a92a8','#a7bec9','#d1d9d4','#9ea7a5','#819ca4','#5b7d88','sound'],
        portland:['#91b0a9','#c7d7bb','#eae5c5','#aeb3a4','#7d9a88','#5d8271','river']
    };
    const [sky,mid,horizon,ground,back,front,setting]=scenes[kind];
    B(sky,0,0,220,138);B(mid,0,22,220,116);B(horizon,0,49,220,89);
    function cloud(x,y,w){B(horizon,x,y,w,4);B(horizon,x+6,y-3,w-12,5);B(mid,x+3,y+4,w-6,1);}
    for(const [x,y,w] of (['rockies','brick','coast'].includes(setting)?[[8,21,29],[157,9,47],[184,30,31]]:[[4,10,40],[143,22,38],[185,9,27]]))cloud(x,y,w);
    if(['tatras','rockies','sound'].includes(setting)){
        const mountain=setting==='tatras';
        P(back,0,94,0,73,18,55,31,34,41,44,58,66,79,31,95,60,118,45,138,70,169,25,187,49,205,61,220,49,220,111,0,111);
        P('#dbe3da',18,55,31,34,41,44,47,56,39,50,31,54,27,45);
        P('#dbe3da',62,55,79,31,95,60,82,48,76,51,70,45);
        P('#e0e6dc',151,48,169,25,187,49,174,42,169,47,166,38);
        P(front,0,96,0,87,28,69,55,89,82,74,113,97,145,72,168,91,197,72,220,88,220,111,0,111);
        if(mountain){for(let x=3;x<220;x+=13){const h=10+x%11;P('#47685d',x-6,108,x,108-h,x+6,108);B('#866e59',x,106,2,5);}}
        else if(setting==='sound'){B('#6e98aa',0,92,220,17);B('#c3d8d1',0,96,220,1);}
        else B('#c5a58b',0,98,220,12);
    }else if(['moor','highland','lakes','valley','cornish','seaside','devon-coast'].includes(setting)){
        if(setting==='moor'||setting==='highland'||setting==='lakes'){
            P(back,0,107,0,76,17,62,45,52,64,72,85,43,103,62,133,53,164,29,191,51,220,72,220,111,0,111);
            P(front,0,111,0,90,24,74,52,95,70,88,103,71,140,96,168,77,199,89,220,78,220,111);
            if(setting==='lakes'||setting==='highland'){B('#9ab7b4',0,94,220,12);for(let x=4;x<220;x+=22)B('#c7d9c7',x,100,10,1);}
            if(setting==='highland'){for(let x of [7,20,191,208]){P('#315951',x-6,110,x,83+x%4,x+7,110);B('#69705b',x,106,2,5);}}
            if(setting==='moor')for(let x=2;x<220;x+=8){B('#8e8d63',x,102+x%4,3,2);B('#b8af79',x+2,106+x%3,3,1);}
        }else if(setting==='valley'){
            P(back,0,111,0,49,19,43,39,63,61,81,85,88,114,97,166,43,188,58,220,37,220,111);
            P(front,0,111,0,77,23,74,49,93,82,105,145,86,172,78,220,64,220,111);
            for(let x of [3,20,174,197]){B('#a39b85',x,89,19,22);P('#695e59',x-1,89,x+9,80,x+20,89);for(let xx=x+4;xx<x+17;xx+=9)B('#617c80',xx,94,4,6);}
        }else{
            P(back,0,111,0,68,26,58,51,75,79,67,113,78,166,55,192,50,220,66,220,111);
            if(setting==='devon-coast'){P('#b17b62',0,106,0,51,25,62,38,82,49,103,50,111);for(let y=65;y<105;y+=7)B('#d09b79',0,y,Math.min(38,y-51),2);}
            B('#779fa9',0,89,220,22);B('#c9ded1',0,94,220,2);for(let x=2;x<220;x+=19)B('#b1c9c5',x,102,8,1);
            if(setting==='cornish'||setting==='seaside'){for(let x of [6,24,180,201]){B('#d5c2aa',x,70+x%11,15,25);P('#68777d',x-1,70+x%11,x+7,62+x%11,x+16,70+x%11);B('#6d929a',x+4,78+x%11,4,6);}}
        }
    }else if(setting==='coast'||setting==='river'){
        P(back,0,93,0,71,26,63,51,79,77,66,111,87,151,66,189,49,220,66,220,111,0,111);
        B('#79a4ac',0,91,220,22);B('#bdd0c7',0,95,220,2);for(let x=0;x<220;x+=23)B('#a1bfc1',x,103,12,1);
        if(setting==='coast')for(const [x,y] of [[15,62],[191,48]]){B(front,x,y,3,41);B(front,x-5,y,28,2);P(front,x-1,y,x+12,y-13,x+16,y-13,x+7,y);B(front,x+21,y+2,1,18);B(front,x+20,y+19,3,2);B(front,x-4,y+41,13,3);}
        else{for(const [x,y,w] of [[5,65,21],[31,74,15],[177,58,23],[204,72,14]]){B(front,x,y,w,37);P(back,x-2,y,x+w/2,y-8,x+w+2,y);}}
    }else{
        function block(x,y,w,style){const h=111-y; B(back,x,y,w,h);B(front,x+w-5,y+3,5,h-3);B(mid,x+2,y+2,w-5,1);
            if(style==='roof')P(front,x-2,y,x+Math.floor(w/2),y-10,x+w+2,y);
            for(let yy=y+9;yy<104;yy+=9)for(let xx=x+4;xx<x+w-5;xx+=7){B(mid,xx,yy,3,4);B(front,xx+3,yy,1,4);}}
        const skyline=setting==='city'?(kind==='chicago'?[[1,28,17],[20,12,19],[41,45,16],[162,32,14],[178,16,19],[199,38,21]]:[[1,43,21],[25,24,16],[43,51,16],[162,46,19],[184,29,18],[204,62,15]]):setting==='old-town'?[[0,67,23],[25,51,17],[44,65,18],[158,58,20],[181,63,17],[201,51,19]]:[[0,55,23],[24,42,18],[44,64,16],[163,62,16],[180,48,20],[202,60,18]];
        skyline.forEach(([x,y,w])=>block(x,y,w,setting==='old-town'||setting==='brick'?'roof':setting));
        if(setting==='city'){ B(front,kind==='chicago'?28:32,kind==='chicago'?3:17,2,10); }
        if(setting==='sandstone'){B(front,22,34,3,10);B(front,186,39,3,10);}
    }
    // Light and shaded forecourt, paving in perspective. A low railing, lamps,
    // planters and a railway platform edge differentiate each environment.
    B(ground,0,105,220,33);P('#d7c6ae',0,138,32,112,188,112,220,138);P('#9c978e',0,111,32,111,0,138);P('#8c948d',188,111,220,111,220,138);
    for(let y=116;y<138;y+=5){B('#b0a58f',0,y,220,1);for(let x=(y%10?8:0);x<220;x+=17)B('#b0a58f',x,y+1,1,3);}
    // Near-ground building shadow; preserve the crisp architectural sprite.
    P('#928e85',35,110,183,110,201,119,51,119);g.drawImage(facade,33,1,154,123);
    function lamp(x,y){B('#4a565b',x,y,2,21);B('#47535b',x-3,y-2,8,2);B('#efdba5',x-3,y,4,3);B('#efdba5',x+2,y,3,3);B('#3d515a',x-1,y+20,4,2);}
    function planter(x,y,palette){const [shadow,leaf,light]=palette;B('#5b625e',x-5,y+10,15,3);B('#a6a296',x-5,y+7,15,4);B('#6c6259',x,y+1,2,8);B(shadow,x-5,y-8,12,15);B(leaf,x-6,y-5,14,9);B(light,x-3,y-7,7,5);B(shadow,x+4,y-2,4,7);}
    function bench(x,y){B('#69616a',x,y,15,2);B('#a78a6b',x,y-4,15,3);B('#c3a07e',x,y-4,15,1);B('#555962',x+2,y+2,2,5);B('#555962',x+11,y+2,2,5);}
    if(setting==='tatras'){planter(14,101,['#325a53','#558a6b','#79a57f']);planter(200,100,['#325a53','#558a6b','#79a57f']);bench(11,119);bench(190,119);}
    else if(setting==='coast'||setting==='river'||setting==='sound'){lamp(14,94);lamp(203,94);bench(7,119);B('#576d72',184,120,26,2);B('#869a99',186,117,23,2);}
    else if(setting==='old-town'||setting==='brick'){lamp(16,91);lamp(200,91);planter(12,111,['#49645a','#65816a','#829b6f']);planter(203,110,['#49645a','#65816a','#829b6f']);}
    else{lamp(11,93);lamp(208,93);bench(8,119);bench(195,119);}
    // Track motif in the picture's framing, not a fictional track in the forecourt.
    B('#4c5c61',0,133,220,5);for(let x=2;x<220;x+=8)B('#977d65',x,134,3,4);B('#c2b9a2',0,134,220,1);B('#a9b5b3',0,137,220,1);
    stationPortraitCache.set(stationId,c);return c;
}
