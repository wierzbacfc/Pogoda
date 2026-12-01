# Pogoda — audyt i lista poprawek

Audyt z 27 listopada 2026 · stan zaktualizowany 1 grudnia 2026

**20 z 20 punktów wykonano lokalnie.** P01–P04 dotyczą opadów, GPS i nasłonecznienia, w tym najlepszego okna przejaśnienia. P05–P09 obejmują bieżący UV, ocenę rowerową, wynik odświeżania dla każdego miasta, strefy czasowe i datę prognozy zapisanej offline. P10 poprawia wyszukiwanie i dodawanie miast. P11–P13 obejmują dwa lekkie kafelki, wybór zakresu prognozy i nocny widok w panelu słońca.

P14–P20 obejmują wybór godziny i czytelność wykresów, ograniczenie animacji, obsługę klawiaturą, rozróżnienie pomiarów i prognozy opadów, ustawienia offline, aktualizacje, start na komputerze oraz zachowanie dalszej prognozy po luce.

Każdy numer oznacza osobne zadanie. Pola można zaznaczać po wykonaniu opisanego testu. Numery pozostają stałe, także gdy zmieni się kolejność realizacji.

Ostatnia publikacja odnotowana w wątku projektu to `1d89640` z 27 listopada. Tę wersję wskazują też lokalne odczyty `HEAD` i `origin/main`. Późniejsze zmiany są w lokalnej kopii roboczej. Wysyłka na GitHub wymaga wyraźnego polecenia Operatora. Kolejne zmiany wyglądu są sprawdzane w działającej aplikacji zgodnie z poleceniem Operatora.

## W pierwszej kolejności — wiarygodność prognozy

### [x] P01. Uzgodnić opis opadów z prognozą godzinową

**Obserwacja z ekranu.** W Poznaniu o 18:00 i 21:00 widniały płatki śniegu, a linijkę niżej „Brak opadów przez najbliższe 12 h”. Pasek ocenia tylko sumę opadu i próg 15% szansy. Pomija kod zjawiska, brak prawdopodobieństwa i długość dostępnej serii.

**Zmiana.** Zachować zwinięty pasek. Przy śladowej ilości i kodzie opadu pokazać np. „Możliwy lekki śnieg po 18:00”. Przy niepełnych danych podać dostępny okres. **Odbiór:** porównać cztery przypadki — pełne suche 12 h, śnieg przy 0 mm, brak prawdopodobieństwa i tylko 3 h prognozy. Podpis ma odpowiadać kafelkom nad nim. `HourlyForecast.tsx`

### [x] P02. Rozróżnić bieżący GPS, ostatnią pozycję i miasto domyślne

**Obserwacja z ekranu i kodu.** Po przekroczeniu czasu oczekiwania na GPS ekran nadal pokazywał „Poznań”, „Bieżąca lokalizacja” i „GPS”. Ponadto świeży zapis pogody pod kluczem GPS jest przyjmowany według wieku, bez porównania zapisanych i nowych współrzędnych. Po przemieszczeniu się prognoza starego miejsca może dostać nazwę nowego.

**Zmiana.** Jeden podpis pod miastem: „Pozycja GPS”, „Ostatnia pozycja” lub „Lokalizacja domyślna”. Powiązać zapis pogody ze współrzędnymi i ponowić pobranie przy istotnej zmianie miejsca. **Odbiór:** pierwsze otwarcie bez zgody, ponowne otwarcie z zapisaną pozycją i zmiana z Poznania na Warszawę w ciągu 10 minut. Sprawdzić też nazwę w panelu słońca. `useGeolocation.ts`, `useWeatherData.ts`, `WeatherApp.tsx`, `HeroSection.tsx`

W lokalnej wersji aplikacja ponawia pobranie po przesunięciu o co najmniej 5 km względem zapisanej prognozy.

### [x] P03. Pokazywać dane o słońcu tylko wtedy, gdy są dostępne

