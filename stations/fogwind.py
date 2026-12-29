# Fog + wind + low, using Open-Meteo's archive of the same NOAA model (GFS/HRRR) that its live forecast serves.
from fog import *
import urllib.request,concurrent.futures as cf2,time
def get(y):
    f=f'{C}gfs{y}.json'
    if not os.path.exists(f):
        u=f'https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=37.7694&longitude=-122.4334&timezone=America/Los_Angeles&wind_speed_unit=mph&temperature_unit=fahrenheit&hourly=cloud_cover,cloud_cover_low,wind_speed_10m&start_date={y}-06-01&end_date={y}-12-01&models=gfs_seamless'
        for i in range(3):
            try:b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'high-low-ride'}),timeout=60).read();open(f,'wb').write(b);print(y,len(b),flush=True);time.sleep(1);break
            except Exception as e:print(y,e);time.sleep(6)
    return json.load(open(f))['hourly']
G=collections.defaultdict(dict)
with cf2.ThreadPoolExecutor(1) as ex:
    for h in ex.map(get,range(2018,2026)):
        for i,t in enumerate(h['time']):
            if h['cloud_cover_low'][i] is not None and h['wind_speed_10m'][i] is not None:G[t[:10]][int(t[11:13])]=(h['cloud_cover_low'][i],h['wind_speed_10m'][i],h['cloud_cover'][i])
WINS={'evening 8-11':range(20,23),'afternoon+eve 2-11':range(14,23),'day 10-7':range(10,19),'overnight 8p-7a':None}
def av(S,d,w,j):
    if w is None:
        nx=(dt.date.fromisoformat(d)+dt.timedelta(1)).isoformat();v=[S(d,h,j) for h in range(20,24)]+[S(nx,h,j) for h in range(7)]
    else:v=[S(d,h,j) for h in w]
    return None if any(x is None for x in v) else mean(v)
gs=lambda d,h,j:G[d][h][j] if d in G and h in G[d] else None
es=lambda d,h,j:om[d][h]['cloud_cover_low'] if d in om and h in om[d] else None
for n in N:
    for k,w in WINS.items():n['g_'+k]=av(gs,n['d'],w,0);n['e_'+k]=av(es,n['d'],w,0)
    e=[gs(n['d'],h,1) for h in EV];n['gw']=max(e) if None not in e else None
A6=[n for n in N if n['gw'] is not None and all(n['g_'+k] is not None for k in WINS)]
if __name__=='__main__':
    print('nights',len(A6),'from',A6[0]['d'],'by year',dict(collections.Counter(n['d'][:4] for n in A6)))
    print('monthly mean low cloud / wind, forecast model');[print(m,{k:round(mean(n['g_'+k] for n in A6 if n['m']==m)) for k in WINS},'wind',round(mean(n['gw'] for n in A6 if n['m']==m),1)) for m in(6,7,8,9,10,11)]
    # skill against airports: evening low cloud vs an actual ceiling at Oakland or SFO
    for lim in(20,30,40,50,60):
        X=[n for n in A6 if 6<=n['m']<=11 and n['oak'] is not None and n['sfo'] is not None];f=lambda n:n['g_evening 8-11']>lim;o=lambda n:n['oak']+n['sfo']>=67
        a=sum(f(n) and o(n) for n in X);b=sum(f(n) and not o(n) for n in X);c=sum(not f(n) and o(n) for n in X);print('limit',lim,'foggy caught',round(100*a/(a+c)),'% false alarm',round(100*b/(a+b)),'% overall right',round(100*(len(X)-b-c)/len(X)))
    B=[n for n in A6 if 6<=n['m']<=11 and n['pop'] is not None and n['pop']<=30];Y=len({n['d'][:4] for n in B})
    B10=[n for n in N if 6<=n['m']<=11 and n['pop'] is not None and n['pop']<=30]
    def cnt(X,f,y):
        k=[n for n in X if f(n)];return [sum(n['m']==m for n in k)/y for m in(6,7,8,9,10,11)]
    out=[]
    for t in(56,57,58,59,60):
        for W in(7,8,9,10,12,15):
            for k in WINS:
                for F in(10,20,30,40,50,101):
                    if F==101 and k!='evening 8-11':continue
                    c=cnt(B,lambda n:n['low']>=t and n['gw']<=W and n['g_'+k]<=F,Y);e=cnt(B10,lambda n:n['low']>=t and n['w']<=W and n['e_'+k]<=F,10)
                    out.append((t,W,k if F<101 else 'no fog rule',F,c,e))
    p=lambda r:print(f'{r[0]} w{r[1]:<2} {r[2]:19} <={r[3]:<3} | {sum(r[4]):4.1f} '+' '.join(f'{x:4.1f}' for x in r[4])+f' r{(r[4][3]+r[4][4])/2/max(r[4][2],.12):4.1f} | {sum(r[5]):4.1f} '+' '.join(f'{x:4.1f}' for x in r[5])+f' r{(r[5][3]+r[5][4])/2/max(r[5][2],.1):4.1f}')
    print('forecast model 2018+ (total, Jun..Nov, SepOct/Aug) | reanalysis 2016+')
    for r in out:
        if r[2]=='no fog rule' or (r[0]==58 and r[1] in(8,9,10) and r[2]=='evening 8-11'):p(r)
    J=[n for n in A6 if n['w'] is not None];print('same-night wind: reanalysis',round(mean(n['w'] for n in J),1),'forecast model',round(mean(n['gw'] for n in J),1),'agree on <=8:',round(100*mean((n['w']<=8)==(n['gw']<=8) for n in J)),'%')
    print('BEST: 8-14 rides, both sources, ranked by weaker ratio')
    q=lambda e:(e[3]+e[4])/2/max(e[2],.12)
    for r in sorted([r for r in out if 8<=sum(r[4])<=15 and 8<=sum(r[5])<=16],key=lambda r:-min(q(r[4]),q(r[5])))[:22]:p(r)
