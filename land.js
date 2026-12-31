'use strict';
const $=s=>document.querySelector(s), PI=Math.PI, sin=Math.sin, cos=Math.cos, round=Math.round, floor=Math.floor;
function make(w,h){
    const c=document.createElement('canvas');
    c.width=w;
    c.height=h;
    return c;
}
function ctx(c){
    let g=c.getContext('2d');
    g.imageSmoothingEnabled=false;
    return g;
}
function rng(s){
    return (n=1)=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296*n);
}
function box(g,c,x,y,w=1,h=1){
    g.fillStyle=c;
    g.fillRect(round(x),round(y),round(w),round(h));
}
function line(g,c,x,y,a,b,w=1){
    let length=Math.ceil(Math.max(Math.abs(x-a),Math.abs(y-b)))||1;
    for(let i=0;i<=length;i++)box(g,c,x+(a-x)*i/length,y+(b-y)*i/length,w,w);
}
function oval(g,c,x,y,w,h=w){
    h=round(h);
    for(let j=-h;j<=h;j++){
        let dx=round(w*Math.sqrt(1-j*j/(h+.35)**2));
        box(g,c,x-dx,y+j,dx*2+1);
    }
}
function poly(g,c,...p){
    let ys=p.filter((a,i)=>i%2);
    for(let y=Math.min(...ys);y<=Math.max(...ys);y++){
        const xs=[];
        for(let i=0;i<p.length;i+=2){
            const j=(i+2)%p.length;
            if((p[i+1]>y)!==(p[j+1]>y)){
                xs.push(round(p[i]+(y-p[i+1])*(p[j]-p[i])/(p[j+1]-p[i+1])));
            }
        }
        xs.sort((a,b)=>a-b);
        for(let i=0;i<xs.length;i+=2)box(g,c,xs[i],y,xs[i+1]-xs[i]+1);
    }
}
const forest=[
    ['#205652','#216652','#278358','#4ca756','#86c64e','#bad955'],
    ['#174653','#155d52','#1a775e','#279153','#4bb259','#91c951'],
    ['#194952','#1a6651','#268443','#58a93d','#95c943','#cfdf55'],
    ['#153c4f','#1a5155','#1e7157','#369451','#61b745','#a3cf50']
];
function bush(g,x,y,w,h,p,r){
    x=round(x);y=round(y);
    let list=[];
    for(let i=0;i<16;i++){
        const a=i/15*PI;
        list.push([x+cos(a)*(w*.73+r(w*.12)),y-sin(a)*(h*.6+r(h*.2)),w*(.18+r(.17)),h*(.2+r(.18))]);
    }
    oval(g,p[0],x,y,w,h*.65);
    for(let tone=0;tone<=2;tone++){
        for(const [a,b,u,v] of list)oval(g,p[tone],a-tone,b-tone*1.5,u+1-tone*.55,v+1-tone*.45);
    }
    for(let j=0;j<20;j++){
        let a=x+r(w*1.8)-w*.95,b=y-r(h*.85)*Math.sqrt(1-((x-a)/w)**2);
        let shade=Math.min(5,Math.max(1,floor(1.7+(y-b)/h*3+(x-a)/w*.92+r(1.3))));
        const size=round(1+r(w*.18));
        oval(g,p[shade-1],a,b,size+1,size*.7);
        oval(g,p[shade],a-1,b-1,size,size*.6);
        box(g,p[shade],a-2,b-2,size);
    }
}
function fir(g,x,y,h,p,r){
    x=round(x);y=round(y);h=round(h);
    const trunk=Math.max(1,round(h/13));
    box(g,p[0],x-trunk/2,y-h*.51,trunk,h*.51);
    if(h>19)box(g,'#784032',x-trunk/2+1,y-h*.32,Math.max(1,trunk-2),h*.32);
    for(let i=0;i<4;i++){
        let a=y-round(h*(.11+i*.19)),b=y-round(h*(.55+i*.15)),w=round(h*(.27-i*.042));
        for(let j=-w;j<=w;j++){
            let k=Math.abs(j)/w;
            let top=b+round(k*(a-b-1)+r(1.2));
            let bot=a+round(Math.cos(j*1.45)*1.12-k+r(1.8));
            box(g,p[0],x+j,top,1,bot-top+1);
            let d=j>0?1:2;
            if(bot-top>1)box(g,p[d],x+j,top,1,bot-top-1);
            if(bot-top>3) box(g,p[d+1],x+j,top,1,round((bot-top)*.65+r(2)-1));
            if(j<=0&&bot>top)box(g,p[4],x+j,top,1,Math.min(bot-top,1+r(2)));
        }
        box(g,p[4],x,b-1,1,2);
    }
}
function rock(g,x,y,w,h){
    const a=round(w*.6);
    oval(g,'#34414a',x,y,w,h);
    oval(g,'#646674',x,y-1,w-1,h-1);
    poly(g,'#94949a',x-w+2,y-2,x-a,y-h+1,x+1,y-h+1,x+2,y-1,x-2,y+2,x-a,y+1);
    box(g,'#d7cdb5',x-a+1,y-h+1,a+1,2);
    box(g,'#b3b0a7',x-w+2,y-2,2);
    box(g,'#46485a',x+a-1,y,2,2);
}
function flower(g,x,y,c){
    box(g,'#39732c',x,y,1,4);
    box(g,'#49943b',x+1,y+1,2);
    box(g,c,x-1,y,3);
    box(g,c,x,y-1,1,3);
    box(g,'#ffb438',x,y);
}
function urbanLandscape(g,w,height,theme){
    const r=rng(theme==='city'?901:230);
    const sky=g.createLinearGradient(0,0,0,height);
    (theme==='city'?['#4074a6','#f3be91','#536b7d']:['#287fb0','#b6dddc','#164f70']).forEach((v,i)=>sky.addColorStop(i*.5,v));
    box(g,sky,0,0,w,height);
    oval(g,'#fce5a4',w*.75,58,25);
    for(let i=0;i<9;i++){
        const x=r(w),y=20+r(45);
        box(g,'#e5e9d8',x,y,18+r(18),3);box(g,'#e5e9d8',x+7,y-4,17,5);
    }
    const harbor=theme==='port';
    for(let layer=0;layer<2;layer++){
        for(let x=-15;x<w+10;){
            const width=15+r(24),bottom=180+layer*20,tall=35+r(68),y=bottom-tall;
            box(g,layer?'#405978':'#8192a3',x,y,width,bottom-y);
            box(g,layer?'#637d8d':'#a2b3bb',x+2,y+3,width-4,bottom-y-4);
            for(let a=x+5;a<x+width-4;a+=7)for(let b=y+7;b<bottom-5;b+=9)
                if(r(1)>.38)box(g,layer?'#eec78f':'#cad4cf',a,b,3,4);
            x+=width+1+r(6);
        }
    }
    box(g,harbor?'#285b77':'#5e7581',0,200,w,height-200);
    if(harbor){
        for(let i=0;i<height*2;i++)box(g,i%2?'#3a7d91':'#6aa6a9',r(w),205+r(height-205),6+r(18),1);
        for(let x=-4;x<w+35;x+=68){
            const y=278+r(26);
            box(g,'#43535c',x,y,60,8);box(g,'#e0b280',x,y-2,60,3);
            box(g,'#344e5c',x+9,y-56,5,56);
            box(g,'#e1a34b',x+10,y-57,3,53);box(g,'#e1a34b',x+10,y-57,40,4);
            box(g,'#45545a',x+42,y-52,2,31);box(g,'#f4cb69',x+39,y-21,8,4);
            for(let i=0;i<3;i++){box(g,'#a0644d',x+14+i*10,y-10,9,8);box(g,'#efc581',x+14+i*10,y-10,9,1)}
        }
        box(g,'#53636b',0,350,w,50);box(g,'#d5a77d',0,350,w,6);
    }else{
        for(let x=0;x<w;x+=48)box(g,'#849b96',x,202,45,17);
        box(g,'#394e62',0,244,w,40);
        for(let x=0;x<w;x+=35)box(g,'#e3ce9f',x,263,18,3);
        box(g,'#b3b0a1',0,282,w,18);box(g,'#6e8b81',0,300,w,100);
        for(let x=-3;x<w+8;x+=25+r(12)){
            const y=336+r(35);
            box(g,'#6d665c',x+8,y-11,4,15);oval(g,'#416c66',x+9,y-19,12,15);
            oval(g,'#698e71',x+5,y-23,9,12);
            box(g,'#536572',x+2,y+12,17,5);
        }
    }
}
function landscape(){
    const c=$('#world'),height=400,width=Math.max(150,round(innerWidth/innerHeight*height));
    c.width=width;c.height=height;
    const g=ctx(c),w=width,r=rng(307);
    const theme=document.body.dataset.theme;
    if(theme==='city'||theme==='port'||theme==='industry'){urbanLandscape(g,w,height,theme==='industry'?'city':theme);return}
    if(theme==='coast'){coastLandscape(g,w,height);return}
    if(['lake','forest','fields','hills'].includes(theme)){regionalLandscape(g,w,height,theme);return}
    function gradient(y,end,colors){
        let gr=g.createLinearGradient(0,y,0,end);
        colors.forEach((v,i)=>gr.addColorStop(i/(colors.length-1),v));
        box(g,gr,0,y,w,end-y);
    }
    gradient(0,164,['#49a5e5','#80d7fb','#bceef5','#ffedb5']);
    function cloud(x,y,u){
        let chunks=[];
        for(let i=0;i<18;i++){
            let f=i/17;
            const size=u*(.03+.16*sin(f*PI)*(.4+r(.65)));
            chunks.push([x+u*(f-.5),y-size*.67,size*1.5,size]);
        }
        for(const [i,t] of ['#addef2','#e1f6fa','#fffbe1'].entries()){
            chunks.forEach(([a,b,s,v])=>oval(g,t,a-i*1.6,b-i*3.1,s*(1-i*.04),v*(1-i*.08)));
            box(g,t,x-u*.46,y-i*3-4,u*.92,4);
        }
        box(g,'#fffce6',x-u*.61,y-5,u*.39,2);
        box(g,'#dbf6ff',x-u*.3,y+4,u*.83,2);
    }
    for(let i=0;i<w/75;i++){
        cloud(i*94+r(40),90+r(18),82+r(48));
        box(g,'#d5f5ff',i*89,35+r(42),18+r(26),1);
    }
    cloud(w*.107,54,111);cloud(w*.83,44,74);cloud(w*.99,69,117);
    for(let i=0;i<11;i++)box(g,'#e1f8fb',r(w),10+r(62),8+r(27),1);
    function mountain(x,y,scale,p,snow){
        let l=round(91*scale),low=y+round(108*scale);
        let profile=t=>Math.abs(t)*.87+sin(t*.19)*4+sin(t*.073)*4+sin(t*.49)*1.3;
        let edge=0;
        for(let j=-l;j<=l;j++){
            let q=j/scale,a=x+j,t=round(y+scale*profile(q)+r(2)),k=round(3*sin(q*.4)+4*sin(q*.73));
            box(g,p[0],a,t,1,low-t);
            let v=round(t+scale*(11+sin(q*.32)*7)+r(3));
            if(q<0)box(g,p[1],a,t,1,v-t+8);
            else box(g,p[2],a,t,1,v-t+5);
            if(snow&&Math.abs(q)<30+k){
                let n=round(scale*(2+(30-Math.abs(q))*.32+k*.55+r(4)));
                if(n>0)box(g,q<-1?'#fffbe8':'#c3edf7',a,t,1,n);
            }
            if(q<0&&q>-70&&q%12<-8)box(g,p[2],a,v+11,1,r(12)+4);
            edge=t;
        }
        for(let i=0;i<25;i++){
            let j=r(l*1.36)-l*.68;
            let t=round(y+scale*(9+profile(j/scale)));
            const len=round((11+r(28))*scale);
            let xx=x+j;
            poly(g,j<0?p[1]:p[2],xx,t,xx+len*(j<0?-1:.65),t+len,xx+len*(j<0?-.75:.43),t+len*.8);
        }
    }
    for(let i=-1;i<w/90+1;i++)mountain(i*90+r(20),74+r(19),1,['#79b9db','#acdbef','#66aad2'],true);
    mountain(w*.145,63,1.3,['#589aca','#89c7e4','#4c8dbb'],true);
    mountain(w*.85,68,1.18,['#589aca','#89c7e4','#4c8dbb'],true);
    function hill(base,amp,color,s,trees){
        for(let x=0;x<w;x++){
            const t=round(base+sin(x*.029+s)*amp+sin(x*.057+s*8)*amp*.45+sin(x*.011)*8);
            box(g,color,x,t,1,205-t);
            if(trees&&r(1)<.26){
                let h=round(2+r(trees));
                poly(g,color,x-h*.3,t+4,x,t-h,x+h*.3,t+4);
            }
        }
    }
    hill(131,12,'#4487aa',8,7);
    hill(151,21,'#2c7d8b',1,10);
    hill(165,13,'#286d70',5,9);
    gradient(185,400,['#7db854','#b6d95b','#93c641','#72ad3e']);
    for(let n=0;n<3;n++)for(let x=-15;x<w+30;x+=4+r(10)){
        let y=round(165+n*23+sin(x*.035+n)*9+r(12));
        if(n===0||r(1)<.58)fir(g,x,y,23+r(37),forest[n===0?1:floor(r(3))],r);
        if(n!==0)bush(g,x,y,9+r(11),7+r(11),forest[floor(r(3))],r);
    }
    for(let i=0;i<w*2;i++){
        const x=r(w),y=220+r(180);
        oval(g,['#acce4c','#aad451','#80bb45','#97c749','#b9d754'][floor(r(5))],x,y,2+r(17),r(4));
    }
    for(let i=0;i<w*5;i++){
        let x=r(w),y=r(173)+227;
        box(g,r(1)<.5?'#71ad3d':'#d0e759',x,y,2+r(3));
        if(r(1)<.48){
            line(g,'#70a93b',x,y,x-1,y-2);
            box(g,'#599d3c',x+1,y-1,1,2);
        }
    }
    for(let i=0;i<w*.3;i++){
        let x=r(w),y=234+r(165);
        flower(g,x,y,['#f6fff1','#fff355','#fc7a3a','#fff8d7'][floor(r(4))]);
    }
    // A stream curves past the foot of the embankment.
    for(let y=206;y<400;y++){
        let t=(y-203)/195,a=round(w*.9+sin(t*9+.5)*w*.05+sin(t*21)*w*.026),v=round((.023+t*.05)*w);
        let l=a-v,b=a+v;
        box(g,'#63a836',l-5,y,v*2+10);
        box(g,'#b5d04e',l-3,y,v*2+6);
        box(g,'#f2cd72',l-1,y,v*2+2);
        box(g,'#9b683c',l,y,v*2);
        box(g,'#2287aa',l+3,y,v*2-6);
        box(g,'#36bdd8',l+6,y,v*2-12);
        box(g,'#60dadd',l+5,y,2);
        if(r(1)<.45)box(g,'#9ceee9',l+5+r(v*1.4),y,3+r(v*.37));
        if(r(1)<.16)box(g,'#fffad7',l+3+r(v*1.4),y,2+r(5));
    }
    function fence(x,y,n){
        for(let j=0;j<n-1;j++){
            for(let k=0;k<2;k++){
                const v=y+round(j*3)+k*5;
                line(g,'#643c32',x+j*19,v,x+j*19+19,v+3,4);
                line(g,'#bf7944',x+j*19,v,x+j*19+19,v+3,3);
                line(g,'#ffce77',x+j*19,v,x+j*19+19,v+3,1);
            }
        }
        for(let j=0;j<n;j++){
            let a=x+j*19,b=y+j*3-4;
            oval(g,'#64933c',a+4,b+15,7,2);
            box(g,'#593637',a,b,6,16);box(g,'#ba6e40',a+1,b+1,3,14);
            box(g,'#f7b562',a+1,b+1,1,12);box(g,'#ffdc84',a,b,5,2);
        }
    }
    fence(-6,282,Math.max(3,round(w*.22/19)));
    for(let x=-6;x<w+30;x+=12+r(11)){
        let y=round(406-29*Math.pow(Math.abs(x/w-.5)*2,4)+sin(x*.06)*5+r(13));
        if(x<w*.16||x>w*.967){
            if(r(1)<.68)fir(g,x,y-8,43+r(60),forest[3],r);
            else rock(g,round(x),y-13,13,9);
        }
        bush(g,x,y-6,17+r(14),12+r(11),forest[floor(r(3))],r);
        bush(g,x,y+12,17+r(19),10+r(15),forest[3],r);
        if(x<w*.28||x>w*.74)for(let k=0;k<4;k++)flower(g,x+r(14),y-r(10)-12,k%2?'#ff8b38':'#fff177');
    }
    for(let side of [0,1]){
        for(let i=0;i<4;i++)fir(g,side*w+(side?-1:1)*(r(w*.08)),250+r(23),62+r(62),forest[3],r);
        for(let i=0;i<6;i++)bush(g,side*w+(side?-1:1)*r(w*.065),268+r(10),18,13,forest[2],r);
    }
    for(let [x,y] of [[.217,47],[.24,41],[.26,52],[.75,61],[.78,54]]){
        let a=round(x*w);
        line(g,'#2c658a',a-4,y-2,a,y);
        line(g,'#2c658a',a,y,a+4,y-2);
        box(g,'#2c658a',a,y,2,2);
    }
}

