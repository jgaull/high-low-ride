# Rides per month and year under the seasonal rule, from the downtown station's lows, 2016-2025.
import json,urllib.request,datetime as dt,collections
b=dict(sid='USW00023272',sdate='2016-01-01',edate='2025-12-31',elems='mint,pcpn')
r=json.load(urllib.request.urlopen(urllib.request.Request('https://data.rcc-acis.org/StnData',json.dumps(b).encode(),{'Content-Type':'application/json'}),timeout=40))['data']
rain={a:p for a,_,p in r};M=collections.Counter();Y=collections.Counter();n=0;S=collections.Counter();W=collections.Counter();D=collections.Counter()
for a,t,_ in r:
    if not t.lstrip('-').isdigit():continue
    n+=1;e=dt.date.fromisoformat(a)-dt.timedelta(1);m=e.month # ride is the evening before
    s={12:'Winter',1:'Winter',2:'Winter',3:'Spring',4:'Spring',5:'Spring',6:'Summer',7:'Summer',8:'Summer'}.get(m,'Fall');D[s]+=1
    if int(t)>=(60 if 6<=m<=11 else 56):
        M[m]+=1;Y[a[:4]]+=1;S[s]+=1
        p=rain.get(e.isoformat());W[s]+=p not in(None,'T','M') and float(p)>0
print(n,'nights; rides',sum(M.values()),'per year',round(sum(M.values())/n*365.25,1))
print('months',[M[m] for m in(12,1,2,3,4,5,6,7,8,9,10,11)],'(Dec..Nov)');print('years',dict(sorted(Y.items())))
for s in S:print(s,S[s],f'{S[s]/D[s]*100:.1f}%','rainy ride days',W[s])