**Odtworzone w teście z błędem usługi.** Dla słonecznej pory dnia po odpowiedzi HTTP 503 funkcja zwróciła 50% i 67,5 minuty słońca. Te liczby są wpisane w mechanizm zastępczy. Nagłówek „Prognoza orientacyjna (offline)” pojawia się również przy awarii dostawcy. Przy poprawnej odpowiedzi udział czasu ze słońcem w kwadransie bywa prezentowany jako prawdopodobieństwo.

**Zmiana.** Gdy pobranie zawiedzie, zostawić obliczaną lokalnie wysokość słońca, krótki komunikat i ponowienie. Gdy model podaje czas nasłonecznienia, pokazać go w minutach. **Odbiór:** dla błędu 503 w południe brak procentu i sumy minut. Dla 450 sekund nasłonecznienia w kwadransie szczegóły pokazują około 7,5 min. `solar-ray.ts`, `SolarHorizonModal.tsx`

W Poznaniu dla 12:15–12:30 model przewidywał 900 sekund bezpośredniego słońca mimo warunków sklasyfikowanych jako pochmurne o 12:15 i 12:30. W takim przypadku panel pokazuje „Słońce niepewne przez chmury”. Niepewny kwadrans nie wchodzi do najlepszego okna i nie jest liczony jako potwierdzone zero. Wynik sprawdzono w lokalnym panelu na danych Open-Meteo dla tego przedziału.

### [x] P04. Poprawnie sumować dwie godziny i wyznaczać okno przejaśnienia

**Odtworzone w dwóch testach.** Dziewięć punktów od 10:00 do 12:00 tworzy osiem kwadransów. Przy połowie każdego kwadransa funkcja podała 68 min zamiast 60. W drugiej próbie dwa słoneczne fragmenty rozdzielone pięcioma pochmurnymi punktami dostały wspólną etykietę „10:00 – 12:00”.

**Wdrożenie lokalne.** Panel pokazuje sumę za dwie godziny i wyróżnia jedno ciągłe okno z największą liczbą minut słońca. Przy remisie wybiera wcześniejszy przedział. Pochmurny kwadrans lub brak pomiaru kończy fragment. Przy luce panel podaje najlepsze okno z dostępnych kwadransów i sygnalizuje brak pełnej sumy. **Sprawdzenie.** Osiem połówek kwadransa daje 60 min. Dwa przejaśnienia o łącznym czasie 34 min dają jako najlepsze okno 10:15–11:00. Sprawdzono też remis, wygraną późniejszego okna, lukę i całkowite zachmurzenie. `solar-ray.ts`, `SolarHorizonModal.tsx`

### [x] P05. Pokazywać bieżący UV w kafelku

**Ekran i kod.** Po zachodzie w Poznaniu kafelek pokazywał 1/11. Korzysta z maksimum całego dnia, chociaż aplikacja pobiera też UV dla każdej godziny. **Zmiana:** pokazać UV bieżącej godziny, a dzienny szczyt po rozwinięciu. **Odbiór:** w danych testowych UV teraz 0, maksimum 6. Kafelek pokazuje 0, rozwinięcie opisuje maksimum 6, a brak pomiaru ma osobny stan. `DetailsGrid.tsx`, `api.ts`

### [x] P06. Ujednolicić ocenę przejazdu rowerem

**Odtworzone w teście.** Przy suchej pogodzie, 20°C, lekkim wietrze i godzinowym AQI równym 90 moduł wyliczył 30/100 i jednocześnie „Można jechać”. Godzinowa jakość powietrza jest już pobierana dla właściwego czasu. Rozbieżność powstaje później, gdy osobna reguła buduje ocenę całego przejazdu.

**Zmiana.** Wyprowadzić ocenę okna i krótki powód na pasku z tych samych czynników. **Odbiór:** porównać identyczne przejazdy przy AQI 30 i 90 oraz przy braku AQI. Kolor, tekst i powód mają się zgadzać między paskiem a rozwinięciem. `cycling.ts`, `HeroSection.tsx`

### [x] P07. Pokazywać rzeczywisty wynik odświeżenia dla każdego miasta