function regionalLandscape(g,w,h,theme){
    const r=rng({lake:491,forest:127,fields:374,hills:847}[theme]);
    const sky=g.createLinearGradient(0,0,0,195);
    sky.addColorStop(0,'#4596d1');sky.addColorStop(1,'#e5e9be');
    box(g,sky,0,0,w,h);oval(g,'#fff2b3',w*.76,52,21);
    for(let i=0;i<7;i++){const x=r(w),y=20+r(45);box(g,'#f4f4dc',x,y,21+r(25),3);box(g,'#e2ecdf',x+5,y-4,17,4);}
    for(let x=-20;x<w+20;x+=26){
        const y=theme==='hills'?115+r(42):155+r(19);
        oval(g,theme==='hills'?'#76996c':'#719a81',x,y+31,42,37);
    }
    box(g,theme==='lake'?'#43889d':theme==='fields'?'#b8aa57':'#63844c',0,198,w,h-198);
    if(theme==='lake'){
        for(let i=0;i<180;i++)box(g,i%2?'#8fbeca':'#38778c',r(w),202+r(110),4+r(19),1);
        for(let x=-8;x<w+16;x+=36){const y=338+r(12);oval(g,'#6b965e',x,y,28,21);for(let n=0;n<6;n++)box(g,'#747f40',x+r(15),y-23-r(10),1,10+r(8));}
    }else if(theme==='fields'){
        for(let y=216;y<h;y+=14){box(g,'#928446',0,y,w,2);box(g,'#dfc86d',0,y+3,w,2);}
        for(let x=14;x<w;x+=69){box(g,'#6b4d43',x,190,20,20);poly(g,'#855649',x-3,190,x+10,178,x+23,190);box(g,'#e7d49e',x+5,195,5,6);}
    }else{
        const count=theme==='forest'?35:10;
        for(let i=0;i<count;i++){
            const x=r(w),y=208+r(180),size=10+r(13);box(g,'#59493b',x-1,y-size,3,size);
            poly(g,'#2c694c',x-size,y-4,x,y-2*size,x+size,y-4);
            poly(g,'#4b8254',x-size*.8,y-size,x,y-2.4*size,x+size*.8,y-size);
        }
        if(theme==='hills'){for(let i=0;i<130;i++)box(g,i%2?'#b7b76b':'#89a873',r(w),210+r(180),1+r(3),1);}
    }
}

