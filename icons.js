'use strict';
function icon(c,name=c.dataset.icon){
    c.width=c.height=22;
    const g=ctx(c);
    function B(col,...p){box(g,col,...p)}
    function L(col,...p){line(g,col,...p)}
    const white='#fff6d8',shadow='#90a3b8',orange='#ef811e',sky='#66d3f0';
    function paint(shapes){
        const map={'#':ink,'o':orange,'w':white,'s':shadow,'y':yellow,'c':sky,'b':'#3082cd'};
        let x=floor((22-shapes[0].length)/2),y=floor((22-shapes.length)/2);
        shapes.forEach((s,j)=>[...s].forEach((a,i)=>{if(map[a])B(map[a],x+i,y+j)}));
    }
    if(name==='restart'||name==='turn'){
        const col=name==='restart'?white:sky;
        for(let i=0;i<2;i++){
            const size=i?3:5;
            for(let a=-2.43;a<2.64;a+=.04)B(i?col:ink,11+cos(a)*7-size/2,11+sin(a)*7-size/2,size,size);
        }
        poly(g,ink,1,1,10,10,1,10);
        poly(g,col,2,3,8,9,2,9);
    }else if(name==='clock'){
        oval(g,ink,11,11,10);
        oval(g,'#d37629',11,11,9);
        oval(g,yellow,11,10,8);
        oval(g,ink,11,11,7);
        oval(g,white,11,11,6);
        B(ink,10,6,2,6);B(ink,11,10,5,2);
    }else if(name==='flag'){
        B(ink,3,1,4,20);B(shadow,4,2,2,18);
        B(white,4,2,1,17);
        B(ink,1,19,10,3);B(shadow,2,20,8,1);
        for(let j=0;j<14;j++){
            let y=round(3-sin(j*.48)*1.3);
            B(ink,j+6,y-1,1,12);
            if(j<13){B(j<6?yellow:orange,j+6,y,1,9);B('#fff182',j+6,y,1,2)}
        }
        B(ink,3,1,4,4);B(yellow,4,2,2,2);
    }else if(name==='bulb'){
        B(ink,7,12,8,8);B(ink,9,19,4,2);B(shadow,8,16,6,3);B(white,8,16,6);
        oval(g,ink,11,8,8);oval(g,orange,11,8,6);
        oval(g,'#ffde36',10,7,5);B(white,7,5,2,4);B(white,9,4,3);
        B(yellow,9,12,4,3);B(orange,10,9,2,6);B(orange,8,8,2,2);B(orange,12,8,2,2);
    }else if(name==='sound'||name==='mute'){
        for(let j=0;j<2;j++){
            const t=j?white:ink;
            B(t,1+j,7+j,8,9-j*2);
            poly(g,t,3+j*2,8,11-j,1+j*2,11-j,21-j*2,3+j*2,15);
        }
        if(name==='sound'){
            for(let k=0;k<2;k++)for(let a=-1;a<=1;a+=.09)B(white,10+cos(a)*(5+k*4),10+sin(a)*(5+k*4),2,2);
        }else{L(white,13,8,19,14,2);L(white,19,8,13,14,2)}
    }else if(name==='help'){
        paint(['..########..','.##wwwwww##.','##wwwwwwww##','#www####www#','#www#..#www#','#####..#www#','.....##www##','....##www##.','...##www##..','...#www##...','...#www#....','...#####....','............','...#####....','...#www#....','...#www#....','...#####....']);
    }else if(name==='expand'||name==='shrink'){
        for(let a of [-1,1])for(let b of [-1,1]){
            const p=name==='expand'?8:4,q=name==='expand'?0:4;
            B(white,10+a*p,10+b*6,3,7);
            B(white,10+a*6,10+b*p,7,3);
        }
    }else if(name==='zoom'||name==='unzoom'){
        L(ink,12,12,17,17,5);
        L(white,13,13,18,18,3);
        oval(g,ink,9,9,9);
        oval(g,white,9,9,8);
        oval(g,'#354362',9,9,6);
        B(white,5,8,9,2);
        if(name==='zoom')B(white,8,5,2,9);
    }else if(name==='close'){
        L(white,4,4,15,15,3);L(white,15,4,4,15,3);
    }else if(name==='play'){
        poly(g,ink,4,2,7,2,19,10,19,12,7,20,4,20);
    }else if(name==='pause'){
        B(ink,4,3,5,16);B(ink,13,3,5,16);
    }else if(name==='hand'){
        paint(['....####........','...#wwws#.......','...#wwws#.......','...#wwws#.......','...#wwws#.......','...#wwws###.....','...#wwws#ww###..','...#wwws#ww#ww#.','...#wwwwwwwwww##','.###wwwwwwwwwws#','#www#wwwwwwwwws#','#wwwwwwwwwwwwws#','.#wwwwwwwwwwwws#','..#wwwwwwwwwwss#','...#wwwwwwwwws#.','....#wwwwwwwss#.','....#sssssssss#.','....##########..']);
    }else if(name==='lock'){
        oval(g,shadow,11,9,7);oval(g,'#424f6d',11,9,4);
        B(shadow,3,9,17,12);B(ink,10,13,3,5);
    }else if(name==='star'){
        paint(['........##........','.......#wy#.......','.......#wy#.......','......#wwyy#......','......#wyyy#......','.#####wwyyy#####.','.#wwwwyyyyyyyyyo#.','..#wyyyyyyyyyyo#..','...#yyyyyyyyyo#...','....#yyyyyyyo#....','....#yyyyyyyo#....','....#yyyyyyyo#....','...#yyyyyyyyyo#...','...#yyyyooyyyo#...','...#yyo####oyo#...','...#o##....##o#...','...##........##...']);
    }
}
function drawIcons(){
    document.querySelectorAll('canvas[data-icon]').forEach(c=>icon(c));
    lettering($('#logo'),tr('ZWROTNICA'),cream,true);
    lettering($('#total'),'/20','#a6b8d2');
}
