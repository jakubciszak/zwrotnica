# Regional geography and education

Switchyard / Zwrotnica uses original pixel scenery and offline simplified
cartographic outlines. These are **educational schematics, not navigation**:
puzzle layouts, gates, bridges, stations and travel distances in gameplay are
fictional. Real corridor names and approximate geographic anchors provide an
educational setting. We do not present any generated puzzle as an actual
scheduled train service, nor represent rail infrastructure as complete or live.

## Map data and reproducibility

* Natural Earth, **1:10m Admin 0 Countries**, public domain:
  [terms of use](https://www.naturalearthdata.com/about/terms-of-use/),
  [dataset](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_0_countries.geojson).
  Data fetched 23 December 2026, resource SHA-256 recorded below.
* The Python standard-library generator projects the coordinates to an
  equirectangular view (Poland and Great Britain), or Albers equal-area
  (contiguous United States). Geometry is simplified in screen coordinates
  at 0.16 px for Poland and 0.3 px elsewhere. Great Britain excludes Northern
  Ireland; US view excludes Alaska and Hawaii. The Hel coastline comes
  directly from the source land polygon, with a magnified view using the
  same outline. Rysy is a geographical landmark, never a railway station.
* Generate the JSON offline after downloading the source:
  `python docs/project-campaign-maps.py ne_10m_admin_0_countries.geojson`.
  Embed it as the `internationalCountryMaps` object in `country-map.js`.
* Game corridor lines are hand-authored schematic paths between approximate
  coordinates of named stations along real railway corridors, not copied from
  proprietary cartographic designs. Marker offsets help prevent overlap;
  leaders connect the offset marker to the actual geographic anchor.
* No external requests or location access are necessary for the map.

## Railway and local heritage references

- [PKP PLK map portal and nationwide railway maps](https://www.plk-sa.pl/nasze-otoczenie/mapy/)
  - backbone for all mainland corridor selections, not reproduced as map tiles.
- [POLREGIO regional timetables](https://polregio.pl/pl/rozklad-jazdy-i-mapa-polaczen/rozklad-jazdy/) -
  verifies the named regional railway corridors, including Zakopane,
  Wieliczka, Hel, Białystok/Hajnówka, and other routes. Maps are not timetables.
- [POLREGIO: Giżycko–Ełk restored](https://polregio.pl/pl/dla-podroznych/informacje/pierwszy-przejazd-na-trasie-gizycko-elk/)
  and [Białystok regional services](https://polregio.pl/pl/dla-podroznych/informacje/bialystok-7-grudnia-2026-r-nowy-rozklad-jazdy-pociagow-polregio-na-podlasiu/).
- [POLREGIO: trips including Sanok, Zagórz and Ustrzyki Dolne](https://polregio.pl/pl/dla-podroznych/informacje/z-polregio-na-ferie-zimowe/).
- [Koleje Dolnośląskie timetable](https://kolejedolnoslaskie.pl/rozklad-jazdy/)
  and [Jaworzyna Śląska railway museum](https://muzeumkolejnictwa.pl/).
- [Tatra National Park](https://tpn.gov.pl/tatra-national-park) confirms Rysy
  as Poland's high point (2499 m).
- [Gniezno city history](https://www.gniezno.eu/cms/20274/historia).
- UNESCO: [Historic Centre of Warsaw](https://whc.unesco.org/en/list/30/),
  [Białowieża Forest](https://whc.unesco.org/en/list/33/),
  [Wieliczka and Bochnia Royal Salt Mines](https://whc.unesco.org/en/list/32/).
- [Bieszczady National Park](https://bdpn.gov.pl/) and
  [Wolin National Park](https://wopn.gov.pl/) provide additional context.

Natural Earth source SHA-256: `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255`.
