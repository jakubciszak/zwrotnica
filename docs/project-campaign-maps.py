import json, math, sys
from pathlib import Path
src=json.load(open(sys.argv[1]))
names=['Poland','United Kingdom','United States of America']
countries={f['properties']['ADMIN']:(f['geometry']['coordinates'] if f['geometry']['type']=='MultiPolygon' else [f['geometry']['coordinates']]) for f in src['features'] if f['properties'].get('ADMIN') in names}
RAD=math.pi/180
def gb_projection(lon,lat):return lon*math.cos(55*RAD),lat
def pl_projection(lon,lat):return lon*math.cos(52*RAD),lat
p1,p2,phi0,lam0=map(lambda d:d*RAD,(29.5,45.5,37.5,-96))
n=(math.sin(p1)+math.sin(p2))/2
C=math.cos(p1)**2+2*n*math.sin(p1)
rho0=math.sqrt(C-2*n*math.sin(phi0))/n
def us_projection(lon,lat):
    theta=n*(lon*RAD-lam0)
    rho=math.sqrt(C-2*n*math.sin(lat*RAD))/n
    return rho*math.sin(theta),rho0-rho*math.cos(theta)
def line_distance(p,a,b):
    vx,vy=b[0]-a[0],b[1]-a[1]
    d=vx*vx+vy*vy
    if not d:return math.hypot(p[0]-a[0],p[1]-a[1])
    t=max(0,min(1,((p[0]-a[0])*vx+(p[1]-a[1])*vy)/d))
    return math.hypot(p[0]-(a[0]+t*vx),p[1]-(a[1]+t*vy))
def simplify(pts,tolerance):
    if len(pts)<3:return pts
    dist,i=max((line_distance(p,pts[0],pts[-1]),i) for i,p in enumerate(pts[1:-1],1))
    if dist<=tolerance:return [pts[0],pts[-1]]
    return simplify(pts[:i+1],tolerance)[:-1]+simplify(pts[i:],tolerance)
def region(polygons,projection,places,stations,labels,padding,tolerance=.3,detail=False):
    projected=[[projection(*v) for v in poly[0]] for poly in polygons]
    allpts=[p for poly in projected for p in poly]
    minx=min(p[0] for p in allpts);maxx=max(p[0] for p in allpts)
    miny=min(p[1] for p in allpts);maxy=max(p[1] for p in allpts)
    scale=min((360-2*padding)/(maxx-minx),(330-2*padding)/(maxy-miny))
    x0=(360-scale*(maxx-minx))/2
    y0=(330-scale*(maxy-miny))/2
    def xy(p):return [round(x0+(p[0]-minx)*scale,2),round(y0+(maxy-p[1])*scale,2)]
    def path_projection(lon,lat):return xy(projection(lon,lat))
    def svg_pts(pts):return 'M'+' '.join(map(str,pts[0]))+' '+'L'+' '.join(' '.join(map(str,p)) for p in pts[1:-1])+'Z'
    rings=[]
    for poly in projected:
        r=simplify([xy(p) for p in poly],tolerance)
        if len(r)<4:continue
        area=abs(sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(r,r[1:]))) / 2
        if area>=.2:rings.append(r)
    pts=[]
    for idx,(name,lon,lat,label) in enumerate(places,1):
        x,y=path_projection(lon,lat)
        pts.append({'city':name,'longitude':lon,'latitude':lat,'x':x,'y':y,'number':idx,'labelPosition':label})
    tracks=[]
    for route in stations:
        coords=[path_projection(*p) for p in route]
        tracks.append('M'+' '.join(map(str,coords[0]))+' '+'L'+' '.join(' '.join(map(str,p)) for p in coords[1:]))
    lab=[]
    for text,lon,lat,kind in labels:
        x,y=path_projection(lon,lat);lab.append({'text':text,'x':x,'y':y,'kind':kind})
    data={'outline':' '.join(svg_pts(p) for p in rings),'places':pts,'tracks':tracks,'labels':lab}
    if detail:
        data['hel']=path_projection(18.801,54.603)
        data['rysy']=path_projection(20.087,49.179)
    return data
