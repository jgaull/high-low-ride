# Plain monthly averages for Aug, Sep, Oct, 2016-2025.
from fog import *
rows=json.load(open(C+'sfmax.json'))['data'];num=lambda x:0.0 if x=='T' else float(x) if x.replace('.','',1).lstrip('-').isdigit() else None
W=collections.defaultdict(list);WE=collections.defaultdict(list)
for y in range(2016,2026):
    for l in gzip.open(f'{C}ftpc1_{y}.gz','rt'):
        if l[0]=='#':continue
        v=l.split();t=dt.datetime(*map(int,v[:5]),tzinfo=dt.timezone.utc).astimezone(PT)
        if float(v[6])<99:
            W[t.month].append(float(v[6])*2.23694)
            if t.hour in EV:WE[t.month].append(float(v[6])*2.23694)
for m in(8,9,10):
    r=[x for x in rows if int(x[0][5:7])==m];g=lambda i:[num(x[i]) for x in r if num(x[i]) is not None];p=g(3)
    s=[x for d in om for h,x in om[d].items() if int(d[5:7])==m];e=[x for d in om for h,x in om[d].items() if int(d[5:7])==m and h in EV]
    def ap(S,hs):
        o=[(c,v) for d in S if d[5:7]==f'{m:02}' and d[:4] in map(str,range(2016,2026)) for h,c,v,_ in S[d] if h in hs]
        return [round(100*mean(c<=2000 for c,_ in o)),round(100*mean(v<=.5 for _,v in o),1)]
    print(m,dict(high=round(mean(g(1)),1),low=round(mean(g(2)),1),n=(len(g(1)),len(g(2)),len(p)),rain_month=round(mean(p)*31 if m!=9 else mean(p)*30,2),wetdays=round(sum(x>=.01 for x in p)/len(p)*(30 if m==9 else 31),1),
     wind_day=round(mean(W[m]),1),wind_eve=round(mean(WE[m]),1),cloud_day=round(mean(x['cloud_cover'] for x in s)),cloud_eve=round(mean(x['cloud_cover'] for x in e)),low_day=round(mean(x['cloud_cover_low'] for x in s)),
     sfo_all=ap(SF,range(24)),oak_all=ap(OK,range(24)),sfo_eve=ap(SF,EV),oak_eve=ap(OK,EV)))
