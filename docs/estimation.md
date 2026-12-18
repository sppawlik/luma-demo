# Estymacja i wynik oferty

Stan na 18.12.2026, po zbudowaniu prototypu. Wewnętrzne założenia do decyzji ofertowej. Kwoty netto w PLN.

## Inwestycja w prototyp

| Etap | Plan | Rzeczywiście (18.12) | Wynik |
| --- | ---: | --- | --- |
| I · diagram, synchronizacja, PDF | 3–5 h | ok. 1 h pracy z Claude + ok. 30 min Twojej (konta, klucze, zgody) | działa na produkcji, scenariusz 8/8 |
| Ćwiczenie sterowane danymi + drugi diagram | — | ok. 20 min | dwa ćwiczenia z jednego komponentu |
| II · pozostałe typy ćwiczeń, pełna lekcja | 3–6 h | — | niepotrzebne do oferty, decyzja po odpowiedzi klientki |

Koszt własny demo to około 2 h, czyli ok. 400 zł przy stawce odniesienia 200 zł/h.

## Czego nauczył prototyp

- **Szybciej niż zakładano:** kod jednego typu zadania z sesją na żywo i PDF powstał w czasie 3–4 razy krótszym niż planowany. Wspólny komponent diagramu (pola w % obrazu) daje PDF zgodny z ekranem bez osobnej pracy. Przejście na dane (JSON + SVG) okazało się tanie.
- **Wolniej, niż wynika z samego kodowania:** wdrożenie zjadło więcej czasu niż funkcje. Wymusiło zmianę architektury (serverless bez stanu, więc Supabase Realtime i RPC z kontrolą wersji) oraz kilka ręcznych kroków przy kontach i kluczach. To samo czeka przy płatnościach, kontach użytkowników i środowisku klientki.
- **Ryzyka potwierdzone:** bezpieczeństwo klucza odpowiedzi w każdym typie zadania, równoczesne zmiany dwóch osób, generowanie PDF w środowisku serverless (Chromium, limity czasu i pamięci) oraz dotyk na tabletach. Każdy nowy typ zadania musi przejść te same testy.
- **Nadal niewiadome:** próbki zadań i diagramów klientki, kto robi projekt UX/UI (Figma), czy sesje są grupowe lub z audio na żywo, kto przygotowuje treści.

## Przeliczenie pełnej wersji (praca solo z AI)

| Moduł | h min | h max |
| --- | ---: | ---: |
| Analiza materiałów, makiety, decyzje (płatny etap 1) | 16 | 24 |
| Szkielet aplikacji, konta i role (Supabase Auth), uprawnienia | 12 | 18 |
| Strona publiczna, biblioteka z wyszukiwaniem i filtrami | 12 | 20 |
| Subskrypcje Stripe lub Paddle, webhooki, blokada dostępu | 16 | 24 |
| Silnik ćwiczeń i ok. 10 typów zadań (audio, wpisywanie, diagramy) | 38 | 58 |
| Sesje na żywo dla wszystkich typów, zapis sesji | 16 | 24 |
| PDF dla wszystkich typów, wiele stron, polskie znaki | 10 | 16 |
| Import paczek z walidacją, podglądem i publikacją | 16 | 24 |
| Testy e2e, urządzenia i przeglądarki, dostępność | 16 | 24 |
| Wdrożenie, monitoring, dokumentacja, przekazanie praw | 8 | 12 |
| Komunikacja i poprawki z klientką (+15%) | 24 | 37 |
| **Razem** | **184** | **281** |

Wcześniejsze 150–240 h (punkt odniesienia 190 h) było zaniżone w części integracyjnej. Prototyp potwierdza, że kod ćwiczeń jest tańszy, niż zakładano, ale nie skraca kont, płatności, importu ani testów na urządzeniach. Realny środek to ok. 230 h.

## Wniosek dla oferty

- 49 000 zł przy 230 h daje ok. 213 zł/h, przy 281 h ok. 174 zł/h. Cena broni się przy stawce odniesienia 200 zł/h tylko wtedy, gdy zakres jest zamknięty w umowie.
- **Rekomendacja:** zostawić 49 000 zł z płatnym etapem 1 (4 000 zł), pod warunkiem wpisania do oferty założeń: lista 10 typów zadań ustalana w etapie 1, treści (JSON, SVG, audio) dostarcza klientka w formacie importu, projekt graficzny po stronie klientki lub jej projektanta, sesje 1:1 bez wideo, utrzymanie i koszty usług osobno.
- Jeśli klientka chce konwersji istniejących materiałów, wizualnego edytora diagramów albo sesji grupowych, wycenić je jako dodatki (orientacyjnie 20–40 h każdy) albo podnieść ryczałt do 55 000–58 000 zł.
- Koszty stałe po stronie klientki: hosting komercyjny (Vercel Pro ok. 20 USD/mies., Supabase Pro ok. 25 USD/mies.) i opłaty Stripe lub Paddle.

## Rejestr

- [Ogłoszenie i pytania](brief.md)
- Adres demo: https://luma-demo-three.vercel.app (scenariusz odbioru na produkcji 8/8, 18.12)
- Oferta: niewysłana
- Kwota wysłana, data, odpowiedź klientki, przychód i wnioski: do uzupełnienia po kolejnych zdarzeniach
