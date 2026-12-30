#!/usr/bin/env python3
"""Original procedural travel illustrations, not photographs or exact plans.
Render each frame from a scene-specific drawing at 240×135, then upscale
nearest-neighbour to a 480×270 WebP. Pillow is the only dependency."""
from PIL import Image,ImageDraw
from pathlib import Path
import math,random,sys

W,H=240,135
out=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).resolve().parents[1]
def blend(a,b,t):
    a=tuple(int(a[i:i+2],16) for i in (0,2,4)) if isinstance(a,str) else a
    b=tuple(int(b[i:i+2],16) for i in (0,2,4)) if isinstance(b,str) else b
    return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
def c(s):return '#'+s
class Scene:
    def __init__(self,seed,sky=('416f9f','e3ddba'),sun=(192,25),ground='658451'):
        self.r=random.Random(seed);self.im=Image.new('RGB',(W,H));self.d=ImageDraw.Draw(self.im);self.ground=ground;self.skycolors=set()
        for y in range(H):
            tone=blend(*sky,min(1,y/82));self.skycolors.add(tone);self.d.line((0,y,W,y),fill=tone)
        if sun:
            x,y=sun;self.ellipse(x-9,y-9,x+9,y+9,'ffedbb')
        for _ in range(self.r.randrange(8,15)):
            x=self.r.randrange(-20,W);y=self.r.randrange(7,48);w=self.r.randrange(11,35)
            self.poly([(x,y),(x+3,y-3),(x+8,y-5),(x+12,y-4),(x+19,y-7),(x+w,y-2),(x+w+5,y+1),(x+2,y+2)],'eee7cd')
            self.rect(x+2,y+2,x+w,y+3,'bcc9cf')
            for k in range(6):
                a=x+self.r.randint(2,max(3,w-3));b=y-self.r.randint(0,3);self.rect(a,b,a+self.r.randint(2,7),b+1,'faf0d7')
    def rect(self,x,y,x2,y2,col):self.d.rectangle((int(x),int(y),int(x2),int(y2)),fill=c(col))
    def poly(self,pts,col):self.d.polygon([(round(x),round(y)) for x,y in pts],fill=c(col))
    def line(self,pts,col,w=1):self.d.line([(round(x),round(y)) for x,y in pts],fill=c(col),width=max(1,round(w)))
    def ellipse(self,x,y,x2,y2,col):self.d.ellipse((round(x),round(y),round(x2),round(y2)),fill=c(col))
    def dots(self,x1,y1,x2,y2,cols,n=150,maxw=2):
        for _ in range(n):
            x=self.r.randint(x1,x2);y=self.r.randint(y1,y2)
            self.rect(x,y,min(x2,x+self.r.randrange(maxw)),y,self.r.choice(cols))
    def hills(self,profile,color,light):
        self.poly([*profile,(W,H),(0,H)],color)
        for i in range(len(profile)-1):
            x,y=profile[i];xx,yy=profile[i+1];self.line([(x,y+1),(xx,yy+1)],light)
        for _ in range(170):
            k=self.r.randrange(len(profile)-1);x1,y1=profile[k];x2,y2=profile[k+1]
            if x2<=x1:continue
            x=self.r.uniform(x1,x2);y=y1+(y2-y1)*(x-x1)/(x2-x1)+self.r.randrange(3,19)
            self.rect(x,y,x+self.r.randrange(1,5),y,self.r.choice([light,color]))
    def distant(self,moor=False):
        self.hills([(0,62),(26,48),(50,58),(72,32 if moor else 48),(103,64),(126,42),(160,56),(193,36 if moor else 52),(217,45),(240,55)],'7d9595','a4b1a6')
        self.hills([(0,74),(37,59),(58,67),(89,49),(110,70),(145,58),(171,70),(206,53),(240,70)],'658777','98aa83')
    def lawn(self,y=94,col=None):
        self.rect(0,y,W,H,col or self.ground);self.dots(0,y,W-1,H-1,['405f46','76964e','a1a85b','c1b772'],380,4)
    def water(self,y=82,base='347d94'):
        self.rect(0,y,W,H,base)
        for _ in range(355):
            x=self.r.randrange(W);yy=self.r.randrange(y,H);self.rect(x,yy,min(W,x+self.r.randrange(2,10)),yy,self.r.choice(['509bb0','8cbcc0','34778e','c3d6c6']))
    def tree(self,x,y,s=1,col='2c5e49'):
        self.rect(x-1*s,y-9*s,x+1*s,y,'6a5946')
        self.ellipse(x-7*s,y-23*s,x+7*s,y-6*s,col)
        self.ellipse(x-8*s,y-20*s,x,y-9*s,'5b814e')
        self.ellipse(x+s,y-24*s,x+7*s,y-13*s,'87a25e')
        for a,b in [(-5,-17),(1,-18),(-2,-24),(4,-12)]:
            self.rect(x+a*s,y+b*s,x+(a+2)*s,y+(b+1)*s,'a2af65')
    def cottage(self,x,y,w=30,h=23,wall='d7c7a2',roof='775c51',chimney=True):
        self.rect(x+2,y+2,x+w+3,y+h+3,'555d50')
        self.rect(x,y,x+w,y+h,wall);self.rect(x+w*.76,y,x+w,y+h,'a18b71');self.rect(x,y+1,x+1,y+h,'f0d7ad');self.rect(x+2,y+h-2,x+w-1,y+h,'a18b71')
        self.poly([(x-3,y),(x+w*.48,y-h*.5),(x+w+4,y)],roof)
        self.line([(x,y),(x+w*.48,y-h*.5),(x+w+3,y)],'d8ad84')
        self.poly([(x+w*.48,y-h*.5),(x+w*.56,y-h*.42),(x+w+4,y),(x+w*.53,y)],'645b58')
        for yy in range(round(y-h*.4),int(y),3):
            k=max(1,(y-yy)/(h*.5));left=x+w*.48*(k);right=x+w*(1-.48*k);self.line([(left,yy),(right,yy)],'9a806d')
        if chimney:self.rect(x+w*.71,y-h*.48,x+w*.82,y-1,'89776b');self.rect(x+w*.69,y-h*.48,x+w*.85,y-h*.48+2,'b3a78a')
        for wx in (x+w*.14,x+w*.53):
            self.rect(wx-1,y+h*.17,wx+5,y+h*.45,'f0d7a2');self.rect(wx,y+h*.2,wx+4,y+h*.42,'425967');self.line([(wx+2,y+h*.2),(wx+2,y+h*.42)],'bdc6b6')
        self.rect(x+w*.42,y+h*.55,x+w*.57,y+h,'58615a')
        for _ in range(18):
            a=self.r.randint(int(x+1),int(x+w-2));b=self.r.randint(int(y+2),int(y+h-1));self.rect(a,b,a+1,b,'b6aa90')
    def masonry(self,x,y,w,h,wall='b6ac8b',shadow='837b67',rows=4):
        self.rect(x,y,x+w,y+h,wall);self.rect(x+w*.78,y,x+w,y+h,shadow)
        for j in range(1,rows):
            yy=y+round(h*j/rows);self.line([(x,yy),(x+w,yy)],shadow)
            for xx in range(round(x+(j%2)*5),round(x+w),10):self.line([(xx,yy),(xx,yy+max(2,h//rows-1))],shadow)
    def tower(self,x,y,w,h,wall='b6ac8b',shadow='817b68',battlement=True):
        self.masonry(x,y,w,h,wall,shadow,5)
        if battlement:
            for a in range(int(x)-1,int(x+w)+1,5):self.rect(a,y-4,a+2,y,wall)
            self.line([(x-1,y+1),(x+w+1,y+1)],shadow)
        self.rect(x+w*.35,y+h*.28,x+w*.5,y+h*.48,'4c5352');self.rect(x+w*.37,y+h*.31,x+w*.43,y+h*.46,'222f37')
    def church(self,x,y,w,h,kind):
        # cathedral composition, architectural silhouettes vary by actual site.
        stone='d0bd9b';shade='938877';dark='445564'
        self.masonry(x,y,w,h,stone,shade,5)
        self.poly([(x-3,y),(x+w*.46,y-h*.42),(x+w+3,y)],'73807b')
        for i in range(5):
            wx=x+7+i*(w-13)/5;self.poly([(wx,y+9),(wx+4,y+3),(wx+8,y+9),(wx+8,y+h-6),(wx,y+h-6)],dark)
            self.line([(wx+4,y+9),(wx+4,y+h-6)],'d0c3a2')
        if kind=='york':
            for xx in (x-8,x+w-15): self.tower(xx,y-37,22,h+37,stone,shade)
            self.tower(x+w*.42,y-23,24,h+23,stone,shade)
            self.poly([(x+w*.32,y+13),(x+w*.48,y-1),(x+w*.65,y+13),(x+w*.65,y+h-4),(x+w*.32,y+h-4)],dark)
            for dx in (0,5,10):self.line([(x+w*.38+dx,y+15),(x+w*.38+dx,y+h-7)],stone)
        elif kind=='norwich':
            self.tower(x+w*.42,y-28,19,h+28,stone,shade)
            self.poly([(x+w*.42-2,y-27),(x+w*.42+9,y-77),(x+w*.42+21,y-27)],'b8ad96')
            self.line([(x+w*.42+9,y-77),(x+w*.42+9,y-82)],'d6c16b')
        else:
            for xx in (x+5,x+w-26):self.tower(xx,y-33,24,h+33,stone,shade)
            self.rect(x+w*.28,y+h*.4,x+w*.72,y+h*.5,'f0d6ac')
    def train(self,x,y,n=3,color='415d63',steam=False,s=1):
        # side profile, locomotive + independent coaches, steel rail and wheels
        self.line([(0,y+3*s),(W,y+3*s)],'55515a',2*s)
        self.rect(x,y-12*s,x+22*s,y-3*s,color)
        if steam:
            self.rect(x+12*s,y-18*s,x+21*s,y-4*s,color);self.rect(x+2*s,y-17*s,x+5*s,y-12*s,'303f43')
            self.ellipse(x+2*s,y-14*s,x+12*s,y-4*s,color);self.rect(x+15*s,y-17*s,x+19*s,y-12*s,'d6c7a1')
            for k in range(5):self.ellipse(x-6*s+k*2*s,y-27*s-k*3*s,x+6*s+k*2*s,y-19*s-k*3*s,'d0d6ce')
        else:
            self.rect(x+2*s,y-10*s,x+9*s,y-6*s,'a8d1d0');self.rect(x+14*s,y-10*s,x+20*s,y-6*s,'d1d7bc')
        self.rect(x+1*s,y-12*s,x+21*s,y-11*s,'a8b7aa');self.rect(x+2*s,y-5*s,x+21*s,y-4*s,'4e5556');self.rect(x,y-3*s,x+23*s,y-2*s,'b66a4a')
        for k in (3,17):
            self.ellipse(x+k*s,y-3*s,x+(k+4)*s,y+1*s,'27343b');self.ellipse(x+(k+1)*s,y-2*s,x+(k+3)*s,y,'788781')
        for j in range(n):
            xx=x+(25+j*25)*s;self.rect(xx,y-12*s,xx+22*s,y-3*s,'9b4f46');self.rect(xx,y-13*s,xx+22*s,y-12*s,'d0bfa5')
            for k in range(3,20,6):self.rect(xx+k*s,y-10*s,xx+(k+3)*s,y-6*s,'c6d8d1')
            self.rect(xx,y-5*s,xx+22*s,y-4*s,'d6b293')
            for k in (3,16):
                self.ellipse(xx+k*s,y-3*s,xx+(k+4)*s,y+1*s,'333940');self.ellipse(xx+(k+1)*s,y-2*s,xx+(k+3)*s,y,'82918a')
    def sailboat(self,x,y,size=1):
        self.poly([(x-9*size,y),(x+12*size,y),(x+7*size,y+4*size),(x-6*size,y+4*size)],'b86e4a')
        self.line([(x,y-24*size),(x,y)],'8b684c')
        self.poly([(x-1*size,y-22*size),(x-1*size,y-2*size),(x-9*size,y-2*size)],'eee2b6')
        self.poly([(x+1*size,y-21*size),(x+1*size,y-2*size),(x+10*size,y-2*size)],'f8ebce')
    def finish(self,name):
        # Small, irregular and quantised patches suggest grain in stone,
        # damp grass and water without a blurred overlay or noisy sky.
        pix=self.im.load();src=self.im.copy().load()
        for y in range(H):
            for x in range(W):
                red,green,blue=color=src[x,y]
                if color in self.skycolors or min(color)>205:continue
                terrain=green>red*1.04 and green>blue*.88
                water=blue>red*1.18 and green>red*1.1
                stone=abs(red-green)<35 and abs(green-blue)<50
                q=(x//2*37+y//2*71+(x//5)*(y//3)*13)%17
                delta=(4 if q<4 else -4 if q>13 else 0) if water else (8 if q<4 else -7 if q>13 else 0) if terrain else (6 if q<2 else -5 if q>14 else 0) if stone else 0
                if delta:pix[x,y]=tuple(max(0,min(255,u+delta)) for u in color)
        self.im.resize((480,270),Image.Resampling.NEAREST).save(out/('postcard-'+name+'.webp'),'WEBP',lossless=True,method=6)

def draw(name,i):
    v=Scene(1000+i,sky=[('3c75a9','eccc9b'),('348ba7','d6e5cd'),('4b6e9a','edd9b5'),('7996b4','efe3c9'),('536c9f','f5cda2'),('5a83b1','dce8dd')][i%6],sun=(42+(i*53)%156,19+(i*7)%17) if i not in (2,7,10,16,20) else None)
    if name=='st-michaels-mount':
        v.water(73);v.hills([(0,95),(20,79),(45,81),(64,74),(76,56),(91,48),(105,30),(137,42),(160,65),(184,73),(202,87),(240,100)],'63816b','9aaa7c')
        v.poly([(0,102),(58,93),(90,86),(96,91),(66,105),(0,128)],'cbb692')
        v.tower(100,30,16,24);v.masonry(116,40,33,18);v.tower(138,38,10,19);v.poly([(94,29),(106,16),(119,29)],'737b75');v.rect(112,38,114,49,'394b53')
        for x,y in [(80,70),(92,59),(139,69),(163,76),(51,84)]:v.tree(x,y,0.7)
        v.poly([(0,115),(65,113),(74,120),(30,129),(0,131)],'8b9372')
    elif name=='st-ives-harbour':
        v.water(65,'418d9f');v.hills([(0,53),(42,49),(81,62),(114,68),(150,80),(180,93),(240,113)],'9aaf7d','c4c5a1')
        v.poly([(0,68),(78,82),(158,96),(183,106),(145,124),(0,123)],'d3bd8f')
        for j,(x,y) in enumerate([(4,49),(30,55),(55,59),(81,69),(4,75),(31,80),(59,82),(92,87)]):v.cottage(x,y,24,17,['e4dfc6','d8c6b0','e5d7b8'][j%3],['a36551','58677a','7b786e'][j%3])
        v.poly([(143,109),(185,111),(206,97),(209,100),(189,116),(142,113)],'878b78')
        for x,y,s in [(166,85,.8),(204,72,1),(225,105,.65),(102,100,.7)]:v.sailboat(x,y,s)
    elif name=='botallack':
        v.water(63,'327d95');v.poly([(0,40),(60,35),(99,43),(119,56),(161,68),(182,88),(156,93),(106,101),(79,125),(0,135)],'7d766c')
        v.poly([(0,40),(60,35),(95,46),(120,60),(164,70),(135,75),(83,68),(20,61),(0,66)],'6e8f55')
        for x,y in [(72,79),(119,92)]:
            v.masonry(x,y-30,20,28,'a5a29a','5d6a64',4);v.poly([(x-2,y-30),(x+9,y-39),(x+22,y-30)],'6b6d68')
            v.rect(x-5,y-40,x-1,y-2,'9c9181');v.rect(x+6,y-22,x+14,y-6,'3b4e52')
        v.dots(0,51,80,132,['b2a493','647665','777b6b','9d906f'],320,5)
        v.line([(166,96),(184,101),(190,98),(202,107),(221,104)],'e3ebd5',2)
    elif name=='cardiff-castle':
        v.distant();v.lawn(88);v.hills([(0,103),(55,94),(90,65),(112,65),(152,93),(190,105),(240,105)],'699051','9dac6c')
        for x in range(90,148,8):v.tower(x,50-(x%3),8,24,'a7a48a','787c6c')
        v.masonry(85,59,65,21,'baba9b','898e79');v.rect(110,65,120,81,'40544c')
        v.masonry(0,105,73,18,'a3a393','778378');v.tower(19,81,18,42);v.tower(53,91,16,32)
        v.poly([(98,135),(106,103),(115,84),(124,84),(116,108),(133,135)],'c7bc8a')
        for x in (167,187,209,232):v.tree(x,110,1.3)
    elif name=='pontypridd-bridge':
        v.distant(True);v.water(95,'3d8190')
        for x in range(0,65,20):v.cottage(x,75,18,19,'d7c49f','637475')
        for x in range(176,240,20):v.tree(x,101,.8)
        # single huge arched bridge, steep approaches, arch aperture cut to water
        v.poly([(0,99),(45,79),(72,56),(109,49),(142,57),(171,80),(240,103),(240,113),(167,93),(70,93),(0,113)],'a79e84')
        v.ellipse(70,62,170,155,'3d8190');v.line([(0,98),(45,78),(72,55),(109,48),(142,56),(173,79),(240,103)],'e4d7b0',3)
        for angle in range(190,350,13):
            a=math.radians(angle);x=120+50*math.cos(a);y=109+47*math.sin(a);v.rect(x-2,y-2,x+2,y+1,'7f816f')
        v.poly([(0,119),(36,111),(76,116),(97,135),(0,135)],'799053');v.dots(0,120,70,134,['a8bc6f','537c54'],70,3)
    elif name=='cyfarthfa':
        v.distant();v.lawn(98)
        v.masonry(50,72,145,35,'b4a48b','857f70',5)
        for x,y,w,h in [(40,61,23,48),(72,59,20,48),(115,52,22,55),(157,60,21,48),(186,61,23,48)]:v.tower(x,y,w,h,'c9b797','8c8370')
        for x in range(66,180,13):v.rect(x,79,x+6,91,'475a67');v.rect(x+2,79,x+3,91,'d4c2a2')
        v.rect(121,86,134,106,'4d594f');v.line([(30,112),(217,112)],'d5c293',3)
        for x in (12,25,222,238):v.tree(x,111,1.35)
    elif name in ['york-minster','norwich-cathedral','exeter-cathedral']:
        v.lawn(98);kind={'york-minster':'york','norwich-cathedral':'norwich','exeter-cathedral':'exeter'}[name]
        for x in [0,19,212,227]:v.cottage(x,88,17,14,'aca78e','8b6a5a')
        v.church(55,83,130,36,kind)
        for x,y in [(27,117),(42,115),(208,118),(232,111)]:v.tree(x,y,.9)
        v.poly([(75,135),(107,121),(147,121),(165,135)],'c3bc9c')
    elif name=='york-rail-museum':
        v.rect(0,47,W,H,'a7a69a')
        for x in range(-18,W,40):
            v.poly([(x,49),(x+20,23),(x+40,49)],'5a716f');v.poly([(x+4,46),(x+20,28),(x+36,46)],'afc6c5')
            v.rect(x+2,49,x+37,91,'d7cdb5');v.rect(x+5,57,x+33,78,'677e83')
            for a in range(x+6,x+33,7):v.rect(a,58,a+3,77,'adc5c3')
        v.rect(0,92,W,H,'777e7a');v.line([(0,126),(240,126)],'c9c4aa',3)
        v.train(35,120,3,'37566d',True,2)
        # streamlined blue nose, red buffer beam evokes the A4 Mallard family
        v.poly([(32,99),(39,95),(58,95),(69,102),(69,113),(32,113),(27,108)],'245a82');v.rect(31,110,66,113,'b95746')
    elif name=='scarborough-castle':
        v.water(69,'327e9c');v.hills([(0,99),(30,83),(52,56),(87,52),(127,61),(151,64),(173,81),(188,103),(240,115)],'728c55','a4b67a')
        v.poly([(0,103),(33,89),(56,82),(92,90),(143,94),(181,113),(240,117),(240,135),(0,135)],'a89b77')
        v.masonry(66,40,30,35,'b29d7c','777b6b',5);v.poly([(66,40),(66,33),(73,33),(73,39),(85,39),(85,45),(97,45),(97,49),(65,49)],'b29d7c')
        v.rect(83,46,97,58,'7d826a');v.rect(76,51,81,65,'485951')
        v.masonry(92,67,55,9,'bca989','7a806e');v.tower(138,59,11,18)
        v.dots(26,97,164,119,['788b54','c7ae81','828465'],200,4)
    elif name in ['mam-tor','stanage-edge','ladybower','windermere','castlerigg']:
        v.distant(True)
        if name=='mam-tor':
            v.hills([(0,100),(39,77),(74,61),(103,20),(121,35),(151,69),(202,87),(240,56)],'758d57','aeb57a')
            v.poly([(104,21),(120,37),(144,65),(113,58),(95,44)],'aaa275');v.line([(117,39),(107,47),(116,59),(134,73),(150,81),(164,95),(179,115),(192,135)],'d7c7a0',2)
            v.lawn(110,'819150')
            for x,y in [(15,111),(44,114),(216,120)]:v.tree(x,y,.6)
        elif name=='stanage-edge':
            v.hills([(0,94),(28,60),(64,50),(112,45),(154,48),(189,58),(240,80)],'9f9b82','c2bea2')
            v.poly([(0,94),(29,65),(43,67),(59,53),(74,59),(96,50),(111,59),(143,49),(156,63),(180,62),(205,80),(240,90),(240,135),(0,135)],'777d6b')
            for x in range(18,225,12):v.line([(x,63+int(9*math.sin(x/22))),(x+3,83+int(9*math.sin(x/22))),(x-4,96)],'c1b69b',2)
            v.poly([(0,112),(54,97),(109,111),(168,92),(240,103),(240,135),(0,135)],'7c885b');v.dots(0,109,239,134,['a8a06a','667e50','946b72'],240,3)
        elif name=='ladybower':
            v.water(76,'397f95');v.hills([(0,66),(32,48),(56,54),(82,64),(105,82),(80,90),(59,99),(30,113),(0,115)],'76955d','9eb47d')
            v.poly([(240,51),(201,64),(180,71),(160,87),(189,94),(210,119),(240,135)],'6c8c59')
            v.line([(55,105),(90,98),(110,91),(134,90),(165,96),(208,117)],'c5b88a',3)
            for x,y in [(25,87),(39,93),(205,107),(224,104),(218,81)]:v.tree(x,y,.7)
        elif name=='windermere':
            v.water(72,'428c9a');v.poly([(0,88),(30,83),(47,94),(33,111),(0,126)],'607e57');v.poly([(240,80),(214,83),(196,91),(203,105),(240,119)],'637d58')
            v.sailboat(106,101,1.1);v.sailboat(152,115,.8)
            for x,y in [(16,111),(30,106),(221,98),(225,118),(236,109)]:v.tree(x,y,1)
        else:
            v.lawn(87,'77965b')
            for k in range(18):
                a=k*math.pi/9;x=120+80*math.cos(a);y=103+21*math.sin(a);h=14+(k%4)*4
                v.ellipse(x-5,y-2,x+9,y+3,'52654c');v.poly([(x-5,y),(x-7,y-h+5),(x,y-h),(x+5,y-h+3),(x+7,y),(x+2,y+2)],'a7a591');v.poly([(x+2,y-h+1),(x+5,y-h+4),(x+7,y),(x+2,y+2)],'717e74')
    elif name=='norfolk-broads':
        v.water(75,'4a8f9b');v.poly([(0,70),(60,67),(96,79),(50,94),(0,101)],'87975a');v.poly([(240,68),(190,72),(163,84),(194,94),(240,100)],'6f8b5a')
        v.masonry(104,48,21,39,'b69c7b','817563',5);v.poly([(100,48),(114,32),(128,48)],'716456')
        v.rect(112,57,116,76,'475a53');v.line([(114,45),(91,21)],'e5d8b7',4);v.line([(114,45),(138,21)],'e5d8b7',4);v.line([(114,45),(91,69)],'e5d8b7',4);v.line([(114,45),(138,69)],'e5d8b7',4)
        v.sailboat(165,105,.8);v.sailboat(63,112,.7)
        for x in list(range(0,38,3))+list(range(209,240,3)):v.line([(x,135),(x+2,117),(x+1,109)],'9ea05a')
    elif name=='poppy-line':
        v.distant();v.lawn(86);v.poly([(0,113),(240,97),(240,113),(0,135)],'897763')
        v.train(24,111,4,'385c48',True,1.5)
        # poppies at trackside and sea in the distant opening
        for _ in range(120):
            x=v.r.randrange(W);y=v.r.randrange(117,134);v.line([(x,y+2),(x,y-2)],'426b50');v.rect(x-1,y-3,x+1,y-2,'c65a42')
    elif name=='dawlish-seawall':
        v.water(81,'34869d')
        v.poly([(0,15),(35,18),(65,36),(96,52),(119,71),(131,94),(0,105)],'a46e51')
        v.poly([(0,15),(35,18),(65,36),(96,52),(119,71),(104,65),(60,47),(0,31)],'759257')
        for x in range(12,120,5):v.line([(x,45+x*.27),(x-6,64+x*.2),(x+5,83+x*.08)],'c08d62',2)
        v.poly([(0,91),(240,69),(240,86),(0,124)],'9c9b8b')
        v.line([(0,94),(240,75)],'d9d2b1',4);v.train(46,88,4,'355963',False,1.4)
        v.line([(0,124),(240,87)],'e0e6c6',3)
    elif name=='teignmouth':
        v.water(74,'388ba3');v.poly([(0,80),(35,59),(54,44),(73,46),(108,73),(110,93),(0,111)],'aa7457')
        v.poly([(0,80),(35,59),(54,44),(73,46),(108,73),(90,70),(52,60),(0,92)],'7f9467')
        v.poly([(0,111),(66,93),(109,101),(149,108),(195,123),(240,117),(240,135),(0,135)],'dabf93')
        for k,x in enumerate(range(8,75,19)):v.cottage(x,80+k*3,17,14,'e4d6bb','8a6253')
        for x,y in [(165,95),(200,89),(220,114)]:v.sailboat(x,y,.8)
    elif name=='hill-top':
        v.distant(True);v.lawn(81,'7f955e');v.cottage(71,66,94,42,'aaa89a','666e6a')
        v.cottage(128,78,43,30,'b0ada0','676f6b')
        for x,y in [(33,104),(52,117),(192,110),(220,108)]:v.tree(x,y,1.55)
        v.poly([(105,135),(123,109),(139,109),(152,135)],'c9b78c')
        for _ in range(135):
            x=v.r.randrange(W);y=v.r.randrange(109,135)
            if not (105<x<152):v.rect(x,y,x+1,y+1,v.r.choice(['b37a9d','f1d8a4','ebce58','789e6a']))
    elif name=='edinburgh-castle':
        v.distant();v.poly([(0,135),(18,116),(43,93),(56,64),(111,49),(174,55),(205,82),(234,111),(240,135)],'657568')
        for x,y in [(59,105),(95,93),(143,90),(172,101)]:v.poly([(x-12,y+9),(x,y-11),(x+15,y+4),(x+9,y+13)],'a0a18d')
        v.masonry(58,54,125,26,'b6aa94','716d66',5);v.tower(55,43,20,35);v.tower(100,25,25,51);v.tower(156,44,25,28)
        v.poly([(95,25),(112,12),(131,25)],'6f766b');v.masonry(78,75,109,13,'ad9e84','767c6c')
        for x in (4,23,197,216):v.cottage(x,119,19,16,'b9b19a','686c66')
    elif name=='falkirk-wheel':
        v.distant();v.water(92,'3f8292');v.rect(0,91,92,96,'c2baa4');v.rect(157,91,W,96,'c2baa4')
        # Iconic twin rotating crescent arms on a central axis, aqueduct and boats.
        v.rect(0,39,92,49,'9daeb0');v.rect(0,41,92,44,'dce1d2');v.rect(87,45,103,91,'939c99')
        v.ellipse(90,26,155,90,'c2c7bf');v.ellipse(99,35,147,81,'748d88')
        v.poly([(123,48),(146,29),(163,33),(174,42),(180,48),(170,53),(158,46),(143,45),(131,58),(123,69),(100,87),(83,80),(72,66),(80,62),(92,72),(106,73),(115,59)],'d7d9ca')
        v.ellipse(115,50,133,67,'7d9996');v.ellipse(120,54,128,63,'c3c4b5')
        v.rect(75,73,117,78,'b9c9c8');v.rect(145,38,191,42,'b9c9c8');v.rect(81,69,106,72,'ae614a');v.rect(151,34,178,37,'ae614a')
        v.rect(118,64,126,91,'a5b3b0')
        v.line([(0,104),(90,104),(110,108),(150,108),(170,103),(240,103)],'b0c8bf',2)
    elif name=='kelvingrove':
        v.lawn(91)
        # Symmetrical red sandstone museum, twin roof turrets, arched central entry.
        v.masonry(24,70,192,42,'ad7258','845c53',6)
        for x in [30,66,154,190]:
            v.tower(x,52,22,60,'b37b5e','805951');v.poly([(x-2,52),(x+10,31),(x+24,52)],'65726d');v.rect(x+7,39,x+14,45,'af8d6a')
        v.masonry(90,56,60,55,'b98365','805e53',5)
        v.poly([(84,56),(120,27),(156,56)],'7d7868')
        v.ellipse(107,48,132,70,'e2c296');v.ellipse(110,51,129,67,'576467')
        v.poly([(108,112),(108,90),(120,79),(132,90),(132,112)],'4c5051')
        for x in range(30,214,11):
            if not 103<x<137:v.rect(x,82,x+5,99,'596367')
        for x,y in [(7,113),(221,112),(235,119)]:v.tree(x,y,1.25)
    else:raise ValueError(name)
    v.finish(name)

names=['st-michaels-mount','st-ives-harbour','botallack','cardiff-castle','pontypridd-bridge','cyfarthfa','york-minster','york-rail-museum','scarborough-castle','mam-tor','stanage-edge','ladybower','norwich-cathedral','norfolk-broads','poppy-line','dawlish-seawall','exeter-cathedral','teignmouth','windermere','hill-top','castlerigg','edinburgh-castle','falkirk-wheel','kelvingrove']
for i,name in enumerate(names):draw(name,i)
