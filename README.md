# Zwrotnica / Switchyard

[Zagraj w przeglądarce](https://jakubciszak.github.io/zwrotnica/)

Połącz tory, zanim ruszy parowóz. Pierwszy obrót uruchamia zegar. Przycisk **Odjazd** pozwala ruszyć wcześniej. Tory możesz obracać przed pociągiem oraz za nim, gdy cały skład zjedzie z pola. Uważaj na kolejny pociąg, jeśli jedzie tą samą trasą.

Gra losuje układ przy wejściu na poziom. **Strzałka** powtarza tę samą trasę, a **kostka** losuje nową na tym samym etapie. Generator wyznacza przejezdne trasy do wszystkich stacji, dodaje bocznice i obraca tory. Limit na trzy gwiazdki uwzględnia przełączanie rozjazdów między pociągami.

## Punkty i objazdy

Kliknij pasek punktów, aby wstrzymać grę i wyświetlić cele bieżącej trasy.

- Każdy pociąg zdobywa **10 pkt za nowe pole**. Dwa pociągi na tym samym polu zdobędą razem 20 pkt. Dodatkowe okrążenia tym samym pociągiem nie dają punktów za odwiedzone pola.
- Od poziomu 5 masz wybór między skrótem a dłuższą trasą. Aby wybrać objazd, przestaw żółty rozjazd wjazdowy i wyjazdowy. Podpowiedź uwzględnia wybrany wjazd. Po przejechaniu środkowego pola objazdu limit na trzy gwiazdki rośnie o dwa ruchy.
- Od poziomu 7 przejazd wskazanego składu przez stację ze złotą gwiazdą daje **150 pkt**. Od poziomu 14 otwarcie mostu daje **100 pkt**. Obie premie można otrzymać raz na próbę.
- Wynik zapisuje się po dotarciu wszystkich składów do stacji. Gra przechowuje najlepszy wynik każdego poziomu niezależnie od gwiazdek.

## Poziom trudności

Przycisk z nazwą trybu otwiera wybór trudności. Zmiana rozpoczyna tę samą planszę od początku. Gra pamięta wybór w przeglądarce.

Każdy kolejny etap daje więcej czasu od pierwszego ruchu do odjazdu. W trybie normalnym zyskujesz po 2 sekundy na etap i dodatkowo po 4 sekundy na poziomach 8, 14 i 17, gdy dochodzi drugi pociąg, trzeci pociąg lub pierwsza pętla. W trybie łatwym odliczanie trwa o 50% dłużej, a w trudnym o 40% krócej. Gra zaokrągla czas do pełnych sekund.

| Tryb | Czas na poziomie 1 | Czas na poziomie 20 | Prędkość względem normalnej | Odstęp między odjazdami |
| --- | --- | --- | --- | --- |
| Łatwy | 45 s | 120 s | 75% | 125% |
| Normalny | 30 s | 80 s | 100% | 100% |
| Trudny | 18 s | 48 s | 135% | 85% |

## Klasyka: 20 losowanych poziomów

Każdy poziom dodaje jeden rząd albo jedną kolumnę. Pierwsza plansza ma 28 pól, ostatnia 200. W pionie gra obraca całą planszę.

| Poziomy | Rozmiar planszy | Co się zmienia |
| --- | --- | --- |
| 1-4 | 7 × 4 do 9 × 5 | Poprowadź jeden pociąg do stacji. |
| 5-7 | 10 × 5 do 11 × 6 | Wybierz skrót lub objazd. Na poziomie 7 pojawia się stacja premiowa. |
| 8-13 | 12 × 6 do 15 × 8 | Pociągi A i B jadą do stacji o tych samych literach. Zmień ustawienie rozjazdu, kiedy zwolni go pierwszy skład. |
| 14-20 | 16 × 8 do 20 × 10 | Dochodzi skład C. Otwórz most, zanim dojedzie do niego pociąg. |

## Mosty i pętle

Na poziomach 14-16 i 18 skieruj skład A przez klucz, korzystając z dwóch turkusowych rozjazdów. Dzięki temu C będzie mógł przejechać przez most.

Na poziomach 17, 19 i 20 skład B musi wrócić z kluczem na te same tory. Na pierwszym turkusowym rozjeździe jedź prosto, na drugim skręć w pętlę. Kiedy B zwolni oba pola, przestaw pierwszy rozjazd na powrót z pętli, a drugi na wprost do otwartego mostu. Na głównej linii po przejeździe B przywróć ustawienie rozjazdu dla C.

## Sterowanie

- Na telefonie krótkie dotknięcie obraca tor w prawo, a przytrzymanie w lewo. Przy powiększeniu przesuwanie planszy nie obraca torów. Na komputerze lewy przycisk myszy obraca w prawo, prawy w lewo.
- Kliknięcie rozjazdu zmienia połączenie. Nie można przełączać rozjazdu pod jadącym składem.
- Spacja uruchamia pociąg lub wstrzymuje jazdę. P włącza pauzę, H daje podpowiedź, a R zaczyna poziom od nowa.
- Jeśli pola są małe, wybierz lupę i przeciągaj planszę palcem lub myszą. Przy odjeździe pociągu zobaczysz ponownie całą trasę.
- Wybierz numer poziomu, aby otworzyć listę tras i treningi.

W Klasyce odblokowane poziomy i najlepsze wyniki są wspólne dla wszystkich trybów trudności. Zapisują się lokalnie w przeglądarce. Trening nie zmienia postępu. Kampanie mają własne zapisy postępu i stałe plansze.

## Menu główne (0.2.2)

Ekran stacji pojawia się po uruchomieniu, z krótką animacją wjeżdżającego parowozu. **Zagraj** uruchamia interaktywny samouczek u nowych graczy lub wznawia trasę. **Kampanie**, **Graj online**, **Samouczek**, **Moje odznaki** i **Ustawienia** są dostępne bez wchodzenia na planszę. Kliknij logo na planszy, by wstrzymać grę i wrócić do menu. Samouczek nie wpływa na wyniki.

## Kampanie i postępy (0.2)

Wybierz poziom i otwórz **Kampanie**. Miasto, Góry i Port zawierają po osiem stałych tras generowanych deterministycznie; ukończenie trasy odblokowuje następną. Gwiazdki, najlepsze wyniki, odznaki i nowe wyglądy lokomotyw zachęcają do udoskonalania rozwiązań. Klasyka i trening pozostają dostępne; poprzednie zapisy lokalne są zachowane.

## Kolekcja lokomotyw i mapa (0.3)

Wybierz **Kolekcja** z menu. Zdobywaj dziewięć rzeczywistych modeli parowozów, spalinowozów i elektrowozów: unikatowe sylwetki pixel art, krótka historia, pochodzenie i data historyczna. Każdy odblokowany model możesz wybrać jako lokomotywę do jazdy. Wygląd nie zmienia mechaniki ani rankingu. Starsze malowania i odznaki pozostają, a istniejący postęp automatycznie przyznaje należne modele. [Źródła i wymagania](docs/locomotives.md).

Polska zaczyna się od Warszawy (Mazowsze), Chabówki (Podhale i Tatry) i Gdyni (Pomorze i Hel), po czym prowadzi kolejno przez osiem nowych regionów. Każdy ma 8 odmiennych plansz, lokalny krajobraz lub motyw oraz krótki fakt o regionie w PL/EN. Nowy gracz zaczyna od Miasta. Ukończenie wszystkich tras kampanii odblokowuje następną. Wcześniej ukończone trasy w późniejszych kampaniach pozostają do powtórzenia, ale nowe trasy wymagają kolejnych kampanii. Klasyka i trening pozostają niezależne.

## Trzy kraje (0.4)

Wybierz kraj w menu lub na mapie kampanii: Polska, Wielka Brytania
(Londyn, Fort William, Liverpool) albo USA (Chicago, Denver, Seattle).
Polska i Wielka Brytania mają po 11 kampanii i 88 tras, a USA 3 kampanie i 24 trasy, czyli 200 tras łącznie. Każdy kraj ma osobny zapis, a wybór kraju nie zmienia języka. Kontury krajów opierają się na Natural Earth 1:10m. Schematy odwołują się do istniejących korytarzy kolejowych, nie są mapą nawigacyjną. [Dane kartograficzne i źródła](docs/geography.md).

Podczas jazdy offline możesz zmienić prędkość 1×/2×/4×. Odliczanie przed
odjazdem i zasady wyzwań online pozostają bez zmian.

## Maszynista (0.5)

W menu wybierz profil maszynisty. Nadaj mu imię i ustaw twarz, karnację,
włosy oraz strój. Każdy kraj odblokowuje trzy stroje inspirowane epoką pary,
spalin i współczesnej kolei po ukończeniu odpowiednio 1, 8 i 24 tras.
Odblokowane stroje są globalne; wygląd nie wpływa na mechanikę.
Imię i awatar pozostają na urządzeniu, niezależnie od pseudonimu online.

## Mechaniki kampanii (0.6)

Miasto wprowadza klasyczne planowanie tras i rozjazdów. W Górach oznaczony
objazd jest obowiązkowy: skład musi przejechać przez stację lub oznaczony
punkt; skrót nie zalicza planszy. W Porcie samodzielnie wypuszczasz B i C
po zwolnieniu wjazdu i upływie odstępu. Dotychczasowy postęp, trasy i ranking
pozostają zachowane. Nowe modele, malowania i odznaki oznaczamy do czasu
obejrzenia w kolekcji.

## Online

Otwórz **Online** w menu wyboru tras. Włącz opcjonalny profil z losowym pseudonimem, aby:

- rozegrać wspólną trasę dnia (UTC), porównać wyniki dzienne i miesięczne;
- utworzyć prywatny pojedynek, skopiować kod lub link, zaprosić znajomego i porównać najlepsze wyniki na tej samej planszy;
- rozegrać rewanż z nowym kodem. Rozgrywka jest asynchroniczna, więc uczestnicy nie muszą być online w tej samej chwili.

Serwer wylicza wynik z legalnego zapisu ruchów; porównuje punkty, potem liczbę ruchów. Nie gwarantuje wykrywania wszystkich botów. Lokalne wyniki z Klasyki nie są przenoszone do rankingu. Tryb online nie wymaga nazwiska, e-maila ani telefonu. Pseudonim i wyniki są zapisywane, rankingi widoczne dla uczestników, pojedynki tylko dla zaproszonych. Profil online można usunąć w tym samym menu; kampanie zostają na urządzeniu. Szczegóły [serwera](online-server/README.md).

Opcjonalne logowanie Google pozwala odzyskać profil online oraz wyniki i
pojedynki na innym urządzeniu. W trybie testowym dostęp zależy od konfiguracji
odbiorców Google. Gra offline, imię i lokalny awatar nie wymagają logowania
i nie synchronizują się przez Google. [Prywatność](privacy.html).

## Trening

[Przełączanie rozjazdów](https://jakubciszak.github.io/zwrotnica/#trening-5) · [Stacja premiowa](https://jakubciszak.github.io/zwrotnica/#trening-7) · [Dwa pociągi](https://jakubciszak.github.io/zwrotnica/#trening-8) · [Most](https://jakubciszak.github.io/zwrotnica/#trening-14) · [Pętla](https://jakubciszak.github.io/zwrotnica/#trening-17) · [Finał na planszy 20 × 10](https://jakubciszak.github.io/zwrotnica/#trening-20)

## Uruchomienie lokalne

Uruchom `python3 -m http.server 8000` w katalogu repozytorium i otwórz `http://localhost:8000` w przeglądarce (gra offline; online w wersji publikowanej). Gra korzysta z Canvas 2D i Web Audio. Wszystkie pliki gry są w repozytorium i nie wymagają instalacji zależności.

## Testy

Polecenie `node --test tests/routes.cjs` sprawdza poprawność połączeń, stacje, rozjazdy, limity ruchów oraz zależność rozkładu jazdy od trudności. Testy korzystają z wbudowanych modułów Node.js.

## Android / Switchyard
The Android edition packages the same game and all assets; Classic, practice, and
campaigns run offline. Online play is optional and connects only to the dedicated
HTTPS Switchyard API; it requires no email or personal identity.
Polish and English are supported, using the phone's language by default.
Change the language via PL/EN in the game menu; doing so ends the current attempt,
but keeps completed levels and scores. The Polish launcher title is Zwrotnica,
the English title is Switchyard.

Build with Android SDK platform 36, Build Tools 36.0.0, JDK 21, zip, and a
private signing key (alias `zwrotnica`). Export `ANDROID_HOME`,
`ZWROTNICA_KEYSTORE` and `ZWROTNICA_KEYSTORE_PASS_FILE` pointing to the private
password file, then run `bash android/build.sh`. The output is
`android/build/Switchyard-<version>.apk`. Never commit the signing key/password.

For the complete test suite install Playwright, install its Chromium browser, then
run `node --test tests/*.cjs` with Node 24. The test suite uses isolated in-memory
or temporary on-disk databases, not live player data.

**Android 0.2.1 signing transition:** versions 0.1.0/0.2.0 use the original signer, later versions use the new owner-approved signer. Android cannot install 0.2.1 over those versions. Uninstalling an old version deletes local app data; choose a fresh install only if comfortable with that.