**Potwierdzone w kodzie.** Błąd pobierania jest obsługiwany wewnątrz funkcji miasta. Po geście odświeżania aplikacja może więc wyświetlić „Pogoda zaktualizowana”, choć została przy starym zapisie. Jedno wspólne pole błędu oznacza też, że sukces drugiego miasta może ukryć błąd pierwszego i zostawić tam ekran ładowania.

**Zmiana.** Przechowywać wynik dla każdego miasta i z niego zbudować jeden komunikat po geście. **Odbiór:** zasymulować sukces Warszawy i błąd Poznania bez zapisu, potem błąd z zapisem. Warszawa działa, Poznań daje możliwość ponowienia lub pokazuje datę zapisu. `useWeatherData.ts`, `WeatherApp.tsx`, `CitySlide.tsx`

## Poprawność czasu, brak danych i wyszukiwanie

| Zadanie | Problem i proponowana zmiana | Jak sprawdzić |
|---|---|---|
| [x] **P08. Daty i godziny** | W pasku 36 h widziałem dwa separatory „JUTRO”. Każda zmiana daty dostaje ten sam tekst. Dodatkowo panel słońca i łuk dnia interpretują czas miasta bez przesunięcia jako czas urządzenia. Użyć daty i strefy wybranego miasta, rozróżnić „Jutro” i kolejny dzień. `HourlyForecast.tsx`, `solar-ray.ts`, `utils.ts` | Zacząć o 17:00 i przewinąć przez dwie północe. Następnie ustawić urządzenie na czas Warszawy, wybrać Nowy Jork i porównać położenie zachodu z lokalną godziną prognozy. |
| [x] **P09. Prognoza zachowana offline** | Karta miasta bierze min./maks. z pierwszego dnia zapisu, choć pulpit dobiera dzień według daty. Po wygaśnięciu całej serii funkcja bieżącej godziny wybiera najbliższą próbkę, którą interfejs może nazwać „Teraz”. Wybierać rekord po dacie, a dane historyczne oznaczać datą. `CityCard.tsx`, `CitySlide.tsx`, `utils.ts` | Otworzyć zapis z wczoraj, który obejmuje dziś, a potem zapis kończący się wczoraj. W pierwszym przypadku obie karty pokazują ten sam zakres, w drugim ostatnia próbka ma rzeczywistą datę. |
| [x] **P10. Wyszukiwanie miast** | Po zmianie zapytania aplikacja anuluje poprzednie wyszukiwanie i pokazuje wyniki bieżącego wpisu. Dodawanie miasta sprawdza jego identyfikator i odległość poniżej 15 km. Odległe miejscowości mogą mieć tę samą nazwę. `CitiesSheet.tsx`, `WeatherApp.tsx`, `api.ts` | W podglądzie aplikacji sprawdzono spóźnioną odpowiedź, czyszczenie pola, zamknięcie panelu, błąd aktualnego zapytania, dodanie dwóch odległych miejscowości o tej samej nazwie oraz blokadę duplikatu po identyfikatorze i odległości. Wyszukano też Wrocław w prawdziwej usłudze. |

## Czytelność i przydatność bez dokładania kolejnych kart

