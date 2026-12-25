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

## Regional postcards

Each postcard includes two or three original, stylized pixel-art interpretations of real
landmarks; the detailed 16:9 pixel-art illustrations are original generated artwork,
packaged as local WebP assets and rendered on canvas. A procedural fallback is
available if an asset cannot be decoded.
They are not photographs, not navigational maps and not copied from the sources.
Reference facts were checked against the following institutional tourism, park,
museum and heritage websites:

- Mazovia: [Warsaw tourism](https://go2warsaw.pl/en/one-day-in-warsaw/), [Old Town](https://go2warsaw.pl/en/old-town/).
- Podhale and Tatras: [Tatra National Park](https://tpn.gov.pl/tatra-national-park).
- Pomerania and Hel: [National Maritime Museum](https://nmm.pl/dar-pomorza/), [Pomorskie Travel](https://pomorskie.travel/obiekt/latarnia-morska-hel/).
- Masuria: [Polish tourism board: Warmia and Mazury](https://www.polska.travel/warminsko-mazurskie/), [Boyen Fortress](https://www.polska.travel/swieto-twierdzy-boyen-operacja-boyen-2025/).
- Podlasie: [UNESCO Białowieża](https://whc.unesco.org/en/list/33/), [Podlaskie Travel](https://podlaskie.travel/odkryj/dziedzictwo-kulturowe/swiat-jak-z-bajki-kraina-otwartych-okiennic).
- Greater Poland: [City of Poznań](https://kultura.poznan.pl/mim/kultura/news/historia%2Cc%2C8/kiedy-koziolki-wrocily-do-domu%2C283055.html), [Gniezno](https://www.gniezno.eu/atrakcje/atrakcja/846/), [Wolsztyn depot history](https://parowozowniawolsztyn.pl/?page_id=2201), [Wielkopolska regional government: historic roundhouse and turntable](https://www.umww.pl/artykul/instytucja-kultury-parowozownia-wolsztyn-pod-para), [Wolsztyn depot: Pt47-65 technical history](https://parowozowniawolsztyn.pl/wp-content/uploads/2024/10/ebook.pdf#page=14).
- Lower Silesia: [Wrocław tourism](https://visitwroclaw.eu/atrakcje/rynek-i-ratusz/), [Railway Museum](https://muzeumkolejnictwa.pl/).
- Upper Silesia: [City of Katowice](https://katowice.eu/Strony/Nikiszowiec.aspx), [Silesian Museum](https://muzeumslaskie.pl/zaplanuj-wizyte/).
- Bieszczady: [National Park](https://bdpn.gov.pl/), [Podkarpackie tourism](https://podkarpackie.travel/produkt/bieszczadzka-kolejka-lesna).
- West Pomerania: [Wolin National Park](https://wopn.gov.pl/bip), [Świnoujście museum](https://muzeum.swinoujscie.pl/).
- Lesser Poland: [Wawel Royal Castle](https://wawel.krakow.pl/o-muzeum), [UNESCO Wieliczka](https://whc.unesco.org/en/list/32/).
- London: [Big Ben](https://www.visitlondon.com/things-to-do/sightseeing/london-attraction/big-ben), [London tourism bridges](https://www.visitlondon.com/things-to-do/sightseeing/london-attraction/bridge).
- Highlands: [VisitScotland Fort William](https://www.visitscotland.com/places-to-go/fort-william), [rail tours](https://www.visitscotland.com/planning/travel-in-scotland/train/tours).
- Liverpool: [VisitLiverpool waterfront](https://www.visitliverpool.com/explore/liverpool-city-centre/waterfront/).
- Chicago: [Choose Chicago Loop](https://www.choosechicago.com/neighborhoods/loop/).
- Colorado: [Denver Union Station](https://www.denverunionstation.com/about/our-history/), [Red Rocks architecture](https://www.redrocksonline.com/our-story/architecture/).
- Seattle: [Space Needle](https://www.spaceneedle.com/about/), [Pike Place Market](https://www.pikeplacemarket.org/about-pike-place-market/).

The initial region postcard is accessible from the first route selector, and
every unlocked region can be revisited from the map. Newly available regions
appear on victory; revealing earned rewards does not affect campaign progress.
The regional postcard viewer records only local presentation history; it is
not part of the campaign save, sync or award calculation.
