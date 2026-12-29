# Two warm nights in a row: does it favor Sep/Oct over Aug? Summer and fall only; rain <=30 always applied.
from fog import *
L={n['d']:n['low'] for n in N};sh=lambda d,k:(dt.date.fromisoformat(d)+dt.timedelta(k)).isoformat()
B=[n for n in N if 6<=n['m']<=11 and n['pop'] is not None and n['pop']<=30 and n['w'] is not None]
def row(name,f):
    k=[n for n in B if f(n)];c=[sum(n['m']==m for n in k) for m in(6,7,8,9,10,11)]
    print(f'{name:44}{len(k)/10:5.1f}  '+' '.join(f'{x:3}' for x in c)+f"   SepOct avg/Aug {(c[3]+c[4])/2/max(c[2],1):.1f}  years with none {10-len({n['d'][:4] for n in k})}")
print(' '*44+' /yr  Jun Jul Aug Sep Oct Nov')
for W in(12,15):
    print('wind',W)
    row('current 78 day / 56 low',lambda n:n['w']<=W and n['low']>=56 and (n['hi'] or 0)>=78)
    for t in(56,57,58,59,60,61,62):
        one=lambda n:n['w']<=W and n['low']>=t
        row(f'{t}: one night',one)
        row(f'{t}: last night and tonight',lambda n:one(n) and L.get(sh(n['d'],-1),0)>=t)
        row(f'{t}: tonight and tomorrow night',lambda n:one(n) and L.get(sh(n['d'],1),0)>=t)
        row(f'{t}: either night of a pair',lambda n:one(n) and max(L.get(sh(n['d'],1),0),L.get(sh(n['d'],-1),0))>=t)
    row('60: first pair night only (one per spell)',lambda n:n['w']<=W and n['low']>=60 and L.get(sh(n['d'],-1),0)>=60 and L.get(sh(n['d'],-2),0)<60)
print('share of >=60 lows whose previous night was also >=60',{m:round(100*mean(L.get(sh(n['d'],-1),0)>=60 for n in N if n['m']==m and n['low']>=60)) for m in(8,9,10)})
