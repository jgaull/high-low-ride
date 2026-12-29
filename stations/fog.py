# What sets August apart? Joins each night 2016-2025 with evening (8-11 p.m.) fog, wind and temperature.
import os,sys,io,json,csv,gzip,contextlib,collections,datetime as dt
from zoneinfo import ZoneInfo
from statistics import mean,median
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
with contextlib.redirect_stdout(io.StringIO()):exec(open('stations/study.py').read())
PT=ZoneInfo('America/Los_Angeles');EV=(20,21,22)
D=lambda:collections.defaultdict(list)
cr,crd=D(),D()
for y in range(2016,2026):
    for l in gzip.open(f'{C}ftpc1_{y}.gz','rt'):
        if l[0]=='#':continue
        v=l.split();t=dt.datetime(*map(int,v[:5]),tzinfo=dt.timezone.utc).astimezone(PT)
        if t.hour in EV:cr[t.date().isoformat()].append((float(v[6]),float(v[7]),float(v[13])))
def asos(s):
    o=D()
    for r in csv.DictReader(open(f'{C}asos_{s}.csv')):
        h=int(r['valid'][11:13])
        c=[float(r[f'skyl{i}']) for i in(1,2,3) if r[f'skyc{i}'] in('BKN','OVC','VV') and r[f'skyl{i}']]
        o[r['valid'][:10]].append((h,min(c) if c else 99999,float(r['vsby'] or 10),float(r['sknt'] or 0)*1.15078))
    return o
SF,OK=asos('SFO'),asos('OAK')
j=json.load(open(C+'sky.json'))['hourly'];om=collections.defaultdict(dict)
for i,t in enumerate(j['time']):om[t[:10]][int(t[11:13])]={k:j[k][i] for k in j if k!='time'}
mx={a:int(x) for a,x,_,_ in json.load(open(C+'sfmax.json'))['data'] if x.lstrip('-').isdigit()}
for n in N:
    d=n['d'];nx=(dt.date.fromisoformat(d)+dt.timedelta(1)).isoformat()
    w=[a for a,_,_ in cr[d] if a<99];g=[a for _,a,_ in cr[d] if a<99];t=[a for _,_,a in cr[d] if a<99]
    n['cw']=mean(w)*2.23694 if len(w)>9 else None;n['cg']=max(g)*2.23694 if len(g)>9 else None
    n['ct']=mean(t)*1.8+32 if len(t)>9 else None
    for k,S in(('sfo',SF),('oak',OK)):
        e=[c for h,c,_,_ in S[d] if h in EV];n[k]=100*mean(c<=2000 for c in e) if e else None
        m=[c for h,c,_,_ in S[d] if h>=20]+[c for h,c,_,_ in S[nx] if h<8];n[k+'N']=100*mean(c<=2000 for c in m) if m else None
    e=[om[d][h] for h in EV]
    n['cl']=mean(x['cloud_cover_low'] for x in e);n['rh']=mean(x['relative_humidity_2m'] for x in e)
    n['t']=mean(x['temperature_2m'] for x in e);n['feel']=mean(x['apparent_temperature'] for x in e);n['g']=max(x['wind_gusts_10m'] for x in e)
    n['hi']=mx.get(d);n['hin']=mx.get(nx)
R=[n for n in K if ok(n)]
COL=[('low','overnight low'),('hi','high that day'),('t','temp 8-11 model'),('ct','temp 8-11 Crissy'),('feel','feels like 8-11'),('w','wind model max'),('cw','wind Crissy avg'),('cg','gust Crissy max'),('g','gust model max'),('rh','humidity 8-11'),('cl','low cloud % model'),('sfo','low ceiling SFO %'),('oak','low ceiling OAK %'),('sfoN','ceiling SFO all night'),('oakN','ceiling OAK all night')]
def table(X,ms):
    print(f"{'':24}"+''.join(f'{m:>7}' for m in ms));print(f"{'n':24}"+''.join(f"{sum(n['m']==m for n in X):>7}" for m in ms))
    for k,l in COL:
        r=[]
        for m in ms:
            v=[n[k] for n in X if n['m']==m and n[k] is not None];r.append(f'{mean(v):7.1f}' if v else '      -')
        print(f'{l:24}'+''.join(r))
if __name__=='__main__':
    print('ALL NIGHTS (means)');table(N,range(1,13));print('\nRIDE NIGHTS under current rules');table(R,(6,8,9,10))
    print('\nmissing on ride nights',{k:sum(n[k] is None for n in R) for k,_ in COL})
    print('low distribution',{m:dict(sorted(collections.Counter(n['low'] for n in R if n['m']==m).items())) for m in(8,9,10)})
    print('by year',{m:[sum(n['m']==m and n['d'][:4]==str(y) for n in R) for y in range(2016,2026)] for m in(8,9,10)})
    print('high quartiles',{m:sorted(n['hi'] for n in R if n['m']==m and n['hi']) for m in(8,9,10)})
