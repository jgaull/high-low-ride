# Downloads the weather records the other scripts need into stations/cache. Files already there are kept.
import os,json,time,gzip,urllib.request,urllib.parse,concurrent.futures as cf
C=os.path.join(os.path.dirname(os.path.abspath(__file__)),'cache/');os.makedirs(C,exist_ok=True)
def grab(name,url,t=110,data=None,hdr={}):
    f=C+name
    if os.path.exists(f):return name,'cached'
    for i in range(3):
        try:
            b=urllib.request.urlopen(urllib.request.Request(url,data,{'User-Agent':'high-low-ride',**hdr}),timeout=t).read()
            open(f+'.tmp','wb').write(b);os.replace(f+'.tmp',f);return name,len(b)
        except Exception as e:err=repr(e);time.sleep(8)
    return name,err
def iem():
    r=[]
    for s in('SFO','OAK'):
        q=[('station',s),('sts','2016-01-01T00:00Z'),('ets','2026-01-02T00:00Z'),('tz','America/Los_Angeles'),('format','onlycomma'),('missing','empty'),('trace','0.0001'),('report_type','3')]+[('data',d) for d in('tmpf','dwpf','sknt','gust','vsby','skyc1','skyl1','skyc2','skyl2','skyc3','skyl3')]
        r.append(grab(f'asos_{s}.csv','https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?'+urllib.parse.urlencode(q),200));time.sleep(3)
    return r
def ndbc():return [grab(f'ftpc1_{y}.gz',f'https://www.ndbc.noaa.gov/data/historical/stdmet/ftpc1h{y}.txt.gz') for y in range(2016,2026)]
def om():
    q=dict(latitude=37.7694,longitude=-122.4330,start_date='2016-01-01',end_date='2025-12-31',hourly='temperature_2m,apparent_temperature,relative_humidity_2m,cloud_cover,cloud_cover_low,wind_speed_10m,wind_gusts_10m',temperature_unit='fahrenheit',wind_speed_unit='mph',timezone='America/Los_Angeles')
    r=[grab('sky.json','https://archive-api.open-meteo.com/v1/archive?'+urllib.parse.urlencode(q))]
    q=dict(latitude=37.7694,longitude=-122.4334,start_date='2016-01-01',end_date='2025-12-31',hourly='wind_speed_10m,wind_gusts_10m,precipitation',wind_speed_unit='mph',precipitation_unit='inch',timezone='America/Los_Angeles')
    r.append(grab('arch.json','https://archive-api.open-meteo.com/v1/archive?'+urllib.parse.urlencode(q)))
    q.update(start_date='2018-01-01',hourly='wind_speed_10m,precipitation',models='gfs_hrrr')
    r.append(grab('hrrr.json','https://historical-forecast-api.open-meteo.com/v1/forecast?'+urllib.parse.urlencode(q)))
    return r
def acis():
    b=dict(sid='USW00023272',sdate='2016-01-01',edate='2025-12-31',elems='maxt,mint,pcpn')
    return [grab('sfmax.json','https://data.rcc-acis.org/StnData',60,json.dumps(b).encode(),{'Content-Type':'application/json'})]
with cf.ThreadPoolExecutor(4) as ex:
    for f in cf.as_completed([ex.submit(g) for g in(iem,ndbc,om,acis)]):print(f.result(),flush=True)
