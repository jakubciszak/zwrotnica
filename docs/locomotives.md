# Real locomotive collection / Kolekcja lokomotyw

All sprites are original, hand-coded pixel art interpretations. They are intentionally stylised and not scale drawings or exact liveries. The date on each card identifies a production period or the historical milestone described on the card. The museum/operator/regulator/manufacturer references below support archival dates and distinguishing facts. No photos, logos or copied artwork are embedded in the game.

| Model | Historic date / data historyczna | Unlock / odblokowanie | Source |
| --- | --- | --- | --- |
| Pt47 | 1948–1951 | Complete 1 route | [Chabówka museum](https://www.parowozy.pl/ekspozycja/lokomotywy-parowe/pt47/) |
| Ty2 / BR52 | BR52 from 1942, Polish post-war service | Complete 3 routes | [Chabówka museum](https://www.parowozy.pl/ekspozycja/lokomotywy-parowe/ty2/) |
| Ol49 | 1951–1955 | Earn 8 stars | [Chabówka museum](https://www.parowozy.pl/ekspozycja/lokomotywy-parowe/ol49/) |
| SM42 | Series from 1965 | Complete 6 routes | [Stacja Muzeum, p. 114](https://stacjamuzeum.pl/wp-content/uploads/2020/06/Dzieje-Muzeum.pdf#page=114) |
| EU07 | Series from 1965 | Earn 16 stars | [Chabówka museum](https://www.parowozy.pl/ekspozycja/elektryczne/eu07/) |
| ET22 | 1969 prototypes | Complete 10 routes | [Stacja Muzeum](https://stacjamuzeum.pl/wp-content/uploads/2020/06/Dzieje-Muzeum.pdf#page=114), [Biblioteka Nauki](https://bibliotekanauki.pl/articles/34582072.pdf#page=2) |
| SP45 / SU45 | SP45 from 1970; SU45 later conversion | Earn 24 stars | [UTK, vehicles](https://utk.gov.pl/download/1/98029/UTKTOMIIIPojazdykolejowe.pdf#page=33) |
| E6ACT Dragon | 2012 certification | Complete 16 routes | [NEWAG prospectus](https://www.newag.pl/wp-content/uploads/2025/01/prospekt_emisyjny_NEWAG_SA.pdf#page=103) |
| EU160 Griffin (E4DCU) | 2020 approval for service | Complete all 24 routes | [NEWAG](https://www.newag.pl/dopuszczenie-dla-lokomotywy-elektrycznej-typu-e4dcu-griffin/) |

Unlock conditions derive from completed campaign boards and their best star ratings, not repeat farming or purchases. Existing valid saved progress earns all corresponding rewards. Locomotives are purely cosmetic: no model affects scoring, speed, physics or replay validation. Legacy liveries and achievements remain available.

## International collection (0.4.0)

The original eight British and eight American models are documented in
`international-locomotives.js`. Each includes a Polish and English description
and source from a museum, operator or manufacturer. Historic dates can refer
to a specific engine, a first service or another documented milestone.
The original pixel art is generated locally by `international-locomotive-art.js`.
All models are cosmetic rewards for campaign achievements.

## Freight expansion (0.7)

Three additional engines for each country bring the collection to 34 models.
They are earned by finishing 12, 18 and 22 routes respectively in their own
country. This is additive: no previous rewards or save IDs have been changed,
and existing progress also counts for these rewards. Purchases or currency
are not needed to unlock a locomotive.

| Country | Model | Date / milestone | Routes | Primary reference |
| --- | --- | --- | ---: | --- |
| PL | Ty51 | 1953–57 production | 12 | [Stacja Muzeum](https://stacjamuzeum.pl/tabor/lokomotywa-parowa-ty51-228-2/), [museum catalogue p. 115](https://stacjamuzeum.pl/wp-content/uploads/2020/06/Dzieje-Muzeum.pdf#page=115) |
| PL | ET21 / 3E | 1957–71 production | 18 | [Stacja Muzeum](https://stacjamuzeum.pl/tabor/lokomotywa-elektryczna-et21-66/) |
| PL | ST44 Gagarin | Purchased 1965 onward | 22 | [Stacja Muzeum](https://stacjamuzeum.pl/tabor/lokomotywa-spalinowa-st44-001/) |
| GB | LMS Stanier 8F | Introduced 1935 | 12 | [Severn Valley Railway](https://svr.co.uk/locomotive/lms-stanier-8f-48773/) |
| GB | BR Class 92 | Operator dates class to 1993 | 18 | [GB Railfreight](https://www.gbrailfreight.com/locomotives/) |
| GB | Stadler Class 99 | Unveiled 2024 | 22 | [Stadler technical sheet](https://www.stadlerrail.com/api/docs/x/c52016d4e5/lc99_beacon0924_en.pdf) |
| US | Union Pacific 428 Consolidation | Built 1901 | 12 | [Illinois Railway Museum](https://www.irm.org/player/up428/) |
| US | Illinois Terminal 1565 | Built 1910 | 18 | [Illinois Railway Museum](https://www.irm.org/player/it1565/) |
| US | GE ET44AC Tier 4 | First delivery 2015 | 22 | [Wabtec specifications](https://www.wabteccorp.com/locomotive/heavy-haul-locomotives/et44ac-locomotive), [timeline and model specs](https://www.wabteccorp.com/media/3641/download?inline=#page=2) |

For this expansion, missing technical figures are deliberately displayed as
unconfirmed, and acceleration and hauling capability are not guessed.
Ty51's design train mass is not a universal maximum. The Class 92 speed is
the operator's published 90 mph rounded to 145 km/h; the UP 428 tractive effort
of 39,450 lbf converts to approximately 175.5 kN. The ET44AC manufacturer
specification gives 120 km/h and 890 kN starting effort.
