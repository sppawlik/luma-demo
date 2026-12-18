# Plan demonstracji

## Etap I · pojedyncze ćwiczenie, 3–5 godzin aktywnej pracy

Status 18.12.2026: zbudowany. Lokalny scenariusz odbioru przechodzi automatycznie (`npm test`), brakuje próby na wdrożeniu.

1. **Ekran lekcji.** Przygotować autorskie SVG z morzem, górami, chmurami i kierunkami ruchu wody. Ustawić pola na wspólnej siatce diagramu. Bank słów zawiera Evaporation, Condensation, Precipitation i Runoff. Obsłużyć przeciąganie, wybór kliknięciem lub dotykiem, zmianę i usuwanie odpowiedzi.
2. **Wydruk.** Wygenerować z migawki stanu arkusz A4 w poziomie. Ten sam komponent renderuje diagram w przeglądarce i do druku. Pola interaktywne zastępuje zwykły tekst. Poczekać na załadowanie fontów i SVG przed wywołaniem Playwright PDF w Chromium.
3. **Sesja.** Prowadzący tworzy lekcję i kopiuje jednorazowe zaproszenie. Uczeń otwiera je bez konta. Oba widoki pokazują połączenie i aktualne odpowiedzi. Nauczyciel może sprawdzić wynik, prywatnie zobaczyć klucz, zresetować ćwiczenie i pobrać PDF.
4. **Próba.** Otworzyć dwa niezależne konteksty przeglądarki. Wykonać scenariusz odbioru poniżej i zapisać rzeczywisty czas. Po tym etapie zdecydować, czy rozszerzać demo.

## Etap II · pełna lekcja, dodatkowe 3–6 godzin

- Biblioteka z kartą lekcji, poziomem, czasem pracy i typami zadań. Tylko aktywne materiały można otworzyć.
- Cztery ćwiczenia w kolejności: diagram, uzupełnianie luk w tekście, słuchanie nagrania z trzema pytaniami i dopasowanie pojęć do definicji.
- Nauczyciel zmienia zadanie dla obu osób. Widoczny postęp, wyniki poszczególnych zadań, podsumowanie i wielostronicowy PDF.
- Przykładowy pakiet JSON z walidacją i podglądem. Historia wielu sesji jest opcjonalna.
- Jasny interfejs, granatowa typografia, turkusowy akcent. Górna belka ze statusem i zaproszeniem, nawigacja lekcji po lewej, ćwiczenie w centrum. Na małych ekranach bank słów pod ilustracją.

Poza demonstracją pozostają konta, płatności, pełny CMS, rozmowy wideo oraz produkcyjna obsługa wszystkich typów ćwiczeń.

## Model i decyzje techniczne

Definicja zadania (instrukcja, zasoby, identyfikatory pól), stan sesji (odpowiedzi, wersja) i prywatny klucz są rozdzielone. Do przeglądarki ucznia trafiają wyłącznie dozwolone dane. Po odświeżeniu sesja odzyskiwana jest z tokenu w localStorage, a aktualny stan pobierany z serwera.

Stan na 18.12.2026: szkic `server.mjs` (pamięć procesu i strumień zdarzeń) zastąpiono architekturą pod Vercel i Supabase, bo funkcje serverless nie utrzymują stanu ani długich połączeń. Stary szkic leży w `archive/`.

- Frontend to statyczne pliki w `public/` bez frameworka. Ten sam komponent rysuje diagram na ekranie i w PDF (pozycje pól w % i jednostkach `cqw`).
- API to funkcje Vercel w `api/`. Zapis odbywa się przez RPC w Supabase z optymistyczną kontrolą wersji, więc równoczesne ruchy nie nadpisują się nawzajem.
- Synchronizacja korzysta z prywatnego kanału Supabase Realtime `luma:<id>`. Baza wysyła po każdej zmianie tylko numer wersji, a klient dociąga swój widok. Uczeń nie może wysyłać na kanał niczego poza Presence.
- PDF powstaje w Chromium (`@sparticuz/chromium`) w funkcji Vercel (2 GB, do 60 s) z migawki stanu. Funkcja czeka na fonty i SVG.
- Zabezpieczenia: zaproszenie jednorazowe ważne 24 h, nowe zaproszenie odcina poprzedniego ucznia, limit 200 nowych sesji na godzinę, sesje starsze niż 7 dni są kasowane, porównywanie tokenów w stałym czasie.

Next.js, TypeScript, Tailwind, shadcn/ui, dnd-kit i Zod zostają kandydatami na wersję komercyjną. Demo ich nie potrzebuje.

## Wdrożenie demo

- **Supabase:** projekt `luma-demo` (Frankfurt, plan Free) w prywatnej organizacji Szymona. Nic nie trafia do projektu ClipRaid ani organizacji feverest. Darmowy projekt usypia się po 7 dniach bez ruchu, więc przed wysłaniem linku trzeba go obudzić.
- **Vercel Hobby:** import repozytorium, zmienne `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` i `SUPABASE_SECRET_KEY`. Adres produkcyjny `*.vercel.app` jest publiczny, a podglądy (preview) zostają chronione.
- Po wdrożeniu uruchomić `BASE=<adres> node scripts/e2e.mjs` i ręcznie przejść scenariusz na komputerze i telefonie w innej sieci.
- Hobby jest przeznaczony do użytku niekomercyjnego. Dla demo ofertowego to wystarcza, ale wersja dla klientki wymaga planu Pro albo hostingu klientki.

## Scenariusz odbioru

- [ ] Nowy nauczyciel dostaje pustą sesję. Uczeń dołącza bez konta. Ponowne użycie tego samego linku w nowej przeglądarce jest odrzucone.
- [ ] Uczeń przypisuje cztery etykiety, dwie błędnie. Nauczyciel widzi zmiany bez odświeżania. Po sprawdzeniu wynik wynosi 2/4.
- [ ] Uczeń nie otrzymuje klucza w danych sieciowych ani kodzie strony. Próby sprawdzenia, resetu i eksportu z tokenem ucznia są odrzucane.
- [ ] Po poprawieniu odpowiedzi wynik wynosi 4/4. Po odświeżeniu i ponownym połączeniu obie osoby widzą ten sam stan.
- [ ] PDF dla pustego, częściowego i pełnego rozwiązania zachowuje położenie etykiet, strzałki i fonty. Brak przycięć i elementów sterujących. Porównać render z widokiem ekranu.
- [ ] Równoległa druga sesja pozostaje niezależna. Reset pierwszej nie zmienia drugiej.
- [ ] Po etapie II sprawdzić na komputerze i tablecie wszystkie cztery zadania, sterowanie przez nauczyciela, obsługę audio i podsumowanie PDF.
- [ ] Przed wysłaniem linku sprawdzić HTTPS i dołączenie na drugim urządzeniu w innej sieci. Użyć wyłącznie materiałów dopuszczonych do publikacji.
