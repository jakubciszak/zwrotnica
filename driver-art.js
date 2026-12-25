'use strict';
// Original 64×64 layered pixel-art driver portraits. Era-inspired clothing, not exact
// historical issue or corporate uniforms. No logos. All choices are interchangeable.
function driverAvatarSprite(options={}){
    const c=document.createElement('canvas');c.width=64;c.height=64;
    const g=c.getContext('2d');g.imageSmoothingEnabled=false;
    const ink='#222638';
    const skinPalettes={
        light:['#f5d7b4','#dca985','#b87d66','#fff0d4'],
        warm:['#ddae85','#b98262','#945d50','#f4cba3'],
        tan:['#bc8657','#92643f','#714638','#d9aa77'],
        brown:['#996443','#724631','#53312b','#c08a5f'],
        deep:['#694539','#50322c','#39252a','#8e6350']
    };
    const hairPalettes={
        brown:['#49352f','#8a6251'],chestnut:['#7a4d2e','#bf8d52'],black:['#24242e','#535460'],plum:['#3b2a34','#7e5567'],
        blond:['#b68a40','#f1cd77'],ginger:['#9f4e2f','#e29457'],grey:['#616674','#b6bac1'],white:['#b2b9c3','#f4f2e9']
    };
    // Body, highlight, shadow, trim, cap, cap-highlight, cut.
    const uniforms={
        classic:['#5f6e86','#8994a6','#46536d','#d5aa62','#607087','#a0a9b2','work'],
        'pl-steam':['#444a55','#696d78','#2e3442','#c9a05f','#343b47','#717887','steam'],
        'pl-diesel':['#405748','#698670','#33483c','#e0bc60','#4a644a','#829e70','utility'],
        'pl-modern':['#53647b','#829aa7','#34465b','#ffca45','#546f87','#9bb6c3','safety'],
        'gb-steam':['#324e42','#60806a','#243b34','#daa66a','#345a49','#70917b','heritage'],
        'gb-diesel':['#314d6c','#59779a','#23384f','#ddb758','#3b5877','#728dad','formal'],
        'gb-modern':['#383f56','#686d92','#283042','#f2ca56','#4a526b','#8b92b2','vest'],
        'us-steam':['#4d6c86','#809bb5','#354e64','#f0d7b0','#537b9e','#abc2d7','overalls'],
        'us-diesel':['#7b624a','#ab8c68','#584532','#d8b27b','#76644f','#bca183','engineer'],
        'us-modern':['#445468','#8293a5','#334453','#ef833c','#3d5060','#8098a5','highvis'],
        'tourist-casual':['#3f827a','#78b2a1','#2c625e','#d7b17c',null,null,'civil-casual'],
        'tourist-hiker':['#94714f','#c6a575','#674e3d','#365b58',null,null,'civil-hiker'],
        'tourist-hoodie':['#8565a1','#b99ac9','#594779','#e1bf8d',null,null,'civil-hoodie'],
        'tourist-summer':['#d4a756','#f1cb85','#a67b45','#466e8c',null,null,'civil-summer'],
        'tourist-city':['#9e5760','#d58885','#683d4c','#e4c69e',null,null,'civil-city']
    };
    const own=(object,key,fallback)=>Object.prototype.hasOwnProperty.call(object,key)?key:fallback;
    const face=['round','square','oval','heart'].includes(options?.face)?options.face:'round';
    const hair=own(legacyDriverHairColors,options?.hair,'short'),skin=own(skinPalettes,options?.skin,'warm');
    const uniform=own(uniforms,options?.uniform,'classic');
    const [sk,shade,deep,lit]=skinPalettes[skin],[body,hi,lo,trim,hat,hatHi,cut]=uniforms[uniform];
    const civilian=cut.startsWith('civil-');
    const hairColor=hairPalettes[own(hairPalettes,options?.hairColor,legacyDriverHairColors[hair])];
    const hp=hair==='bald'?null:hairColor;
    const facialHair=options?.facialHair??(options?.accessory==='beard'?'beard':'none');
    // The title chooses a portrait silhouette, not the available hair, clothes or accessories.
    const feminine=options?.title==='female';
    function B(col,x,y,w=1,h=1){g.fillStyle=col;g.fillRect(x,y,w,h)}
    function row(col,y,left,right){B(col,left,y,right-left+1)}
    // Shoulders and torso; transparent corners, broad grounded silhouette.
    for(let y=43;y<64;y++){
        const side=Math.max(2,15-Math.floor((y-43)*1.3))+(feminine?2:0);
        row(ink,y,side,63-side);
        if(y>43)row(body,y,side+2,61-side);
        if(y>=50)B(lo,side+2,y,3);
        if(y>=49)B(lo,59-side,y,3);
    }
    B(hi,14,47,10,2);B(hi,40,47,10,2);
    // Neck, collar, garment construction.
    const neck=feminine?26:24;
    B(ink,neck,37,64-neck*2,10);B(sk,neck+2,38,60-neck*2,10);B(shade,neck+2,38,60-neck*2,4);
    B(lit,neck+3,42,feminine?4:6,2);B(lo,16,46,5,4);B(lo,43,46,5,4);
    if(civilian){
        if(cut==='civil-casual'||cut==='civil-summer'){
            B(ink,23,44,18,4);B(body,23,46,18,4);B(hi,25,45,14,2);
            if(cut==='civil-summer')for(let y of [51,57,63])B(trim,10,y,44,2);
            else { // Backpack straps and a small cross-body day bag, not a railway uniform.
                B(ink,15,46,6,18);B(trim,16,47,4,17);B(ink,43,46,6,18);B(trim,44,47,4,17);B(lo,28,54,10,7);B(hi,29,54,8,2);
            }
        }else if(cut==='civil-hiker'){
            B(ink,15,46,6,18);B(trim,16,47,4,17);B(ink,43,46,6,18);B(trim,44,47,4,17);
            B(lo,23,46,18,5);B(hi,25,45,14,3);B(ink,31,49,2,15);B(hi,32,49,1,13);B(hi,23,56,7,2);B(hi,35,56,7,2);
        }else if(cut==='civil-hoodie'){
            B(ink,18,42,28,9);B(lo,20,43,24,7);B(hi,22,44,20,3);B(body,25,46,14,5);B(trim,26,49,1,7);B(trim,37,49,1,7);B(lo,24,57,16,7);B(hi,25,57,14,1);
        }else{ // A scarf over an open civilian coat.
            B(ink,25,49,14,15);B('#e2d9c8',27,49,10,15);B(lo,18,46,10,17);B(hi,19,46,2,11);B(lo,36,46,10,17);B(hi,44,46,2,11);B(trim,22,43,20,5);B(trim,32,47,5,12);B('#a98f72',32,57,5,2);
        }
    }else if(cut==='steam'||cut==='heritage'||cut==='formal'||cut==='classic'||cut==='work'){
        B(ink,25,48,14,16);B('#e6dcc3',27,47,10,17);
        B(ink,30,49,4,14);B(cut==='formal'?'#9b453d':trim,31,49,2,12);
        // Lapels from collar to shoulders.
        for(let i=0;i<8;i++){
            B(lo,16+i,47+i,10-i);B(hi,16+i,47+i,2);
            B(lo,38+i,47+i,10-i);B(hi,46-i,47+i,2);
        }
        B(ink,31,60,2,4);B(trim,32,60);
        B(lo,11,54,10,5);B(hi,12,54,8);B(trim,16,57,2,1);
        B(lo,43,54,10,5);B(hi,44,54,8);B(trim,46,57,2,1);
        if(cut==='heritage'){B(trim,10,48,7,2);B(trim,47,48,7,2);}
        if(cut==='steam'){B(trim,24,58,2,2);B(trim,38,58,2,2);}
        if(cut==='formal'){B(trim,20,47,3,2);B(trim,41,47,3,2);B(trim,45,53,4,1);}
    }else if(cut==='overalls'){
        B('#c5a17e',20,44,24,20);B('#e9c8a9',22,45,20,2);
        B(ink,20,48,7,16);B(hi,21,48,5,16);B(ink,37,48,7,16);B(hi,38,48,5,16);
        B(ink,23,55,18,9);B(body,24,56,16,8);B(hi,26,58,12,3);
        B(trim,22,55,3,2);B(trim,39,55,3,2);
    }else if(cut==='vest'||cut==='highvis'||cut==='safety'){
        const safety=cut==='safety'?'#e1c451':cut==='highvis'?'#e78945':'#b8c44e';
        B(lo,19,45,26,19);B(ink,29,48,6,16);B(hi,30,48,1,16);
        B(safety,13,48,14,16);B(safety,37,48,14,16);
        B('#e5e3d5',13,56,14,3);B('#e5e3d5',37,56,14,3);
        B(lo,16,49,3,7);B(lo,45,49,3,7);
        B('#f0e2c4',17,49,8,2);B(trim,41,49,7,2);
        if(cut==='safety'){B(hi,12,48,2,8);B(hi,50,48,2,8);}
    }else{
        B(lo,27,47,10,17);B(hi,28,47,8,3);B(ink,31,51,2,13);
        B(hi,32,53,1,2);B(hi,32,60,1,2);
        B(lo,12,53,11,9);B(hi,13,53,9,2);B(trim,17,56,2,2);
        B(lo,41,53,11,9);B(hi,42,53,9,2);B(trim,46,56,2,2);
        if(cut==='utility'){B(hi,11,48,11,2);B(hi,42,48,11,2);}
    }
    // Long and curly styles can show beneath every cap.
    if(hp&&(hair==='long'||hair==='bob')){
        const bottom=hair==='bob'?39:49;
        B(ink,12,21,40,17);B(ink,12,37,11,bottom-37);B(ink,41,37,11,bottom-37);
        B(hp[0],14,22,8,bottom-24);B(hp[0],42,22,8,bottom-24);
        B(hp[1],15,29,2,bottom-31);B(hp[1],47,29,2,bottom-31);
    }else if(hair==='ponytail'){
        B(ink,44,19,10,26);B(hp[0],46,20,7,23);B(hp[1],49,24,2,17);B(ink,48,42,5,8);B(hp[0],49,43,3,6);B(trim,46,22,7,2);
    }
    // Head shape drawn as pixel scanlines. Skin palette independent of face shape.
    const edges=face==='square'?[20,18,16,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,15,16,16,17,18,19,21,24,27]:
        face==='oval'?[23,20,18,17,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,17,17,18,18,19,20,21,23,25,28]:
        face==='heart'?[23,20,18,16,15,15,15,15,15,15,15,15,15,15,15,16,16,17,17,18,19,20,21,22,23,24,26,27,28,30]:
        [23,20,18,17,16,15,15,15,15,15,15,15,15,15,15,15,15,15,15,16,16,17,18,19,20,21,23,25,27,29];
    for(let i=0;i<edges.length;i++){
        const x=Math.min(31,edges[i]+(feminine?(i>=20&&i<=25&&face!=='heart'?2:i>=9&&i<=19?1:0):0)),y=13+i;row(ink,y,x,63-x);
        if(i>0&&i<edges.length-1){
            row(sk,y,x+1,62-x);B(shade,61-x,y);
            if(i<18)B(lit,x+1,y);
        }
    }
    // Ears sit closer to the slimmer portrait shape, regardless of skin or hair choice.
    const ear=feminine?14:12, earRight=59-ear,earHeight=feminine?7:9;
    B(ink,ear,26,5,earHeight);B(shade,ear+1,27,4,earHeight-2);B(sk,ear+1,27,2,earHeight-4);
    B(ink,earRight,26,5,earHeight);B(shade,earRight,27,4,earHeight-2);B(sk,earRight+1,27,2,earHeight-4);
    B(lit,19,20,25,2);B(lit,20,23,3,3);
    if(hp){
        if(hair==='curly'){
            for(const x of [14,18,22,26,30,34,38,42,46]){
                B(ink,x,17,5,6);B(hp[0],x+1,18,3,4);B(hp[1],x+1,18,2);
            }
            B(hp[0],15,22,3,5);B(hp[0],46,22,3,5);
        }else if(hair==='swept'){
            for(let i=0;i<6;i++)B(hp[0],16+i,18+i,15-i,1);
            B(hp[1],18,19,11,2);B(hp[0],45,17,4,9);
        }else{
            B(hp[0],16,18,32,4);B(hp[1],18,19,26);
            B(hp[0],15,22,3,5);B(hp[0],46,22,3,5);
        }
    }
    // Uncovered civilian hairstyles are drawn explicitly above the forehead,
    // rather than exposing the head that would normally be hidden by a cap.
    if(civilian&&hp){
        if(hair==='curly'){
            for(const [x,y] of [[15,13],[20,9],[26,7],[32,7],[38,8],[44,12],[48,17]]){B(ink,x,y,7,10);B(hp[0],x+1,y+1,5,8);B(hp[1],x+1,y+2,3,2);}
        }else if(hair==='swept'){
            for(let i=0;i<8;i++){const x=17+i,y=15-Math.floor(i/2);B(ink,x,y-2,30-i,5);B(hp[0],x+1,y-1,28-i,4);B(hp[1],x+1,y-1,Math.max(1,11-i),1);}
            for(let i=0;i<6;i++)B(hp[0],17+i,16+i,18-i,1);B(hp[1],19,16,13,2);
        }else{
            B(ink,20,10,24,9);B(ink,16,14,32,10);B(hp[0],21,11,22,8);B(hp[0],17,15,30,7);B(hp[1],22,11,18,2);B(hp[1],19,15,8,2);
            if(hair==='short'){B(hp[0],15,19,4,6);B(hp[0],45,19,4,6);}
            if(hair==='braids'||hair==='ponytail'){B(hp[1],31,12,2,8);B(hp[0],14,18,6,10);B(hp[0],44,18,6,10);}
        }
    }
    // Eyes, brow, nose and relaxed neutral expression.
    const eyebrow=hp?hp[0]:deep;
    if(feminine){
        // A softer jaw, arched brow, lifted eye shape and small smile read at
        // thumbnail size even with short or no hair, glasses or every uniform.
        B(eyebrow,21,27,2);B(eyebrow,23,26,5);B(eyebrow,28,27,2);
        B(eyebrow,34,27,2);B(eyebrow,36,26,5);B(eyebrow,41,27,2);
        B(ink,21,29,7);B(ink,22,30,1);B('#f2e5ce',23,30,5,2);B('#374958',25,30,2,2);
        B(ink,36,29,7);B(ink,41,30,1);B('#f2e5ce',36,30,5,2);B('#374958',38,30,2,2);
        B(shade,23,32,4);B(shade,37,32,4);
        B(lit,31,28,2,5);B(shade,33,32,1,3);B(deep,31,34,3);
        B(shade,21,34,3);B(shade,40,34,3);
        B(deep,27,36,1);B(deep,28,37,8);B(deep,36,36,1);B(lit,30,38,4);B(shade,30,40,4);
    }else{
        B(eyebrow,21,26,8,2);B(eyebrow,35,26,8,2);
        B(ink,22,29,6,3);B('#f2e5ce',23,30,4);B('#374958',25,29,2,3);
        B(ink,36,29,6,3);B('#f2e5ce',37,30,4);B('#374958',39,29,2,3);
        B(lit,31,28,2,5);B(shade,33,30,2,5);B(deep,31,34,4);
        B(shade,20,35,3,1);B(shade,41,35,3,1);
        B(deep,27,37,10);B(lit,28,38,8);B(shade,30,40,4);
    }

    if(hair==='braids'){
        for(const x of [13,45]){
            B(ink,x,30,7,21);B(hp[0],x+1,31,5,19);
            for(let y=32;y<48;y+=4){B(hp[1],x+1,y,3,2);B(hp[1],x+3,y+2,3,2);}
            B(trim,x+1,47,5,2);B(ink,x+2,50,3,3);
        }
    }
    // Facial hair is independent of glasses and other accessories; use the chosen hair color.
    const whisker=hp?hairColor[0]:(options?.hairColor?hairColor[0]:deep);
    if(facialHair==='beard'){
        for(let i=0;i<5;i++){B(whisker,20+i,35+i,4,1);B(whisker,40-i,35+i,4,1);}
        B(whisker,25,40,14,2);B(whisker,28,42,8,1);
    }else if(facialHair==='moustache'){
        B(whisker,25,35,6,2);B(whisker,33,35,6,2);B(whisker,24,36);B(whisker,39,36);
    }else if(facialHair==='stubble'){
        for(let y=36;y<=40;y+=2)for(let x=22+(y-36);x<=41-(y-36);x+=2)if(x<27||x>36||y===40)B(whisker,x,y);
    }
    // Accessories remain available with every portrait silhouette and uniform.
    if(options.accessory==='glasses'){
        B(ink,19,27,12,1);B(ink,33,27,12,1);B(ink,19,28,1,6);B(ink,30,28,1,6);
        B(ink,33,28,1,6);B(ink,44,28,1,6);B(ink,19,34,12,1);B(ink,33,34,12,1);B(ink,31,30,2,1);
    }else if(options.accessory==='freckles'){
        for(const x of [21,24,27,36,39,42])B(shade,x,34+(x%2),1,1);
    }
    // Distinct headwear; the cap provides the strongest at-a-glance era silhouette.
    if(civilian){/* No uniform cap: the chosen hairstyle stays visible. */}
    else if(cut==='steam'||cut==='heritage'||cut==='formal'){
        const brim=cut==='heritage'?'#19282a':'#26313e';
        B(ink,14,8,36,12);B(ink,17,5,30,4);B(ink,11,12,42,8);
        B(hat,15,9,34,7);B(hatHi,18,6,28,2);B(hat,18,8,28,3);
        B(hat,12,13,40,3);B(hatHi,13,13,38);B(trim,15,16,34,2);
        B(ink,18,18,28,5);B(brim,19,19,26,3);B(hatHi,21,19,22);
        if(cut==='formal'){B(trim,29,10,6,4);B(ink,30,11,4,2);}
        else if(cut==='heritage'){B(trim,28,10,8,2);}
    }else if(cut==='overalls'||cut==='engineer'){
        B(ink,15,7,34,13);B(ink,20,4,24,5);B(ink,13,12,38,8);
        B(hat,16,8,32,11);B(hat,21,5,22,4);B(hatHi,21,5,22);
        for(let x=19;x<48;x+=5)B(hatHi,x,8,1,9);
        if(cut==='overalls'){B('#e3d3bd',18,12,28,2);}
        B(ink,17,18,33,5);B(hatHi,18,18,30,1);B(lo,18,19,30,3);
    }else if(cut==='utility'||cut==='work'){
        B(ink,14,9,36,10);B(ink,18,6,28,4);
        B(hat,15,10,34,8);B(hat,19,7,26,4);B(hatHi,19,7,26);
        B(hatHi,17,11,30);B(ink,30,10,1,8);
        B(ink,19,17,34,5);B(hat,20,18,32,3);B(hatHi,20,18,32);
    }else{
        // Contemporary soft caps.
        B(ink,15,9,34,11);B(ink,19,5,26,5);B(ink,23,3,18,3);
        B(hat,16,10,32,9);B(hat,20,6,24,4);B(hat,24,4,16,3);
        B(hatHi,24,4,16);B(hatHi,20,7,24,1);B(hatHi,18,11,2,6);
        B(trim,27,10,10,3);B(ink,19,18,36,5);B(lo,20,19,34,3);B(hatHi,20,19,34);
    }
    return c;
}
