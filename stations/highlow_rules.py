# Today's high plus tomorrow's low: which pairs favor Sep/Oct over Aug? Rain <=30 always applied.
from fog import *
M=(6,7,8,9,10,11,12,1,2,3,4,5)
B=[n for n in N if n['pop'] is not None and n['pop']<=30 and n['hi'] is not None and n['w'] is not None]
print('nights usable',len(B),'missing high',sum(n['hi'] is None for n in N),'missing high by month',{m:sum(n['hi'] is None and n['m']==m for n in N) for m in(8,9,10)})
def row(name,f):
    k=[n for n in B if f(n)];c=[sum(n['m']==m for n in k) for m in M];y8=len({n['d'][:4] for n in k if n['m']==8})
    so=(c[3]+c[4])/2;print(f'{name:36}{len(k)/10:5.1f}  '+' '.join(f'{x:3}' for x in c)+f'   SepOct avg/Aug {so/max(c[2],1):4.1f}  temp {mean(n["t"] for n in k):.0f} gust {mean(n["cg"] for n in k if n["cg"]):.0f}')
    return k
print(f"{'':36}/yr   Jun Jul Aug Sep Oct Nov Dec Jan Feb Mar Apr May")
s=lambda n:6<=n['m']<=11
for W in(15,12):
    print('--- wind',W)
    row('today: low 60/56',lambda n:n['w']<=W and n['low']>=bar(n['m']))
    for lo in(56,57,58,59,60):
        for hi in(70,75,78,80,85):row(f'all year: high>={hi} low>={lo}',lambda n:n['w']<=W and n['low']>=lo and n['hi']>=hi)
    for t in(130,134,136,138,140):row(f'high+low >= {t}, low>=56',lambda n:n['w']<=W and n['low']>=56 and n['hi']+n['low']>=t)
    for hi,lo,wl in((75,58,56),(78,58,56),(80,58,56),(75,60,56)):row(f'sum/fall {hi}/{lo}, win/spr low {wl}',lambda n:n['w']<=W and (n['hi']>=hi and n['low']>=lo if s(n) else n['low']>=wl))
print('by year Aug/Sep/Oct')
for nm,f in(('today',lambda n:n['w']<=15 and n['low']>=bar(n['m'])),('75/58 w12',lambda n:n['w']<=12 and n['low']>=58 and n['hi']>=75),('80/58 w12',lambda n:n['w']<=12 and n['low']>=58 and n['hi']>=80),('80/56 w12',lambda n:n['w']<=12 and n['low']>=56 and n['hi']>=80)):
    print(nm,{m:[sum(n['m']==m and n['d'][:4]==str(y) for n in B if f(n)) for y in range(2016,2026)] for m in(8,9,10)},'total/yr',[sum(n['d'][:4]==str(y) for n in B if f(n)) for y in range(2016,2026)])