gb_polys=[p for p in countries['United Kingdom'] if min(v[0] for v in p[0])>-8.9 and not (max(v[0] for v in p[0])<-5.0 and min(v[1] for v in p[0])>53.9 and max(v[1] for v in p[0])<55.55)]
us_polys=[p for p in countries['United States of America'] if min(v[0] for v in p[0])>-125 and max(v[1] for v in p[0])<50 and min(v[1] for v in p[0])>24]
london=(-.1276,51.5072);fort=(-5.11,56.82);liv=(-2.99,53.4084)
chicago=(-87.6298,41.8781);denver=(-104.9903,39.7392);seattle=(-122.3321,47.6062)
GB=region(gb_polys,gb_projection,[('Londyn',*london,'right'),('Fort William',*fort,'left'),('Liverpool',*liv,'left')],[
 [london,(-.24,52.57),(-1.08,53.96),(-1.61,54.97),(-3.19,55.95),(-4.26,55.86),(-4.62,56.39),fort],
 [fort,(-4.62,56.39),(-4.26,55.86),(-3.69,55.69),(-2.94,54.89),(-2.8,54.05),(-2.7,53.75),(-2.63,53.54),liv]],
 [('Morze Północne',3.3,56.1,'water'),('Ocean Atlantycki',-8.5,58.4,'water'),('Szkocja',-3.0,57.4,'land'),('Walia',-3.55,52.38,'land'),('Anglia',-.9,52.96,'land')],22)
US=region(us_polys,us_projection,[('Chicago',*chicago,'right'),('Denver',*denver,'below'),('Seattle',*seattle,'right')],[
 [chicago,(-90.37,40.94),(-91.1,40.81),(-95.94,41.26),(-96.68,40.81),(-100.62,40.20),denver],
 [denver,(-104.82,41.14),(-111.97,41.22),(-112.45,42.87),(-116.20,43.62),(-118.79,45.67),(-119.10,46.24),(-120.51,46.60),seattle]],
 [('Ocean Spokojny',-127.7,32.0,'water'),('Ocean Atlantycki',-68.0,35.8,'water'),('Zatoka Meksykańska',-90.0,24.5,'water')],18)
# Regional railway corridors, not inter-region straight-line "railways".
# Choose named station coordinates along actual lines (PLK and operator maps;
# source list in docs/geography.md). The board is an independent puzzle.
warsaw=(21.003,52.228);chab=(19.929,49.592);gdynia=(18.527,54.522);olsz=(20.494,53.788)
bialy=(23.135,53.133);pozn=(16.912,52.402);wroc=(17.037,51.098);kat=(19.016,50.258)
sanok=(22.204,49.555);szcz=(14.550,53.418);krak=(19.949,50.069)
PL=region(countries['Poland'],pl_projection,[
 ('Warszawa',*warsaw,'below'),('Chabówka',*chab,'below'),('Gdynia',*gdynia,'below'),
 ('Olsztyn',*olsz,'below'),('Białystok',*bialy,'below'),('Poznań',*pozn,'below'),
 ('Wrocław',*wroc,'below'),('Katowice',*kat,'below'),('Sanok',*sanok,'below'),
 ('Szczecin',*szcz,'below'),('Kraków',*krak,'below')],[
 [warsaw,(21.267,52.115),(21.389,52.059)],
 [chab,(19.949,49.475),(20.025,49.382),(19.963,49.302)],
 [gdynia,(18.349,54.608),(18.400,54.794),(18.674,54.699),(18.802,54.605)],
 [olsz,(20.997,53.84),(21.139,54.17),(21.762,54.037),(22.368,53.825)],
 [bialy,(23.203,52.776),(23.352,52.519),(23.591,52.736)],
 [pozn,(17.245,52.441),(17.598,52.527)],
 [wroc,(16.497,50.945),(16.275,50.771),(15.743,50.903)],
 [kat,(18.927,50.278),(18.870,50.304),(18.670,50.295)],
 [sanok,(22.267,49.514),(22.416,49.456),(22.609,49.431)],
 [szcz,(14.83,53.56),(14.858,53.842),(14.275,53.911)],
 [krak,(19.976,50.032),(20.061,49.986)]],
 [('Morze Bałtyckie',16.6,55.1,'water')],17,.16,True)
GB.update(name='Wielka Brytania',mapLabel='Mapa kolejowa Wielkiej Brytanii',countryLabel='WIELKA BRYTANIA',countryPosition=[180,312])
US.update(name='USA',mapLabel='Mapa kolejowa USA (48 stanów kontynentalnych)',countryLabel='USA · 48 STANÓW',countryPosition=[180,302])
PL.update(name='Polska',mapLabel='Mapa kolejowa Polski',countryLabel='POLSKA',countryPosition=[147,166])
for p in PL['places']:
    if p['city']=='Gdynia': p.update(pinX=145,pinY=53)
    if p['city']=='Chabówka': p.update(pinX=198,pinY=285)
    if p['city']=='Kraków': p.update(pinX=231,pinY=252)
    if p['city']=='Katowice': p.update(pinX=167,pinY=246)
PL['labels'][0]['y']=14 # keep the Baltic label within the viewport
data={'pl':PL,'gb':GB,'us':US}
print(json.dumps(data,ensure_ascii=False,separators=(',',':')))
