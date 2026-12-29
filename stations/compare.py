# Average rides per month for (low, wind) pairs, year-round; rain <=30%.
from fog import *
P=[(58,8),(59,8),(58,10),(59,10)]
k={p:[n for n in N if n['pop'] is not None and n['pop']<=30 and n['w'] is not None and n['low']>=p[0] and n['w']<=p[1]] for p in P}
for m in range(1,13):print(m,{p:sum(n['m']==m for n in v)/10 for p,v in k.items()})
for p,v in k.items():print(p,'total',len(v)/10,'by year',[sum(n['d'][:4]==str(y) for n in v) for y in range(2016,2026)])
a,b=({n['d'] for n in k[p]} for p in((58,8),(59,10)));print('shared',len(a&b),'lost',len(a-b),'gained',len(b-a))
