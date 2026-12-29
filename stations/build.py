import json
d=json.load(open('stations/data.json'));hoods=json.load(open('stations/hoods.geojson'));z=json.load(open('stations/zip.json'))
NIGHTS=['2026-12-22','2026-12-23','2026-12-25','2026-12-26','2026-12-27'] # nights every reporting station covers
def ring(r,n=4):
    o=[]
    for x,y in r:
        p=[round(x,n),round(y,n)]
        if not o or p!=o[-1]:o.append(p)
    return o
H=[]
for f in hoods['features']:
    rs=[ring(p[0]) for p in f['geometry']['coordinates']]
    rs=[r for r in rs if len(r)>8 and min(x for x,_ in r)>-122.53 and max(x for x,_ in r)<-122.355]
    H.append(dict(n=f['properties']['nhood'],r=rs))
OFF={'SFOC1':'Official downtown station, at 37.7705, -122.4269','FTPC1':'Federal tide station by Fort Point','COOPSRSC1':'Official Ocean Beach-side station. Its readings are not in the live feed','GGBC1':'Golden Gate Bridge. No temperatures in the feed','604PG':'Golden Gate Park, west end'}
def hood(x,y):
    for f in H:
        for r in f['r']:
            c=False
            for (a,b),(e,g) in zip(r,r[1:]):
                if (b>y)!=(g>y) and x<(e-a)*(y-b)/(g-b)+a:c=not c
            if c:return f['n']
S=[];HI=json.load(open('stations/history.json'))
for s in d['stations']:
    v=[s['lows'].get(n) for n in NIGHTS]
    h=hood(s['lon'],s['lat']);
    where={'SFOC1':'Downtown station (Hayes Valley edge)','FTPC1':'Fort Point','GGBC1':'Golden Gate Bridge','VEIA998':'Sutro Tower','COOPSRSC1':'Oceanside','604PG':'Golden Gate Park'}.get(s['id'],h or 'San Francisco')
    r=HI[s['id']]['real'];n=HI[s['id']]['est']
    S.append(dict(m=r and r['per'],c=r and r['nights'],dy=r and r['days'],p=n and round(n['per']),id=s['id'].replace('COOPSRSC1','SRSC1').replace('APRS_KE6JJJ_1','KE6JJJ-1'),w=where,x=s['lon'],y=s['lat'],e=round((s['elev_m'] or 0)*3.281),t=None if None in v else round(sum(v)/5,1),on=bool(s['last'] and s['last'][:10]>='2026-12-28'),o=s['id'] in('SFOC1','FTPC1','COOPSRSC1'),note=OFF.get(s['id'],'')))
Q=[dict(g=q['grid'],r=ring(q['ring'],5),t=round(sum(list(q['lows'].values())[:6])/6,1)) for q in d['squares']]
data=dict(h=H,z=ring(z['features'][0]['geometry']['coordinates'][0]),s=S,q=Q)
t=open('stations/template.html').read().replace('/*DATA*/',json.dumps(data,separators=(',',':')).replace('<','\\u003c'))
open('stations/map.html','w').write(t);print(len(t)//1024,'KB')
for s in sorted(S,key=lambda s:-(s['t'] or 0)):print(s['id'],s['w'],s['t'],s['on'],s['e'])