// Cornwall and the English Riviera have rocky, tidal coast rather than a
// generic industrial port. Render this landscape offline using native art.
function coastLandscape(g,w,h){
    const r=rng(981),sky=g.createLinearGradient(0,0,0,h*.5);
    sky.addColorStop(0,'#367aa5');sky.addColorStop(.7,'#aad4dd');sky.addColorStop(1,'#eed5a6');
    box(g,sky,0,0,w,h);oval(g,'#ffe9b0',w*.74,49,21);
    for(let i=0;i<8;i++){const x=r(w),y=20+r(40);box(g,'#d7e8e1',x,y,20+r(19),3);box(g,'#e8eddd',x+5,y-3,14,4)}
    box(g,'#3b8399',0,176,w,h-176);
    for(let i=0;i<260;i++)box(g,i%3?'#529cac':'#a2d8d1',r(w),180+r(h-180),3+r(17),1);
    for(let x=-15;x<w*.49;x+=16){const y=152+r(18);oval(g,'#778b70',x,y,24,17);box(g,'#9b795e',x-11,y+10,25,40);for(let z=0;z<4;z++)box(g,'#b89b74',x-10+r(16),y+15+r(27),3,9)}
    poly(g,'#657c59',0,208,w*.32,222,w*.49,275,w*.37,321,0,365);
    poly(g,'#bd9869',0,259,w*.26,250,w*.38,289,w*.23,338,0,353);
    for(let k=0;k<65;k++){const x=r(w*.32),y=244+r(96);box(g,k%2?'#867750':'#d6bc8b',x,y,4+r(6),2)}
    for(let j=0;j<4;j++){const x=w*.55+r(w*.38),y=250+r(70);poly(g,'#ecd4a0',x-10,y,x+12,y,x+5,y+5,x-8,y+5);box(g,'#715744',x,y-24,1,25);poly(g,'#fff2d6',x+1,y-22,x+1,y-2,x+10,y-2)}
}
