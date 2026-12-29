# How we picked the limits

These scripts replay San Francisco's weather from 2016 to 2025 and count the nights that would have been a High Low. We used them to choose the ride's limits and to make the "Average High Lows per month" chart on [highlow.bike](https://highlow.bike). The website itself doesn't run any of this.

A night counts as a High Low when all three are true:

- **Warm:** the next day's low is 58°F or warmer
- **Dry:** the chance of rain is 30% or less
- **Calm:** the wind stays at 8 mph or less from 8 to 11 p.m.

That works out to about 12 nights a year, mostly in September and October. It varies a lot: from 1 in 2018 to 23 in 2025.

## Get the chart's numbers

You need Python 3.11 or newer and nothing else. Run these from the main folder of the repository, not from inside `stations`:

```bash
python3 stations/fog_fetch.py
python3 stations/compare.py
```

The first command downloads the weather records into `stations/cache`. The second downloads the rain forecasts the first time, which takes a few minutes, then prints the results. After that it takes a few seconds.

Each row is a month (1 is January) and each column is a pair of limits, so `(58, 8)` means a 58° low and 8 mph of wind. That column is the one on the website. Below the months are the yearly average and the count for each year from 2016 to 2025.

If a download fails, run the same command again. Files you already have are kept.

## Try your own limits

Change the list near the top of `compare.py`. Each pair is a low in °F and a wind limit in mph:

```python
P=[(58,8),(59,8),(58,10),(59,10)]
```

The 30% rain limit is in the line below it.

## Where the weather comes from

| What | Source |
|---|---|
| Overnight lows | NOAA's downtown San Francisco station, through [ACIS](https://www.rcc-acis.org/) |
| Chance of rain | National Weather Service forecasts for SFO, archived by [Iowa State University](https://mesonet.agron.iastate.edu/) |
| Wind and cloud at Duboce Park | [Open-Meteo](https://open-meteo.com/) historical data, free for non-commercial use |
| Airport cloud and visibility | SFO and Oakland airport reports, from Iowa State University |
| Wind at Crissy Field | [NOAA's National Data Buoy Center](https://www.ndbc.noaa.gov/) |

The downloads aren't in the repository because they add up to about 60 MB.

## Keep in mind

- The lows are what was measured, not what was forecast. The website has to go by the forecast, so real years will differ a little.
- The wind comes from a weather model's record of the past, not from a gauge in the park.
- The rain forecasts are for the airport, issued late the night before.
- Nights with no rain forecast on file aren't counted.

## The other scripts

Run `fog_fetch.py` before any of the first group.

**Testing the rules**

- `study.py`: joins the lows, rain and wind for every night. The scripts below build on it.
- `fog.py`: adds fog, clouds and Crissy Field wind, to see what sets August apart.
- `fog_rules.py`, `fogmos.py`, `fogwind.py`: test fog and wind limits. Fog added little once the wind limit was 8 mph.
- `highlow_rules.py`: tests using the day's high as well as the low.
- `two_nights.py`: tests asking for two warm nights in a row.
- `scenarios.py`: compares different lows for summer and winter.
- `months.py`: plain averages for August, September and October.

**On their own**

- `rule.py`, `seasons.py`: early looks at how rare warm nights are in each season. They need no other downloads.

**Station map**

- `collect.py`, `history.py`, `build.py`, `template.html`: made a map of the city's weather stations. They're here for reference. `build.py` also needs two boundary files that aren't included, and the map itself is left out because it pinpoints home weather stations.

Many of these print results for limits we tried and dropped, so don't expect every number to match the website.
