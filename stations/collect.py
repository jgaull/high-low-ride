# Gathers SF weather stations, last week's lows, and the forecast square under each. Takes under a minute.
import json,urllib.request,concurrent.futures as cf,datetime as dt,collections,time
from zoneinfo import ZoneInfo
TZ=ZoneInfo('America/Los_Angeles');T0=time.time()
def get(u,tries=2):
    e=None
    for _ in range(tries):
        try:return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'high-low-ride','Accept':'application/geo+json'}),timeout=15))
        except Exception as x:e=x
    print('FAIL',u[:110],e)
# Duplicate listings (COOPSFOC1, APRS_GW8221) are left out.
IDS='604PG A4542 APRS_KE6JJJ_1 C5988 COOPSRSC1 E2457 E5830 E9227 F2543 F4637 F6803 F8548 FTPC1 G0189 G3010 G6226 G8221 GGBC1 SFOC1 VEIA998'.split()
start=(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=8)).strftime('%Y-%m-%dT%H:%M:%SZ')
def station(i):
    m=get(f'https://api.weather.gov/stations/{i}')
    if not m:return None
    x,y=m['geometry']['coordinates'][:2];p=m['properties']
    d=collections.defaultdict(list);last=None;u=f'https://api.weather.gov/stations/{i}/observations?start={start}&limit=500'
    for _ in range(6):
        r=get(u)
        if not r or not r['features']:break
        for f in r['features']:
            v=f['properties']['temperature']['value']
            if v is None:continue
            t=dt.datetime.fromisoformat(f['properties']['timestamp']).astimezone(TZ);last=max(last or '',t.isoformat())
            d[t.date().isoformat()].append((t.hour,v*1.8+32))
        u=(r.get('pagination') or {}).get('next')
        if not u:break
    pt=get(f'https://api.weather.gov/points/{y:.4f},{x:.4f}')
    g=pt and [pt['properties']['gridX'],pt['properties']['gridY']]
    return dict(id=i,name=p['name'],lat=y,lon=x,elev_m=(p.get('elevation')or{}).get('value'),provider=p.get('provider'),grid=g,last=last,
      lows={k:round(min(a[1] for a in v),1) for k,v in sorted(d.items()) if len({a[0] for a in v})>=20})
def square(c):
    r=get(f'https://api.weather.gov/gridpoints/MTR/{c[0]},{c[1]}/forecast/hourly')
    if not r:return None
    d=collections.defaultdict(list)
    for p in r['properties']['periods']:d[p['startTime'][:10]].append(p['temperature'])
    return dict(grid=list(c),ring=r['geometry']['coordinates'][0],lows={k:min(v) for k,v in d.items() if len(v)>=23})
with cf.ThreadPoolExecutor(8) as ex:
    a=ex.map(station,IDS);b=ex.map(square,[(x,y) for x in range(81,88) for y in range(102,109)])
    S=[s for s in a if s];Q=[q for q in b if q]
json.dump(dict(collected=dt.datetime.now(TZ).isoformat(),stations=S,squares=Q),open('stations/data.json','w'))
for s in S:print(s['id'],s['name'],s['elev_m'],s['grid'],s['last'],s['lows'])
print(len(Q),'squares');
for q in Q:print(q['grid'],list(q['lows'].values()),end=' | ')
print('\nsecs',round(time.time()-T0))
