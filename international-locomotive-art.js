'use strict';
// Original stylised rail portraits for the UK and USA galleries. All engines face right.
// Integer drawing preserves the pixel grid; visual model choice never affects gameplay.
function internationalTrainSprite(modelId,wheels=0,id=0){
    const ids=['gb-scotsman','gb-mallard','gb-coronation','gb-9f','gb-class37','gb-class43','gb-class66','gb-class88',
        'us-jupiter','us-bigboy','us-gg1','us-gs4','us-f7','us-sd40','us-es44','us-charger','gb-8f','gb-class92','gb-class99','gb-castle','gb-terrier','gb-class08','gb-class91','us-up428','us-it1565','us-et44'];
    if(!ids.includes(modelId))return null;
    const c=document.createElement('canvas');c.width=60;c.height=40;
    const g=c.getContext('2d');g.imageSmoothingEnabled=false;
    const ink='#201d30',metal='#8b999d',cream='#fff0bb';
    function B(col,x,y,w=1,h=1){g.fillStyle=col;g.fillRect(x,y,w,h)}
    function line(col,x,y,X,Y){
        x=Math.round(x);y=Math.round(y);X=Math.round(X);Y=Math.round(Y);
        const dx=Math.abs(X-x),dy=-Math.abs(Y-y),sx=x<X?1:-1,sy=y<Y?1:-1;
        let err=dx+dy;
        for(;;){B(col,x,y);if(x===X&&y===Y)break;
            const e=err*2;if(e>=dy){err+=dy;x+=sx;}if(e<=dx){err+=dx;y+=sy;}
        }
    }
    function disk(col,x,y,r){
        for(let v=-r;v<=r;v++)for(let u=-r;u<=r;u++)
            if(u*u+v*v<=r*r+r/2)B(col,x+u,y+v);
    }
    function wheel(x,r,hub='#515966',steam=false){
        const y=38-r;disk(ink,x,y,r);disk(metal,x,y,r-1);disk(hub,x,y,Math.max(1,r-2));
        if(steam&&r>=4){
            for(let j=0;j<6;j++){
                const a=wheels+j*Math.PI/3;
                line('#c5a39a',x,y,x+Math.cos(a)*(r-2),y+Math.sin(a)*(r-2));
            }
        }else line('#b8c5c6',x,y,x+Math.cos(wheels)*(r-2),y+Math.sin(wheels)*(r-2));
        B(ink,x,y);B(cream,x,y-1);
    }
    function rods(xs,r,col='#cdc7b4'){
        const dx=Math.round(2*Math.cos(wheels)),dy=Math.round(2*Math.sin(wheels)),y=38-r+dy;
        B(ink,xs[0]+dx,y-1,xs[xs.length-1]-xs[0]+1,3);
        B(col,xs[0]+dx,y,xs[xs.length-1]-xs[0]+1);
    }
    function bogies(axles){
        for(const row of axles){
            B(ink,row[0]-4,28,row[row.length-1]-row[0]+9,5);
            B('#52535c',row[0]-3,29,row[row.length-1]-row[0]+7,2);
            for(const x of row)wheel(x,4);
        }
    }
    function frame(col='#565157'){
        B(ink,0,26,60,5);B(col,2,27,56,2);B('#96958f',3,27,54);B(ink,0,28,2,2);
    }
    function window(x,y,w,h){
        B(ink,x,y,w,h);B('#87c5d3',x+1,y+1,w-2,h-2);
        B('#d4ece6',x+1,y+1,w-2);B('#497592',x+1,y+h-2,w-2);
    }
    function grille(x,y,w,h,horizontal=false){
        B(ink,x,y,w,h);B('#424955',x+1,y+1,w-2,h-2);
        if(horizontal){for(let n=1;n<h-1;n+=2)B('#849097',x+1,y+n,w-2);}
        else{for(let n=1;n<w-1;n+=2)B('#849097',x+n,y+1,1,h-2);}
    }
    function marker(x,y){
        const cols=['#ef6a45','#66c8e8','#eacc52','#70d890','#ce91e5','#f49fc0'];
        const n=Math.floor(Math.abs(Number(id)||0))%cols.length;
        B(ink,x-1,y-1,5,4);B(cols[n],x,y,3,2);B(cream,x,y);
    }
    function light(x,y){
        B(ink,x-1,y-1,4,4);B(cream,x,y,2,2);
    }
    function pan(x,rev=false){
        const f=n=>x+(rev?-n:n);
        B(ink,x-5,8,11,2);B('#92503f',x-3,7,7);
        line(ink,f(-4),7,f(3),4);line(ink,f(3),4,f(-1),2);
        line('#bb4c38',f(-3),6,f(2),4);B(metal,x-4,1,9);B(ink,x-5,0,11);
    }
    function steamCab(cab,y,col,hi){
        B(ink,cab,y+2,15,28-y-2);B(col,cab+1,y+4,13,22-y);
        B(hi,cab+1,y+4,1,21-y);B(ink,cab-2,y,18,3);B(hi,cab,y,14);
        window(cab+3,y+4,8,8);
        B(ink,1,18,cab,10);B(col,2,20,cab-2,6);B(hi,2,20,cab-2);
        B(ink,2,17,cab-3,3);B('#515058',3,18,cab-4);
    }
    function steamBoiler(x,y,body,hi,stack,dome){
        B(ink,x,y+2,54-x,26-y);B(ink,x+2,y,50-x,2);
        B(body,x+1,y+2,51-x,23-y);B(hi,x+3,y+2,47-x,2);
        B('#343a40',x+1,22,51-x,3);
        for(const n of [x+3,dome+2,47]){B(ink,n,y+1,2,24-y);B(hi,n+1,y+2,1,4);}
        B(ink,dome-2,y-4,6,5);B(hi,dome-1,y-3,4,3);
        B(ink,stack-2,y-7,6,8);B('#64666a',stack,y-6,2,5);
        B(ink,stack-3,y-8,8,2);B(metal,stack-2,y-8,6);
        B(ink,51,y+2,5,23-y);B('#51545a',52,y+3,2,21-y);
        B('#b6a488',x+2,21,49-x);
    }
    function classicSteam(kind){
        const sc=kind==='gb-scotsman',col=sc?'#40734b':'#343b42',hi=sc?'#88a46d':'#788082';
        steamCab(7,4,col,hi);steamBoiler(21,10,col,hi,49,32);
        if(sc){B('#deb965',8,23,12);B('#deb965',24,15,22);}
        else{B(ink,48,8,5,10);B('#656d70',49,9,3,7);}
        frame(sc?'#783f36':'#762f30');
        if(sc){wheel(6,3);wheel(54,3);wheel(56,2);const xs=[17,30,43];for(const x of xs)wheel(x,6,'#a54039',true);rods(xs,6);}
        else{wheel(57,2);const xs=[12,21,30,39,48];for(const x of xs)wheel(x,4,'#653b3d',true);rods(xs,4);}
        marker(11,24);light(55,23);
    }
    function streamlined(kind){
        const mallard=kind==='gb-mallard',gs=kind==='us-gs4';
        const col=mallard?'#286899':gs?'#d67936':'#90374a';
        const hi=mallard?'#73b3d1':gs?'#efaa56':'#c36e6a';
        const accent=mallard?'#acadb7':gs?'#bd3c2b':'#e7c2a8';
        // Unlike exposed boilers, streamlined cladding forms a long curved front.
        steamCab(6,5,col,hi);
        B(ink,18,7,32,21);B(ink,20,5,26,2);B(ink,50,10,3,18);
        B(ink,53,14,3,14);B(ink,56,20,3,8);
        B(col,19,8,31,18);B(hi,21,6,24,2);B(col,50,12,2,14);
        B(col,53,16,2,10);B(col,56,21,2,5);
        if(gs){
            B(ink,20,5,29,6);B('#34343b',21,6,27,5);B(ink,46,2,5,5);B(metal,45,2,7);
            B(accent,19,13,34,4);B('#eeaa53',19,14,33);
            B(ink,50,10,6,7);B('#c33c2c',51,11,4,5);
        }else if(mallard){
            B(hi,20,9,28,2);B(ink,24,3,6,3);B(metal,25,3,4);
            B(accent,4,23,51);B(accent,8,24,47);
            B('#233c54',52,17,3,6);
        }else{
            B(hi,19,9,30,2);B(ink,25,2,4,4);B(metal,24,2,6);
            for(const y of [16,19,22]){B(accent,8,y,44);B(accent,52,y,2);}
        }
        frame(gs?'#9e302d':'#3e414a');
        wheel(5,3);wheel(52,3);wheel(57,2);
        const xs=gs?[14,24,34,44]:[17,30,43],r=gs?5:6;
        for(const x of xs)wheel(x,r,gs?'#31373b':col,true);
        rods(xs,r);light(56,23);marker(10,24);
    }
    function jupiter(){
        steamCab(6,4,'#9b3332','#dc7950');
        steamBoiler(21,13,'#316e91','#8aacbc',47,32);
        // Wide diamond wood-burning stack, brass bell and cowcatcher.
        B(ink,42,1,12,3);B(ink,43,4,10,3);B(ink,45,7,6,7);
        B('#55585b',43,2,10,2);B('#737777',45,4,6,2);
        B('#ad7b37',46,7,4,3);B('#9d7136',30,8,9,3);B('#e6c46c',32,6,5,3);
        B('#d1a05b',22,15,2,12);B('#d1a05b',39,13,2,13);
        frame('#a83a33');
        for(const x of [18,32])wheel(x,7,'#ad3c37',true);rods([18,32],7);
        wheel(46,3,'#893a33');wheel(53,3,'#893a33');
        for(let i=0;i<5;i++){B(ink,54+i,27+i,6-i);B('#9a2c2d',54+i,27+i,5-i);}
        light(54,20);marker(10,24);
    }
    function bigboy(){
        // Articulated double sets of four driving axles plus pilot/trailing trucks.
        B(ink,3,6,12,22);B(ink,2,5,15,3);B('#43474b',4,8,10,18);window(6,9,7,8);
        B(ink,14,11,41,17);B(ink,15,8,37,4);B('#363c42',15,11,38,14);
        B('#747a7c',17,9,33,3);B('#53575b',17,13,35,3);
        for(const x of [20,30,43]){B(ink,x,8,2,16);B('#8e9090',x+1,11,1,2);}
        B(ink,25,4,7,5);B('#737778',26,5,5,3);
        B(ink,47,3,8,8);B('#7e8280',48,4,6,6);B(ink,45,2,12,2);
        B(ink,53,13,5,12);B('#595e61',54,14,3,10);
        frame('#393b42');
        for(const x of [2,6,53,57])wheel(x,2);
        for(const xs of [[11,16,21,26],[31,36,41,46]]){
            for(const x of xs)wheel(x,3,'#53545a',true);rods(xs,3);
        }
        B(ink,28,27,2,4);light(56,23);marker(7,23);
    }
    function gg1(){
        // Rounded GG1 body, centre cabs and articulated running gear.
        B(ink,6,11,48,17);B(ink,11,8,38,5);B(ink,3,16,54,12);B(ink,0,22,60,6);
        B('#355746',12,9,36,17);B('#567b61',12,9,36,2);
        B('#355746',7,12,46,14);B('#355746',4,17,52,9);B('#355746',2,23,56,3);
        window(12,12,7,7);window(41,12,7,7);
        grille(22,12,16,8,true);
        for(const y of [21,23,25]){B('#d1bc77',6,y,48);}
        pan(15);pan(45,true);frame('#44454c');
        for(const x of [3,7,52,56])wheel(x,2);
        for(const x of [12,19,26,33,40,47])wheel(x,3,'#777777');
        light(55,23);marker(29,24);
    }
    function diesel(kind){
        const is37=kind==='gb-class37',is43=kind==='gb-class43',is66=kind==='gb-class66',
            is88=kind==='gb-class88',f7=kind==='us-f7',sd40=kind==='us-sd40',
            et44=kind==='us-et44',es44=kind==='us-es44'||et44,charger=kind==='us-charger';
        let col='#586d59',hi='#89a28a',nose='#d4b643',stripe='#c7b65f',roof='#464b50';
        if(is37){col='#3c6785';hi='#7393ab';stripe='#98b0aa'}
        if(is43){col='#9fa39e';hi='#d8d2bf';stripe='#a63b3e';roof='#37454e'}
        if(is66){col='#8c493d';hi='#c27a5c';stripe='#d4b758';roof='#3d3c42'}
        if(is88){col='#3c7465';hi='#76bc99';stripe='#63a8a2';roof='#444d54'}
        if(f7){col='#aeb8bf';hi='#e5ded2';nose='#bc373c';stripe='#b03a3d';roof='#767c81'}
        if(sd40){col='#3b668a';hi='#6793b3';nose='#d9b746';stripe='#d9b746';roof='#4a4b52'}
        if(es44){col='#c6a346';hi='#ecd28a';nose='#e3ba4d';stripe='#a43e3b';roof='#4d5358'}
        if(et44){col='#a33f37';hi='#d47b64';nose='#c54c3f';stripe='#e2d9be';roof='#41494d'}
        if(charger){col='#8e9da5';hi='#dde1dc';nose='#2c5d91';stripe='#315f93';roof='#39495b'}
        if(is43||charger){
            // Directional power cars: swept front rather than a symmetrical locomotive.
            B(ink,2,7,48,21);B(ink,50,10,3,18);B(ink,53,14,3,14);B(ink,56,18,3,10);
            B(col,3,8,46,18);B(hi,4,8,44,2);B(col,50,12,2,14);B(col,53,16,2,10);
            B(nose,47,18,8,8);B(nose,56,20,2,6);B(roof,3,7,45,3);
            window(43,11,9,8);B(ink,51,13,2,7);B(nose,53,18,3,8);
            if(is43){B('#4b5158',4,12,36,6);grille(7,12,15,6,true);grille(25,12,13,6,true);B(stripe,4,22,45,3);}
            else{grille(9,12,14,8,true);B('#667d88',25,13,12,7);B(stripe,3,22,44,4);}
        }else if(sd40||es44){
            // US hood units: walkway and large right-hand cab, long radiator hood.
            B(ink,2,12,35,15);B(col,3,13,32,12);B(hi,3,13,31,2);
            B(roof,3,10,34,3);grille(5,16,14,7,true);grille(22,16,11,7);
            B(ink,36,7,17,20);B(col,37,8,15,18);B(hi,37,8,15,2);B(roof,35,6,19,2);
            window(40,11,9,9);
            B(ink,51,es44?15:19,8,8);B(nose,52,es44?16:20,6,6);
            if(es44){B(nose,48,21,7,5);B(ink,47,13,3,6);B('#e7c57f',48,13,2,5);B(roof,4,9,13,4);if(et44){B(ink,2,7,19,8);B(roof,3,8,18,5);grille(4,10,16,7,true);}}
            B(ink,1,24,57,3);B(stripe,2,25,56,1);
            for(let x=3;x<36;x+=6){B('#d6d4bb',x,22,1,4);B('#d6d4bb',x,22,5);}
        }else if(f7){
            // Rounded streamlined cab unit with portholes, broad red nose.
            B(ink,2,6,48,22);B(ink,50,9,4,19);B(ink,54,14,4,14);
            B(col,3,8,46,18);B(hi,4,8,43,2);B(roof,4,6,43,3);
            B(nose,45,10,5,16);B(nose,50,12,3,14);B(nose,54,16,3,10);
            B(nose,3,22,44,3);window(45,12,7,7);
            for(const x of [14,27]){disk(ink,x,16,4);disk('#86b7c8',x,16,2);B(cream,x-1,15,2);}
            grille(32,10,10,7,true);B('#e4bb64',4,22,49);
        }else{
            // British double-ended locomotive body, unique nose and panel arrangements.
            B(ink,5,8,50,20);B(ink,3,11,54,17);B(ink,1,is37?17:15,58,13);
            B(col,6,9,48,17);B(hi,6,9,48,2);B(col,4,12,52,14);
            B(col,2,is37?18:16,56,10);B(roof,8,7,44,2);
            B(nose,2,is37?18:14,is37?10:4,is37?8:12);
            B(nose,is37?48:54,is37?18:14,is37?10:4,is37?8:12);
            if(is37){B(ink,8,13,4,5);B(nose,9,14,3,4);B(ink,48,13,4,5);B(nose,48,14,3,4);
                window(12,11,7,8);window(41,11,7,8);grille(23,11,14,8,true);}
            else{window(5,11,8,8);window(47,11,8,8);
                if(is66){grille(16,11,29,10);B(hi,18,10,25);B(stripe,5,23,50,2);}
                else{grille(18,12,10,7,true);B('#a7d6bc',31,12,11,7);B('#43747b',31,17,11,2);B(stripe,3,22,54,2);pan(45);}
            }
        }
        frame(es44?'#54575b':is66?'#512f35':'#414751');
        bogies(is66||is37||es44||sd40?[[7,14,21],[38,45,52]]:[[10,19],[41,50]]);
        light(55,23);marker(29,24);
    }
    function freightSteam(kind){
        const american=kind==='us-up428';
        const col=american?'#3b3e40':'#30363a',hi=american?'#8a8e8d':'#5f686a';
        steamCab(7,american?5:3,col,hi);
        steamBoiler(20,american?13:10,col,hi,48,31);
        // 8F has a straight smokebox; the Consolidation has an external bell
        // and a rounded Vanderbilt tender ahead of the rear edge.
        if(american){
            B(ink,2,19,8,8);disk('#565c60',5,21,4);B('#b09254',39,9,4,4);B(ink,38,12,6);
            B(ink,50,13,6,10);B('#969d9c',51,15,3,5);
        }else{
            B(ink,3,15,8,11);B(col,4,17,6,8);B('#acb2af',21,19,24);
        }
        frame('#45444a');
        const xs=[12,23,34,45];for(const x of xs)wheel(x,5,'#505158',true);
        rods(xs,5);wheel(56,3);marker(10,24);light(55,23);
    }
    function modernFreight(kind){
        // Class 92: double yellow cab ends, dual-voltage roof equipment.
        // Class 99: orange and black twin-cab Co'Co', with diesel cooling panels.
        const bi=kind==='gb-class99',base=bi?'#484c50':'#7b8690',
          accent=bi?'#ef8b31':'#d7c34e',hi=bi?'#70787a':'#b0b9b8';
        B(ink,5,8,50,20);B(ink,2,11,56,17);B(ink,0,18,60,9);
        B(base,6,10,48,17);B(hi,6,10,48,2);B(base,3,12,54,14);
        B(accent,2,15,10,11);B(accent,48,15,10,11);
        window(5,13,7,7);window(48,13,7,7);
        B(ink,14,11,1,14);B(ink,45,11,1,14);
        grille(17,12,bi?14:11,9,true);grille(33,12,10,bi?10:7);
        B(accent,bi?14:18,23,bi?31:24,2);
        if(bi){B(ink,20,7,16,2);B('#74787a',22,7,12);pan(44);}
        else{pan(15);pan(45,true);}
        frame('#444953');bogies([[7,14,21],[38,45,52]]);
        light(55,23);marker(29,24);
    }
    function boxcab(){
        // Illinois Terminal's early electric: rectangular cab, wooden-era
        // body details and two long trolley poles rather than modern pantographs.
        B(ink,5,7,50,21);B(ink,3,6,54,3);B('#536f4b',6,10,48,17);
        B('#809364',7,10,46,2);B('#c9a657',6,22,48,2);
        for(const x of [8,20,33,45])window(x,13,7,8);
        B(ink,28,12,3,12);B('#93a17f',29,13,1,10);
        B(ink,9,7,10,2);B(ink,40,7,10,2);
        line('#919c9c',12,6,38,1);line('#b9b0a1',47,6,22,1);
        B(ink,36,0,6);B(ink,20,0,5);
        frame('#4e493c');bogies([[12,21],[39,48]]);light(55,23);marker(28,24);
    }
    function castle(){
        // GWR Brunswick green and copper chimney, 4-6-0.
        const col='#3d644d',hi='#7e9b64',gold='#d4a84e';
        steamCab(7,4,col,hi);steamBoiler(21,10,col,hi,49,32);
        B('#9b613d',46,2,7,2);B('#d8aa68',47,2,5);
        B(gold,31,6,4,3);B('#edd198',32,6,2);
        B('#efe0b3',3,22,5);B(gold,9,23,11);B(gold,24,15,23);
        B(ink,21,24,31,2);B(gold,22,24,29);
        B(ink,20,19,11,4);B('#6e4733',21,20,9,2);B(gold,23,20,6);
        frame('#713c32');const xs=[15,29,43];
        for(const x of xs)wheel(x,6,'#37483a',true);rods(xs,6);
        wheel(53,3);wheel(57,2);marker(8,24);light(55,23);
    }
    function terrier(){
        // Golden ochre side tanks, tall chimney, no separate tender; three driving axles.
        const gold='#bb883f',hi='#e5c27a',dark='#785242';
        B(ink,6,5,16,23);B(ink,4,4,20,3);B('#58615c',6,4,16);
        B(gold,7,8,14,18);window(10,9,9,8);B(dark,7,19,14,7);
        B(ink,21,11,30,16);B('#665c45',23,10,25,4);B(hi,23,11,25,2);
        B(ink,27,6,6,5);B(gold,28,5,4,5);B(hi,29,5,2);
        B(ink,47,3,7,17);B('#5d6260',48,6,4,13);B(ink,45,2,11,3);B('#b8a082',46,2,8);
        B(ink,20,15,29,12);B(gold,21,16,27,10);B(hi,22,17,25,1);
        B(dark,23,19,23,5);B(gold,25,20,19,3);B('#f2d89b',28,21,13);
        B(ink,49,12,5,14);B('#535659',50,13,3,10);
        frame('#923e35');const xs=[16,30,44];for(const x of xs)wheel(x,6,'#a04538',true);rods(xs,6);
        marker(9,24);light(55,23);
    }
    function shunter08(){
        // Tall rear cab, narrow long hood, exposed side walkway and three coupled axles.
        const green='#385f50',hi='#72977b';
        B(ink,6,5,17,23);B(ink,4,4,20,4);B('#747b76',6,5,16,1);
        B(green,7,8,15,19);B(hi,7,8,1,16);window(10,9,10,9);
        B(ink,23,12,30,15);B(green,24,13,28,13);B(hi,25,13,27,2);
        B(ink,24,11,29,2);B('#555e5d',27,11,22);
        grille(43,15,9,9);for(const x of [25,31,37]){B(ink,x,16,1,8);B(hi,x+2,18,3,1)}
        B(ink,52,15,6,12);B('#e4bd4c',53,16,4,9);
        for(let y=16;y<25;y+=3){B(ink,53,y,2);B(ink,55,y+1,2)}
        B('#969a8c',23,25,29);B('#788983',24,23,1,3);
        frame('#5b544b');const xs=[16,30,44];for(const x of xs)wheel(x,6,'#5d615b',true);rods(xs,6);
        marker(13,24);light(55,23);
    }
    function electra91(){
        // InterCity swallow-era colours, contrasting flat rear and swept driving nose.
        B(ink,2,7,47,21);B(ink,49,9,3,19);B(ink,52,13,3,15);B(ink,55,18,4,10);
        B('#c5c6b7',3,10,45,16);B('#424754',3,8,45,7);B('#717981',4,8,42,1);
        B('#c5c6b7',48,12,3,14);B('#c5c6b7',51,15,3,11);
        B('#e4c04b',52,17,3,9);B('#e4c04b',55,20,3,6);
        window(42,10,9,7);window(5,11,6,5);grille(15,9,15,6,true);grille(33,9,7,6,true);
        B('#a83f37',3,18,48,2);B('#414b51',3,21,49,3);
        B('#d7d4be',19,21,12);B('#ece4cc',16,20,3);B('#ece4cc',18,22,2);
        pan(15);frame('#414750');bogies([[10,19],[41,50]]);light(55,23);marker(34,24);
    }
    switch(modelId){
        case 'gb-castle':castle();break;case 'gb-terrier':terrier();break;
        case 'gb-class08':shunter08();break;case 'gb-class91':electra91();break;
        case 'gb-scotsman':case 'gb-9f':classicSteam(modelId);break;
        case 'gb-8f':case 'us-up428':freightSteam(modelId);break;
        case 'gb-class92':case 'gb-class99':modernFreight(modelId);break;
        case 'us-it1565':boxcab();break;
        case 'gb-mallard':case 'gb-coronation':case 'us-gs4':streamlined(modelId);break;
        case 'us-jupiter':jupiter();break;case 'us-bigboy':bigboy();break;case 'us-gg1':gg1();break;
        default:diesel(modelId);
    }
    return c;
}
