'use strict';
// Original 60 x 40 pixel portraits, facing right. Shapes are stylised, not scale drawings.
// Separate from art.js so collectible models never change track or train physics.
function collectionTrainSprite(modelId,wheels=0,id=0){
    const models=['pt47','ol49','ty2','sm42','su45','eu07','et22','eu160','dragon','ty51','et21','st44'];
    if(!models.includes(modelId))return null;
    const c=document.createElement('canvas');
    c.width=60;c.height=40;
    const g=c.getContext('2d');
    g.imageSmoothingEnabled=false;
    const ink='#201d30',steel='#849198',glass='#8ed2dd',white='#fff0bb';
    const B=(col,x,y,w=1,h=1)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
    // Draw with integer pixels only, including lines and circles.
    function L(col,x,y,X,Y){
        x=Math.round(x);y=Math.round(y);X=Math.round(X);Y=Math.round(Y);
        const dx=Math.abs(X-x),dy=-Math.abs(Y-y),sx=x<X?1:-1,sy=y<Y?1:-1;
        let err=dx+dy;
        for(;;){B(col,x,y);if(x===X&&y===Y)break;
            const e=2*err;if(e>=dy){err+=dy;x+=sx;}if(e<=dx){err+=dx;y+=sy;}
        }
    }
    function disk(col,x,y,r){
        for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++)
            if(u*u+v*v<=r*r+r/2)B(col,x+u,y+v);
    }
    function wheel(x,r,steam=false){
        const y=38-r,hub=steam?'#ba3d39':'#505962';
        disk(ink,x,y,r);disk(steel,x,y,r-1);disk(hub,x,y,Math.max(1,r-2));
        if(steam&&r>=4){
            for(let j=0;j<6;j++){
                const a=wheels+j*Math.PI/3;
                L('#ef7762',x,y,x+Math.cos(a)*(r-2),y+Math.sin(a)*(r-2));
            }
        }else L('#abb5b5',x,y,x+Math.cos(wheels)*(r-2),y+Math.sin(wheels)*(r-2));
        B(ink,x,y);B('#eacaa0',x,y-1);
    }
    function chassis(color='#a53536'){
        B(ink,0,26,59,5);B(color,2,27,55,2);B('#e07658',3,27,53,1);
        B(ink,0,28,2,2);B(ink,58,27,2,2);
    }
    function bogies(xs){
        for(const row of xs){
            B(ink,row[0]-5,28,row[row.length-1]-row[0]+11,5);
            B('#52535c',row[0]-3,29,row[row.length-1]-row[0]+7,2);
            for(const x of row){wheel(x,4);B('#7a7b80',x-1,31,3);}
        }
    }
    function window(x,y,w,h){
        B(ink,x,y,w,h);B(glass,x+1,y+1,w-2,h-2);
        B('#d4f4e9',x+1,y+1,w-2,1);B('#4d7f99',x+1,y+h-2,w-2);
    }
    function lamp(x,y){B(ink,x-1,y-1,4,4);B(white,x,y,2,2);}
    function grille(x,y,w,h){
        B(ink,x,y,w,h);B('#434751',x+1,y+1,w-2,h-2);
        for(let p=1;p<w-1;p+=2)B('#77817c',x+p,y+1,1,h-2);
    }
    function pantograph(x,reversed=false){
        const flip=n=>x+(reversed?-n:n);
        B(ink,x-5,8,11,2);B('#a64b37',x-3,7,7,1);
        L(ink,flip(-4),7,flip(3),4);L(ink,flip(3),4,flip(-1),2);
        L('#bb4c38',flip(-3),6,flip(2),4);B(steel,x-4,1,9,1);
        B(ink,x-5,0,11,1);
    }
    function plate(x,y){
        // Tiny fleet marker preserves route colours without repainting a historical livery.
        const colors=['#ef6a45','#66c8e8','#eacc52','#70d890','#ce91e5','#f49fc0'];
        const n=Math.abs(Number(id)||0)%colors.length;
        B(ink,x-1,y-1,6,4);B(colors[Math.floor(n)],x,y,4,2);B(white,x,y);
    }
    function steam(spec){
        const {cab,roof,boiler,top,stack,dome,drivers,r,pilot,tail,deflector}=spec;
        // Cab, curved roof, tender hint and coal.
        B(ink,1,19,cab+1,9);B('#39414b',2,20,cab,6);
        B('#666e6a',2,20,cab,1);B(ink,2,17,cab-3,3);
        for(let x=3;x<cab-1;x+=3)B('#545b61',x,18);
        B(ink,cab,roof+2,15,28-roof-2);
        B('#343d43',cab+1,roof+4,13,22-roof);B('#526065',cab+1,roof+4,1,21-roof);
        B(ink,cab-2,roof,18,3);B('#768079',cab,roof,14,1);
        window(cab+3,roof+4,8,8);
        B('#613438',cab+2,23,11,2);
        // Long boiler with distinct firebox, smoke box, bands and pipe.
        B(ink,boiler,top+2,53-boiler,25-top);
        B(ink,boiler+2,top,49-boiler,2);
        B('#303b41',boiler+1,top+2,49-boiler,24-top);
        B('#657270',boiler+3,top+2,46-boiler,2);
        B('#434f54',boiler+2,top+4,48-boiler,3);
        B('#22282f',boiler+1,22,50-boiler,3);
        for(const x of [boiler+3,dome+2,47]){
            B(ink,x,top+1,2,24-top);B('#7f8a82',x+1,top+2,1,3);
        }
        B(ink,dome-2,top-4,6,5);B('#5b6764',dome-1,top-3,4,3);
        B(ink,stack-2,top-8,6,9);B('#585f60',stack,top-7,2,6);
        B(ink,stack-3,top-9,8,2);B(steel,stack-2,top-9,6,1);
        B(ink,50,top+2,5,23-top);B('#43454b',51,top+3,2,21-top);
        if(deflector){B(ink,48,top+1,5,18-top);B('#51585e',49,top+2,3,16-top);}
        B('#a6a69a',boiler+3,21,24,1);B('#936b4c',boiler+3,22,24,1);
        chassis();B(ink,55,29,2,3);B(ink,56,31,2,2);B('#ba3d39',55,29);
        if(tail!==null)wheel(tail,3,true);wheel(pilot,3,true);
        for(const x of drivers)wheel(x,r,true);
        const y=38-r+Math.round(2*Math.sin(wheels)),dx=Math.round(2*Math.cos(wheels));
        B(ink,drivers[0]-1+dx,y-1,drivers[drivers.length-1]-drivers[0]+3,3);
        B('#cac9b6',drivers[0]+dx,y,drivers[drivers.length-1]-drivers[0]+1,1);
        lamp(54,22);plate(cab+4,24);
    }
    function hood(){
        // SM42: high single offset cab, short rear hood and long narrow engine hood.
        B(ink,2,17,12,10);B('#46663c',3,18,10,7);B('#8e9957',3,18,10,2);
        B(ink,12,6,18,22);B(ink,11,5,20,3);
        B('#42764a',13,8,16,19);B('#7ba15e',13,8,16,2);window(15,10,7,8);window(23,10,5,8);
        B('#d9b945',13,21,16,3);B('#886b30',13,24,16,2);
        B(ink,29,13,26,14);B('#638253',30,14,24,12);B('#8daa6b',30,14,24,2);
        grille(34,17,14,7);B(ink,48,11,3,3);B('#9ba395',49,11);
        B(ink,52,15,5,12);B('#bb9637',54,17,2,7);
        B('#d9b945',30,24,23,2);
        chassis('#89423b');bogies([[9,18],[42,51]]);
        lamp(55,23);plate(22,24);
    }
    function diesel(){
        // SU45: two angled cabs with a broad, straight passenger diesel hood.
        B(ink,6,7,48,21);B(ink,3,11,54,17);B(ink,1,17,58,10);
        B('#667c56',7,8,46,19);B('#7e9c72',7,8,45,2);
        B('#b8c5a0',4,13,52,9);B('#dfc36a',3,22,54,2);
        B('#375a43',3,24,54,2);
        window(5,12,8,9);window(47,12,9,9);
        B(ink,15,11,1,14);B(ink,45,11,1,14);
        grille(18,11,12,8);grille(32,11,11,8);
        B('#373b3a',23,6,14,2);B('#95998b',23,6,13,1);
        B('#754e32',10,24,5,2);B('#754e32',45,24,5,2);
        chassis('#963d3c');bogies([[7,14,21],[38,45,52]]);
        lamp(56,24);plate(27,22);
    }
    function electric(kind){
        const heavy=kind==='et22'||kind==='dragon',modern=kind==='eu160'||kind==='dragon';
        const dragon=kind==='dragon',base=modern?(dragon?'#306389':'#98a9af'):(heavy?'#356240':'#548052');
        const hi=modern?(dragon?'#5890ac':'#dce4e0'):(heavy?'#6e9665':'#84a66e');
        const low=modern?(dragon?'#16324f':'#324766'):(heavy?'#2b4535':'#2d4d36');
        const band=modern?(dragon?'#e4e6d9':'#285d93'):(heavy?'#b4b65b':'#d2ba54');
        // Twin cabs, separate end slopes and contrasting longitudinal stripe.
        B(ink,5,9,50,19);B(ink,3,11,54,17);B(ink,1,modern?18:15,58,13);
        B(base,6,10,48,16);B(hi,6,10,48,2);
        B(base,4,12,52,14);B(base,2,modern?19:16,56,10);
        B(low,2,24,56,3);B(band,3,21,54,3);
        if(modern){
            for(let i=0;i<5;i++){
                B(ink,3+i,15-i,7-i,1);B(ink,50+i,11+i,7-i,1);
            }
            window(5,15,6,6);window(49,15,7,6);
            B(low,10,13,3,8);B(low,46,13,3,8);
            B(dragon?'#f1e4ce':'#c72f42',3,25,9,2);
            B(dragon?'#f1e4ce':'#c72f42',48,25,9,2);
            if(dragon){
                grille(16,12,11,8);grille(32,12,12,8);
                B(hi,28,11,2,13);B(steel,13,8,35,1);
            }else{
                B('#dbe2dc',15,12,30,8);B('#bcc9c3',15,12,30,2);
                B('#778a97',31,13,1,7);B('#92a4b1',17,17,6,2);
                grille(35,12,8,5);B('#283d58',15,23,30,2);
            }
        }else{
            window(4,13,9,8);window(47,13,9,8);
            B(ink,14,12,1,14);B(ink,45,12,1,14);
            if(heavy){
                grille(16,12,27,9);B('#97a273',16,11,27,1);
            }else{
                window(18,12,6,6);window(27,12,6,6);window(36,12,6,6);
                B('#3c5143',18,19,24,1);
            }
        }
        B(ink,16,8,28,2);B(steel,19,8,22,1);
        pantograph(15);pantograph(45,true);
        chassis(modern?'#354051':'#9f3f39');
        bogies(heavy?[[7,14,21],[38,45,52]]:[[10,19],[41,50]]);
        lamp(55,24);plate(27,22);
    }
    function historicElectric(){
        // ET21: box-shaped end cabs, central ventilators and six powered axles.
        B(ink,4,8,52,20);B(ink,1,13,58,14);B('#415e43',5,9,50,17);
        B('#76966c',5,9,50,3);B('#547650',2,14,56,12);B('#c4b96c',2,22,56,3);
        window(5,13,9,7);window(46,13,9,7);B(ink,15,12,1,14);B(ink,44,12,1,14);
        for(const x of [18,25,32,39])grille(x,13,5,9);
        B(steel,20,7,20);pantograph(13);pantograph(47,true);
        chassis('#8b4935');bogies([[7,14,21],[38,45,52]]);lamp(55,23);plate(28,24);
    }
    function gagarin(){
        // M62 / ST44: double-ended rounded body, broad ventilation panels and low roof.
        B(ink,5,6,50,22);B(ink,2,10,56,18);B(ink,0,16,60,11);
        B('#4b684d',6,7,48,20);B('#688d62',3,11,54,15);
        B('#91a76a',2,17,56,3);B('#d6b958',2,22,56,2);B('#345542',2,24,56,3);
        B('#41484b',9,6,42,3);window(4,12,8,8);window(48,12,8,8);
        grille(16,10,10,10);grille(32,10,12,10);window(28,12,4,5);
        B(steel,19,5,14,1);B(ink,35,5,5,2);
        chassis('#7b4235');bogies([[7,14,21],[38,45,52]]);
        lamp(55,22);B(white,56,16,2,2);plate(28,24);
    }
    switch(modelId){
        case 'pt47':steam({cab:7,roof:3,boiler:20,top:10,stack:48,dome:33,drivers:[16,26,36,46],r:5,tail:6,pilot:55,deflector:true});break;
        case 'ol49':steam({cab:7,roof:5,boiler:21,top:11,stack:48,dome:34,drivers:[17,30,43],r:6,tail:5,pilot:55,deflector:false});break;
        case 'ty51':steam({cab:4,roof:3,boiler:17,top:8,stack:49,dome:29,drivers:[12,21,30,39,48],r:4,tail:null,pilot:57,deflector:false});B('#89969b',22,4,4,3);B(ink,25,5,3,3);break;
        case 'et21':historicElectric();break;
        case 'st44':gagarin();break;
        case 'ty2':steam({cab:5,roof:4,boiler:18,top:10,stack:49,dome:32,drivers:[13,22,31,40,49],r:4,tail:null,pilot:56,deflector:true});break;
        case 'sm42':hood();break;
        case 'su45':diesel();break;
        default:electric(modelId);
    }
    return c;
}
