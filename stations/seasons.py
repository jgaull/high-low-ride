# How rare is a 60F low in fall, and what low is equally rare in other seasons? Downtown SF station.
import json,urllib.request,datetime as dt,collections
b=dict(sid='USW00023272',sdate='1996-01-01',edate='2025-12-31',elems='mint,pcpn')
r=json.load(urllib.request.urlopen(urllib.request.Request('https://data.rcc-acis.org/StnData',json.dumps(b).encode(),{'Content-Type':'application/json'}),timeout=40))['data']
low={};rain={}
for a,t,p in r:
    if t.lstrip('-').isdigit():low[a]=int(t)
    rain[a]=0 if p=='T' else (float(p) if p.replace('.','',1).isdigit() else None)
SE={'Winter':(12,1,2),'Spring':(3,4,5),'Summer':(6,7,8),'Fall':(9,10,11)}
prev=lambda a:(dt.date.fromisoformat(a)-dt.timedelta(1)).isoformat()
def run(y0):
    # each low belongs to the evening before it, when the ride happens
    N=[(prev(a),t,rain.get(prev(a))) for a,t in low.items() if a[:4]>=y0]
    print(f'\n== {y0}-2025, {len(N)} nights')
    fall=[t for d,t,_ in N if int(d[5:7]) in SE['Fall']];f=sum(t>=60 for t in fall)/len(fall)
    print('fall share >=60: %.1f%% (%d of %d)'%(f*100,sum(t>=60 for t in fall),len(fall)))
    def table(name,ms):
        X=[(d,t,p) for d,t,p in N if int(d[5:7]) in ms];v=[t for _,t,_ in X];n=len(v)
        sh={T:sum(t>=T for t in v)/n for T in range(44,68)};best=min(sh,key=lambda T:abs(sh[T]-f))
        q=[(d,p) for d,t,p in X if t>=best];k=[p for _,p in q if p is not None];wet=sum(p>=.01 for p in k)
        yrs=collections.Counter(d[:4] for d,_ in q);days=len(ms)*30.44
        allp=[p for _,_,p in X if p is not None]
        print(f"{name:7} median {sorted(v)[n//2]} >=60 {sh[60]*100:4.1f}% match {best}F",{T:round(sh[T]*100,1) for T in range(best-2,best+3)},f"~{sh[best]*days:.1f}/yr wet {wet}/{len(k)}={wet/len(k)*100:.0f}% (all nights {sum(p>=.01 for p in allp)/len(allp)*100:.0f}%)",'years',[yrs.get(str(y),0) for y in range(2016,2026)] if y0=='2016' else '')
        return best
    B={s:table(s,m) for s,m in SE.items()}
    print('-- months');M=[table(dt.date(2000,m,1).strftime('%b'),(m,)) for m in range(1,13)]
run('2016');run('1996')
