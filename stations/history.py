# Nights with a low of 60F or warmer (whole degrees, so 59.5 and up), 2016-2025, per station.
import json,urllib.request,gzip,collections,concurrent.futures as cf,datetime as dt
from zoneinfo import ZoneInfo
TZ=ZoneInfo('America/Los_Angeles');UA={'User-Agent':'high-low-ride'}
def raw(u,body=None):
    h=dict(UA);
    if body:h['Content-Type']='application/json'
    for i in range(2):
        try:return urllib.request.urlopen(urllib.request.Request(u,json.dumps(body).encode() if body else None,h),timeout=25).read()
        except Exception as e:err=e
    print('FAIL',u[:100],err)
def num(b):
    try:v=float(b);return v if v>-90 else None
    except:return None
def acis(sid):
    r=raw('https://data.rcc-acis.org/StnData',dict(sid=sid,sdate='2016-01-01',edate='2025-12-31',elems='mint'))
    return {a:num(b) for a,b in json.loads(r)['data'] if num(b) is not None} if r else {}
def prism(s):
    r=raw('https://data.rcc-acis.org/GridData',dict(loc=f"{s['lon']},{s['lat']}",sdate='2016-01-01',edate='2025-12-31',grid='21',elems=[dict(name='mint')]))
    return s['id'],({a:num(b) for a,b in json.loads(r)['data'] if num(b) is not None} if r else {})
def buoy(y):
    r=raw(f'https://www.ndbc.noaa.gov/data/historical/stdmet/ftpc1h{y}.txt.gz');d=collections.defaultdict(list)
    if not r:return {}
    L=gzip.decompress(r).decode().splitlines();k=L[0].lstrip('#').split().index('ATMP')
    for l in L[2:]:
        p=l.split();v=float(p[k])
        if v>90:continue
        t=dt.datetime(*map(int,p[:5]),tzinfo=dt.timezone.utc).astimezone(TZ);d[t.date().isoformat()].append((t.hour,v*1.8+32))
    return d
st=json.load(open('stations/data.json'))['stations']
with cf.ThreadPoolExecutor(5) as ex:
    A={i:ex.submit(acis,s) for i,s in(('SFOC1','USW00023272'),('COOPSRSC1','USC00047767'))}
    P=list(ex.map(prism,st));B=list(ex.map(buoy,range(2016,2026)))
fd=collections.defaultdict(list)
for b in B:
    for k,v in b.items():fd[k]+=v
real={i:f.result() for i,f in A.items()};real['FTPC1']={k:min(x[1] for x in v) for k,v in fd.items() if len({x[0] for x in v})>=20 and '2016'<=k[:4]<='2025'}
def rate(d):return dict(days=len(d),nights=sum(v>=59.5 for v in d.values()),per=round(sum(v>=59.5 for v in d.values())/len(d)*365.25,1)) if d else None
out={}
for i,p in P:
    out[i]=dict(real=rate(real.get(i,{})),est=rate(p))
    if real.get(i):
        c=set(real[i])&set(p);m=collections.Counter(k[5:7] for k in real[i]);print(i,'measured',rate(real[i]),'| estimate same days',rate({k:p[k] for k in c}),'| bias',round(sum(p[k]-real[i][k] for k in c)/len(c),2),'by month',dict(sorted(m.items())))
json.dump(out,open('stations/history.json','w'))
for i,o in out.items():print(i,o['real'] and o['real']['per'],'est',o['est'] and o['est']['per'])
