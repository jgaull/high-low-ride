# Fog + wind + low from saved data: (a) archived GFS MOS forecasts for SFO, issued before 8 a.m.; (b) reanalysis low cloud at Duboce Park.
from fog import *
Z=ZoneInfo('UTC');F=collections.defaultdict(dict)
for y in range(2016,2026):
    for r in csv.DictReader(open(f'{C}mos{y}.csv')):
        a=dt.datetime.fromisoformat(r['runtime'])
        if a.hour!=6 or not r['cig']:continue
        t=dt.datetime.fromisoformat(r['ftime']).replace(tzinfo=Z).astimezone(PT);d=a.date().isoformat()
        off=(t.date()-a.date()).days*24+t.hour
        F[d][off]=(int(r['cig']),r['cld'],float(r['wsp'] or 0)*1.15078)
CV=dict(CL=0,FW=20,SC=45,BK=75,OV=100)
for n in N:
    f=F.get(n['d'],{});eve=[v for h,v in f.items() if 19<=h<=23];nite=[v for h,v in f.items() if 19<=h<=31]
    n['mE']=any(v[0]<=5 and v[1] in('BK','OV') for v in eve) if eve else None   # category 5 or lower: ceiling under 3,000 ft
    n['mN']=any(v[0]<=5 and v[1] in('BK','OV') for v in nite) if nite else None
    n['mC']=mean(CV[v[1]] for v in eve) if eve else None
    lc=lambda ds:mean(om[d][h]['cloud_cover_low'] for d,h in ds if d in om and h in om[d])
    d=n['d'];nx=(dt.date.fromisoformat(d)+dt.timedelta(1)).isoformat()
    n['e_eve']=n['cl'];n['e_day']=lc([(d,h) for h in range(10,19)]);n['e_pm']=lc([(d,h) for h in range(14,23)])
    n['e_nite']=lc([(d,h) for h in range(20,24)]+[(nx,h) for h in range(7)]) if nx in om else None
X=[n for n in N if 6<=n['m']<=11 and n['pop'] is not None and n['pop']<=30 and None not in(n['mE'],n['mN'],n['e_nite'],n['w'])]
RULES={'none':lambda n:1,'MOS forecast: no low ceiling evening':lambda n:not n['mE'],'MOS forecast: no low ceiling overnight':lambda n:not n['mN'],'MOS forecast: evening mostly clear':lambda n:n['mC']<=45}
for k,l in(('e_eve','evening'),('e_day','daytime 10-7'),('e_pm','2-11 pm'),('e_nite','overnight')):
    for v in(10,20,30,40,50):RULES[f'low cloud {l} <= {v}%']=lambda n,k=k,v=v:n[k]<=v
if __name__=='__main__':
    print('usable nights',len(X),'of',sum(6<=n['m']<=11 for n in N),'MOS samples/evening',collections.Counter(sum(19<=h<=23 for h in F[n['d']]) for n in X))
    print('share foggy by month',{m:[round(100*mean(n[k] for n in X if n['m']==m)) for k in('mE','mN')]+[round(mean(n[k] for n in X if n['m']==m)) for k in('e_eve','e_day','e_pm','e_nite')] for m in(6,7,8,9,10,11)})
    O=[]
    for t in(56,57,58,59,60):
        for W in(8,10,12,15):
            for k,f in RULES.items():
                q=[n for n in X if n['low']>=t and n['w']<=W and f(n)];c=[sum(n['m']==m for n in q) for m in(6,7,8,9,10,11)];O.append((t,W,k,c,(c[3]+c[4])/2/max(c[2],1),10-len({n['d'][:4] for n in q})))
    p=lambda r:print(f'low {r[0]} wind {r[1]:<2} {r[2]:40}{sum(r[3])/10:5.1f}  '+' '.join(f'{x:3}' for x in r[3])+f'  r{r[4]:.1f} empty yrs {r[5]}')
    print('low 60 / 58, wind 12 and 10, all fog rules');[p(r) for r in O if r[0] in(58,60) and r[1] in(10,12)]
    print('BEST with 8-15 a year');[p(r) for r in sorted([r for r in O if 80<=sum(r[3])<=150],key=lambda r:-r[4])[:25]]