| Zadanie | Co zmienić i po co | Kryterium odbioru |
|---|---|---|
| [x] **P11. Uprościć górną kartę** | Na ekranie 392 × 872 napis „Wiatr • Pn-Wsch” miał 85 px treści i 80 px miejsca. Obok stale widoczne są AQI, ocena, PM2.5 i PM10. Zostawić kierunek i prędkość wiatru, krótki stan powietrza i ocenę roweru. Pyły przenieść do istniejącego rozwinięcia. Porywy wyeksponować, gdy istotnie zmieniają obraz pogody. `HeroSection.tsx` | Na szerokościach 360, 392 i 430 px cały kierunek jest czytelny. Pyły i dokładne porywy są dostępne po jednym dotknięciu. |
| [x] **P12. Skrócić drogę do wskaźników** | Lista domyślnie rozwija 14 dni. W badanym widoku nagłówek wskaźników zaczynał się 1344 px od góry. Zacząć od 7 dni z przyciskiem „Pokaż kolejne 7”. Osobie, która regularnie używa pełnej listy, zapamiętać wybór. Usunąć powtórzenie „14 z 14 dni” przy pełnej prognozie. `DailyForecast.tsx` | Pierwsze otwarcie pokazuje tydzień. Drugie siedem dni wymaga jednego dotknięcia. Po ponownym otwarciu pozostaje wybrany zakres, a daty i szczegóły dni są dostępne. |
| [x] **P13. Nocny widok w panelu słońca** | Gdy obie godziny przypadają nocą, panel pokazuje najbliższy wschód w strefie miasta. Gdy wschód następuje w trakcie prognozy, panel podaje jego godzinę i pozostawia jedną oś z wyborem kwadransa. `solar-ray.ts`, `SolarHorizonModal.tsx` | Sprawdzono wybór kwadransa w dzień, noc po zachodzie i przed wschodem, wschód w trakcie okna oraz czas lokalny Nowego Jorku na kontrolowanych danych. |
| [x] **P14. Uspokoić wykresy i umożliwić wybór godziny** | Pasek godzinowy ma efekt naciśnięcia i kursor przy kafelkach, ale nie reaguje na wybór godziny. W wykresach dnia i pełnoekranowym wiele liczb jest widocznych naraz, mimo że istnieje podgląd wybranej godziny. Kafelek powinien otwierać ten podgląd na właściwej godzinie. Na liniach wystarczą skrajne i wybrane wartości. `HourlyForecast.tsx`, `DayDetailChart.tsx`, `LandscapeChart.tsx` | Dotknięcie 19:00 pokazuje dane z 19:00. Przesuwanie listy dalej działa. Temperaturę, opad, chmury, wiatr i porywy można nadal odczytać dla każdej godziny. |
| [x] **P15. Uszanować ograniczenie ruchu** | Przy włączonym systemowym ograniczeniu animacji przeglądarka nadal odtwarzała trzy animacje przesuwania chmur. Zachować kolor pory dnia i ikonę pogody, zatrzymać dekoracyjny ruch przy tym ustawieniu. `DynamicBackground.tsx`, `globals.css` | Włączyć ograniczenie ruchu przed otwarciem oraz zmienić je przy otwartej aplikacji. Tło pozostaje nieruchome, a ręczna animacja mapy nadal działa na żądanie. |
| [x] **P16. Ułatwić obsługę klawiaturą** | Dni, kafelki wskaźników i wybór miasta mają obsługę kliknięcia na zwykłych elementach. Sąsiedni, niewidoczny slajd miał pięć aktywnych przycisków w kolejności klawisza Tab. Zastosować przyciski, oznaczyć rozwinięcie i wyłączyć z nawigacji ukryte slajdy oraz tło otwartego okna. `DailyForecast.tsx`, `DetailsGrid.tsx`, `CityCard.tsx`, `CitySlide.tsx` | Samą klawiaturą wybrać miasto, rozwinąć dzień i ciśnienie, otworzyć i zamknąć ustawienia. Zaznaczenie przez cały czas jest widoczne i wraca do elementu otwierającego. |
| [x] **P17. Czytelniejsze przejście między radarem a prognozą** | Mapa już rozdziela pomiary i przyszłość, pokazuje datę klatki i ma suwak. Nazwa „Radar” wymaga jednak znajomości źródła danych. W obrębie tych samych dwóch przycisków doprecyzować zakres, np. „Prognoza 12 h” i „Ostatnie pomiary”. `RadarModal.tsx` | Po wejściu i przełączeniu trybu da się wskazać, czy wybrana godzina jest pomiarem, czy prognozą. Na 360 px oba przyciski, odtwarzanie i data pozostają czytelne. |
| [x] **P18. Uporządkować ustawienia i komunikat aktualizacji** | Przy „Pamięć podręczna” ekran pokazuje liczbę miast na liście, niezależnie od tego, ile zapisów istnieje. Ręczna kontrola aktualizacji może zgłosić najnowszą wersję, gdy nowa nadal się instaluje. Wyświetlać liczbę miast z dostępną prognozą offline, a stan aktualizacji w tym samym wierszu. Czyszczenie przenieść do czynności dodatkowych. `SettingsModal.tsx`, `UpdatePrompt.tsx` | Zapisać prognozę jednego z trzech miast i sprawdzić licznik. Przy powolnym pobieraniu nowej wersji komunikat przechodzi od sprawdzania do gotowości, bez przedwczesnego potwierdzenia. |

