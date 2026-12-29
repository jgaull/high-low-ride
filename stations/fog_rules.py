# Tries extra rules on top of today's and counts who survives, by month.
from fog import *
import urllib.request,random
M=(6,7,8,9,10,11,12,1,2,3,4,5)
def row(name,f,X=R):
    k=[n for n in X if f(n)];c=[sum(n['m']==m for n in k) for m in M];print(f'{name:34}{len(k)/10:5.1f}  '+' '.join(f'{x:3}' for x in c)+f"   Aug kept {100*c[2]/27:3.0f}% Sep {100*c[3]/52:3.0f}% Oct {100*c[4]/26:3.0f}%")
dirs=D()
for y in range(2016,2026):
    for l in gzip.open(f'{C}ftpc1_{y}.gz','rt'):
        if l[0]=='#':continue
        v=l.split();t=dt.datetime(*map(int,v[:5]),tzinfo=dt.timezone.utc).astimezone(PT)
        if t.hour in EV and v[5]!='999':dirs[t.date().isoformat()].append(200<=int(v[5])<=300)
print(f"{'':34}/yr    Jun Jul Aug Sep Oct Nov Dec Jan Feb Mar Apr May")
row('today',lambda n:1)
for w in(12,10,9,8,7):row(f'model wind <= {w}',lambda n:n['w']<=w)
for w in(20,15,12):row(f'Crissy gust <= {w}',lambda n:n['cg']<=w)
for w in(8,6,5):row(f'Crissy avg wind <= {w}',lambda n:n['cw']<=w)
row('no low ceiling 8-11 either airport',lambda n:not n['sfo'] and not n['oak'])
row('no low ceiling all night',lambda n:not n['sfoN'] and not n['oakN'])
for w in(50,25):row(f'model low cloud <= {w}%',lambda n:n['cl']<=w)
for w in(85,80,75,70):row(f'humidity <= {w}',lambda n:n['rh']<=w)
for w in(70,72,75,78):row(f'day high >= {w}',lambda n:(n['hi'] or 0)>=w)
for w in(62,64,66):row(f'temp 8-11 >= {w}',lambda n:n['t']>=w)
for w in(62,64):row(f'feels like >= {w}',lambda n:n['feel']>=w)
for w in(61,62):row(f'summer/fall low >= {w}',lambda n:n['low']>=w or not 6<=n['m']<=11)
row('clear + gust<=20',lambda n:not n['sfo'] and not n['oak'] and n['cg']<=20)
print('sea wind (SW-W) share of ride evenings',{m:round(100*mean(mean(dirs[n['d']]) for n in R if n['m']==m and dirs[n['d']])) for m in(8,9,10)})
# separate warm spells: nights in a row count once
def spells(m):
    ds=sorted(dt.date.fromisoformat(n['d']) for n in R if n['m']==m);return sum(i==0 or (d-ds[i-1]).days>2 for i,d in enumerate(ds))
print('separate warm spells',{m:spells(m) for m in(8,9,10)},'years with any',{m:len({n['d'][:4] for n in R if n['m']==m}) for m in(8,9,10)})
yrs=[{m:sum(n['m']==m and n['d'][:4]==str(y) for n in R) for m in(8,10)} for y in range(2016,2026)];random.seed(1)
b=[sum(x[8]-x[10] for x in random.choices(yrs,k=10)) for _ in range(20000)];print('resampled years: Aug > Oct in',round(100*mean(x>0 for x in b)),'%')
f=C+'long.json'
if not os.path.exists(f):
    q=dict(sid='USW00023272',sdate='1946-01-01',edate='2025-12-31',elems='mint')
    open(f,'wb').write(urllib.request.urlopen(urllib.request.Request('https://data.rcc-acis.org/StnData',json.dumps(q).encode(),{'Content-Type':'application/json','User-Agent':'high-low-ride'}),timeout=50).read())
L=[((dt.date.fromisoformat(a)-dt.timedelta(1)),int(t)) for a,t in json.load(open(f))['data'] if t.lstrip('-').isdigit()]
print('nights with low >=60 per year, temperature only')
for a in range(1946,2026,10):
    X=[(d,t) for d,t in L if a<=d.year<a+10];print(a,a+9,{m:round(sum(d.month==m and t>=60 for d,t in X)/10,1) for m in(7,8,9,10)})
print('\nEvery August ride night: low, high, humidity, Crissy gust, ceiling SFO/OAK 8-11, overnight')
for n in R:
    if n['m']==8:print(n['d'],n['low'],n['hi'],round(n['rh']),round(n['cg']),round(n['sfo']),round(n['oak']),round(n['sfoN']),round(n['oakN']))
print('Oct');[print(n['d'],n['low'],n['hi'],round(n['rh']),round(n['cg']),round(n['oak']),round(n['oakN'])) for n in R if n['m']==10]
