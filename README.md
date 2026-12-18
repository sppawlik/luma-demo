# Edu Platform · Luma

Anglojęzyczna lekcja o obiegu wody dla nauczyciela i jednego ucznia.
Demo pokazuje klientce najtrudniejszy fragment: wspólne ćwiczenie na diagramie SVG w czasie rzeczywistym i PDF zgodny z widokiem ekranu.

**Stan na 18.12.2026:** demo działa na https://luma-demo-three.vercel.app (scenariusz odbioru przeszedł na produkcji 8/8). Lokalnie scenariusz z drugim ćwiczeniem przechodzi 9 z 9 kroków.

| Dokument | Zawartość |
| --- | --- |
| [Brief](docs/brief.md) | Źródło, oczekiwania klientki, pytania i założenia |
| [Plan](docs/plan.md) | Etapy, architektura, wdrożenie i scenariusz odbioru |
| [Estymacja](docs/estimation.md) | Budżet czasu, propozycja cenowa i wynik oferty |

## Architektura

- `public/` zawiera statyczny frontend (HTML, CSS i JS bez frameworka) oraz obrazy w `public/diagrams/`. Ten sam komponent rysuje diagram na ekranie i w PDF.
- Ćwiczenia są danymi w `lib/lessons/*.json`: obraz, pola z pozycją w % i poprawną odpowiedzią oraz bank słów. Przeglądarka ucznia dostaje definicję bez odpowiedzi. Demo ma dwa ćwiczenia (obieg wody, części rośliny) z tego samego komponentu. Nowe ćwiczenie to nowy plik JSON i SVG, bez zmian w kodzie.
- `api/[action].js` to funkcje Vercel: `new`, `state`, `invite`, `join`, `move`, `check` i `reset`. Logika jest w `lib/core.mjs`.
- `api/pdf.js` generuje PDF w Chromium (`@sparticuz/chromium` na Vercel, lokalnie Chrome) z migawki stanu. Dostęp ma tylko nauczyciel.
- Supabase przechowuje sesje w schemacie `luma`, niedostępnym dla przeglądarki. Dostęp idzie wyłącznie przez funkcje RPC z kluczem serwerowym. Każda zmiana wysyła na prywatnym kanale Realtime `luma:<id>` sam numer wersji. Przeglądarki pobierają wtedy swój widok przez `/api/state`, więc klucz odpowiedzi nigdy nie trafia do ucznia. Status „online” korzysta z Presence.
- SQL bazy: `sql/001`–`003` w kolejności (001 i 002 są już zastosowane w projekcie `luma-demo`).

## Uruchomienie lokalne

Wymaga Node.js 22.17+ i zainstalowanego Chrome.

```sh
npm install
npm run dev      # http://127.0.0.1:4178, bez Supabase: pamięć procesu i odpytywanie co 1 s
npm test         # scenariusz odbioru w dwóch przeglądarkach, zrzuty i PDF-y w test-output/
```

Aby lokalnie używać Supabase, ustaw zmienne z sekcji niżej przed `npm run dev`.

## Wdrożenie na Vercel

1. Zaimportuj repozytorium w Vercel (Framework Preset: Other). Build i katalog wyjściowy są ustawione w `vercel.json`.
2. Dodaj zmienne środowiskowe (Production):
   - `SUPABASE_URL` = `https://hzrxgwnfrtgmispgharv.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY` = klucz publiczny `sb_publishable_…` (Supabase → Project Settings → API Keys)
   - `SUPABASE_SECRET_KEY` = klucz `sb_secret_…` z tej samej strony. Nie udostępniaj go nikomu.
3. Deploy. Sprawdź scenariusz na adresie produkcyjnym: `BASE=https://<adres>.vercel.app node scripts/e2e.mjs`.

Darmowy projekt Supabase usypia się po tygodniu bez ruchu. Przed wysłaniem linku klientce otwórz demo albo wznów projekt w panelu Supabase.

Deploy: automatyczny z gałęzi main przez integrację Vercel z GitHubem.
