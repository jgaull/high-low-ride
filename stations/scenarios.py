# Average rides per month under different low limits. Wind stays 8 mph Jun-Nov, 12 mph Dec-May; rain <=30%.
from fog import *
S={'58/56':lambda m:58 if 6<=m<=11 else 56,'58':lambda m:58,'60':lambda m:60}
B=[n for n in N if n['pop'] is not None and n['pop']<=30 and n['w'] is not None and n['w']<=(8 if 6<=n['m']<=11 else 12)]
k={s:[n for n in B if n['low']>=f(n['m'])] for s,f in S.items()}
for m in range(1,13):print(m,{s:sum(n['m']==m for n in v)/10 for s,v in k.items()})
print('total',{s:len(v)/10 for s,v in k.items()});print('by year',{s:[sum(n['d'][:4]==str(y) for n in v) for y in range(2016,2026)] for s,v in k.items()})
print('nights with no rain forecast on file',{m:sum(n['pop'] is None for n in N if n['m']==m) for m in range(1,13)})
print('58 all year, Dec-May, wind <=8 instead of 12:',sum(n['low']>=58 and n['w']<=8 and not 6<=n['m']<=11 for n in B)/10,'vs',sum(n['low']>=58 and not 6<=n['m']<=11 for n in B)/10)
