# Rides per year under the low + rain + wind rules, 2016-2025. Downloads are cached in stations/cache.
import time,json,urllib.request,urllib.parse,os,csv,datetime as dt,collections,concurrent.futures as cf
C='stations/cache/';UA={'User-Agent':'high-low-ride'}
def mos(y):
    f=f'{C}mos{y}.csv'
    if not os.path.exists(f):
        q=urllib.parse.urlencode(dict(station='KSFO',model='GFS',sts=f'{y}-01-01T00:00Z',ets=f'{y+1}-01-01T00:00Z',format='csv'))
        for i in range(4):
            try:b=urllib.request.urlopen(urllib.request.Request('https://mesonet.agron.iastate.edu/cgi-bin/request/mos.py?'+q,headers=UA),timeout=50).read();open(f+'.tmp','wb').write(b);os.replace(f+".tmp",f);time.sleep(5);break
            except Exception as e:print("mos",y,e);time.sleep(20)
    out={}
    if os.path.exists(f):
        for r in csv.DictReader(open(f)):
            # the 06Z run is out well before 8 a.m.; the period ending 06Z covers about 4-11 p.m. local that evening
            a=dt.datetime.fromisoformat(r['runtime']);b=dt.datetime.fromisoformat(r['ftime'])
            if a.hour==6 and b-a==dt.timedelta(hours=24) and r['p06']:out[a.date().isoformat()]=float(r['p06'])
    return out
pop={}
with cf.ThreadPoolExecutor(1) as ex:
    for o in ex.map(mos,range(2016,2026)):pop.update(o)
f=C+'sfo.json'
if not os.path.exists(f):
    b=dict(sid='USW00023272',sdate='2016-01-01',edate='2025-12-31',elems='mint,pcpn')
    open(f,'wb').write(urllib.request.urlopen(urllib.request.Request('https://data.rcc-acis.org/StnData',json.dumps(b).encode(),{'Content-Type':'application/json'}),timeout=40).read())
def hours(name):
    j=json.load(open(C+name))['hourly'];d=collections.defaultdict(dict)
    for t,w,p in zip(j['time'],j['wind_speed_10m'],j['precipitation']):
        if w is not None:d[t[:10]][int(t[11:13])]=(w,p or 0)
    return d
A,H=hours('arch.json'),hours('hrrr.json');WIN=(20,21,22)
wind=lambda S,d:max(S[d][h][0] for h in WIN) if all(h in S.get(d,{}) for h in WIN) else None
N=[]
for a,t,_ in json.load(open(f))['data']:
    if t.lstrip('-').isdigit():
        d=(dt.date.fromisoformat(a)-dt.timedelta(1)).isoformat()
        if d>='2016':N.append(dict(d=d,m=int(d[5:7]),low=int(t),pop=pop.get(d),w=wind(A,d),wh=wind(H,d),wet=sum(A[d][h][1] for h in WIN)>=.01))
bar=lambda m:60 if 6<=m<=11 else 56
Q=[n for n in N if n['low']>=bar(n['m'])];yr=len(N)/365.25
print('nights',len(N),'pop known',sum(n['pop'] is not None for n in N),'| warm',len(Q),'pop known',sum(n['pop'] is not None for n in Q),[n['d'] for n in Q if n['pop'] is None][:20])
SE=dict(Winter=(12,1,2),Spring=(3,4,5),Summer=(6,7,8),Fall=(9,10,11))
K=[n for n in Q if n['pop'] is not None];sc=len(Q)/len(K)/yr
def ok(n,P=30,W=15,k='w'):return n['pop']<=P and n[k]<=W
print('warm/yr',round(len(Q)/yr,1),'scale',round(len(Q)/len(K),3))
for s,ms in SE.items():
    X=[n for n in K if n['m'] in ms];print(s,'warm',len(X),'rain out',sum(n['pop']>30 for n in X),'wind out',sum(n['w']>15 for n in X),'both',sum(n['pop']>30 and n['w']>15 for n in X),'ride',sum(map(ok,X)),'per yr',round(sum(map(ok,X))*sc,1),'typical wind',round(sorted(n['w'] for n in X)[len(X)//2],1))
R=[n for n in K if ok(n)];print('RIDES',len(R),'per yr',round(len(R)*sc,1),'months',[sum(n['m']==m for n in R) for m in(6,7,8,9,10,11,12,1,2,3,4,5)],'(Jun..May)','years',{y:sum(n['d'][:4]==str(y) for n in R) for y in range(2016,2026)})
print('all-night share windy >15 by season',{s:round(100*sum(n['w']>15 for n in N if n['m'] in ms)/sum(n['m'] in ms for n in N),1) for s,ms in SE.items()})
print('sensitivity wind (rain 30):',{W:round(sum(ok(n,30,W) for n in K)*sc,1) for W in(8,10,12,15,18,20)},'rain (wind 15):',{P:round(sum(ok(n,P) for n in K)*sc,1) for P in(10,20,30,40,50)})
J=[n for n in K if n['wh'] is not None];print('2018+ warm',len(J),'pass ERA',sum(map(ok,J)),'pass HRRR',sum(ok(n,k='wh') for n in J),'wind out',sum(n['w']>15 for n in J),sum(n['wh']>15 for n in J))
c=[n for n in K if n['pop']>30];print('called for rain',len(c),'actually wet 8-11pm',sum(n['wet'] for n in c),'| kept',len(R),'wet anyway',sum(n['wet'] for n in R),[n['d'] for n in R if n['wet']])
print('windy cuts',[(n['d'],round(n['w'],1),n['wh']) for n in K if n['w']>15])