## Dwa dodatkowe przypadki warte poprawy

### [x] P19. Otwierać pulpit na komputerze, zachowując obrót na telefonie

**Potwierdzone w kodzie.** Każde okno szersze niż wyższe automatycznie otwiera panoramiczny wykres. Na laptopie pomija to podstawowy widok z pogodą i miastami. **Zmiana:** na komputerze uruchamiać pulpit z obecnym przyciskiem wykresu. Na telefonie zachować zarówno przejście po obrocie, jak i ręczny obrót o 90°. **Odbiór:** otworzyć aplikację na laptopie przy 1440 × 900 i na telefonie w pionie, po czym obrócić telefon. Na obu urządzeniach sprawdzić również ręczne otwarcie i zamknięcie wykresu. `useLandscape.ts`, `WeatherApp.tsx`

### [x] P20. Zachować dalszą prognozę po pojedynczej luce

**Potwierdzone w kodzie.** Przygotowanie danych obcina serię na pierwszym brakującym wymaganym pomiarze. Pojedynczy brak temperatury lub opadu w środku prognozy może ukryć poprawne późniejsze godziny i dni. **Zmiana:** skracać pustą końcówkę, zachowywać znaczniki czasu wewnątrz serii i oznaczać kreską tylko brakujący pomiar. **Odbiór:** w trzydniowych danych usunąć jeden pomiar opadu z drugiego dnia. Trzeci dzień ma nadal być dostępny, a na wykresie ma zostać przerwa we właściwej godzinie. `prepareWeatherData` w `api.ts`

## Zakres sprawdzenia

Przejrzałem przepływ od pobierania danych przez pulpit, prognozy i wskaźniki po miasta, ustawienia, radar, słońce oraz zapis offline. W lokalnym podglądzie sprawdziłem ekran 392 × 872, otwarcie i zamknięcie pełnego wykresu, powrót z ustawień do listy miast, oba tryby mapy i nocny panel słońca. Pełny wykres pozostał otwarty do zamknięcia, a po zamknięciu ustawień lista miast pozostała widoczna. Te wcześniejsze poprawki nie wymagają ponownego wdrażania.

W pierwotnym audycie przypadki P03, P04 i P06 sprawdzono na kontrolowanych danych. Kontrola TypeScript przeszła. W ówczesnym eksporcie znaleziono 22 generowane i 19 stałych pozycji przewidzianych do pracy offline. Po poprawkach z 27–28 listopada sprawdzono w przeglądarce lokalny widok mobilny, częściową awarię odświeżania, zapis z poprzedniego dnia i czas zachodu dla Nowego Jorku. Kompilacje przeszły.

1 grudnia po poprawkach P10, P04 i P13 przeszła kompilacja. Panel słońca sprawdzono w 16 kontrolowanych scenariuszach i w lokalnej przeglądarce przy szerokości 360 px, także na żywych danych dla Poznania.

Przy P14–P20 sprawdzono wybór godziny 19:00, różnicę między brakiem pomiaru i 0 mm, przerwy w obu wykresach i zachowanie trzeciego dnia po luce. W przeglądarce sprawdzono też klawiaturę, ręczne odtwarzanie i oba tryby radaru przy 360 px, zatrzymanie i wznowienie tła, start na komputerze oraz symulowany obrót telefonu. Ustawienia poprawnie zliczyły jeden zapis na trzy miasta. Przy celowo spowolnionej instalacji status przeszedł do „Nowa wersja jest gotowa”, a po ponownym uruchomieniu osadzony test wczytał nową wersję. Osobna karta podglądu OpenBot po automatycznym przeładowaniu została pusta, także przy zwykłym przeładowaniu strony. Instalacja, aktualizacja, płynność gestów i czytnik ekranu na fizycznym Androidzie pozostają do sprawdzenia.
