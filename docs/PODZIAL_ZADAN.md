# LubSport: kto co robi (4 osoby, 24h)

> Lista zadań **dla każdej osoby osobno**, w kolejności wykonania. Ten sam plan ułożony według faz, z detalami technicznymi, jest w [KROK_PO_KROKU.md](KROK_PO_KROKU.md); kontekst projektu w [SUMMARY.md](SUMMARY.md).
> Godziny liczymy od startu kodowania (godz. 0). ✅ = już zrobione w repo.

## Skład zespołu

| Rola | Osoba | Zakres | Na pitchu |
|---|---|---|---|
| **A** backend rdzenia | _(wpisz imię)_ | rezerwacje, sloty, płatność (mock), wygasanie, blokady szkoły, serie | odpowiada na pytania o dane i zasady rezerwacji |
| **B** frontend mieszkańca i dyrektora | _(wpisz imię)_ | logowanie „jako…”, siatka tygodnia, płatność, bilet, panel dyrektora, ekran trenera | klika demo aplikacji |
| **C** kody i kłódka | _(wpisz imię)_ | `codes.ts`, symulator kłódki na tablet, synchronizacja | obsługuje tablet, odpowiada na pytania techniczne |
| **D** operator, README, pitch | _(wpisz imię)_ | panel operatora, alerty, kod serwisowy, README, slajdy, pilnowanie czasu | **prowadzi pitch** |

Profil: A zna backend i bazy · B ma wyczucie UI (to widzi jury) · C to najmocniejszy programista · D dobrze mówi i pilnuje czasu.

---

## Oś czasu w skrócie

| Godz. | A | B | C | D |
|---|---|---|---|---|
| 0–1 | **wszyscy:** start, kontrakt, test sieci z tabletem | ← | ← | ← |
| 1–6 | `overlaps`, `slots.ts`, `GET facilities/week` | logowanie, siatka i płatność na udawanych danych | symulator kłódki v1 (UI, klawiatura, dioda) | `alerts.ts`, panel operatora v1 |
| 6–10 | rezerwacja, `pay`, `abandon`, wygasanie | podpięcie API A, bilet z PIN-em | zegar demo, `verifyPin`, blokada po 5 błędach | `overview`, `alerts`, slajdy (tytuły) |
| **10** | 🏁 **punkt kontrolny: S1 i S2 działają w przeglądarce** | ← | ← | ← |
| 10–15 | `POST /api/series` | ekran trenera, panel dyrektora | `sync`, przełącznik zasięgu, kolejka zdarzeń | kod serwisowy, „Symulacja błędu serwera”, README start |
| **15** | 🏁 **punkt kontrolny: PIN z biletu otwiera kłódkę offline** | ← | ← | ← |
| 15–18 | `school-blocks` + anulowanie (S3) | „Anulowano N rezerwacji” | kod trenera w kłódce, suwak baterii | test S6 i S7 end-to-end |
| 18–20 | `reset-demo` ✅, pomoc innym | szlif UI, logo, bilet na telefonie | pełny ekran na tablecie | wszystkie slajdy |
| **20** | 🧊 **zamrożenie funkcji** | ← | ← | ← |
| 20–24 | dane testowe do README, poprawki | poprawki UI | poprawki kłódki | README, skrypt demo, 2× próba |

---

## Wszyscy razem: godz. 0–1

- [ ] Każdy: Node.js 20+, VS Code, konto GitHub, dostęp do repo `piekret/LubSport`.
- [ ] Każdy uruchamia projekt u siebie:
  ```bash
  git clone git@github.com:piekret/LubSport.git
  cd LubSport
  cp .env.example .env        # NAJPIERW (Windows PowerShell: Copy-Item .env.example .env)
  npm install
  npm run db:migrate          # baza + dane testowe
  npm run dev                 # http://localhost:3000
  npm test                    # 7 testów musi przejść
  ```
- [ ] Wszyscy czytają [SUMMARY.md](SUMMARY.md) (5 min) i przechodzą razem **kontrakt API** (tabela 1.3 w [KROK_PO_KROKU.md](KROK_PO_KROKU.md)). Od teraz kształtu odpowiedzi nie zmieniamy bez uzgodnienia.
- [ ] **Test sieci:** laptop C (`npm run dev:lan`) + tablet w tej samej sieci → na tablecie `http://<IP-laptopa>:3000`. Jeśli szkolne Wi-Fi blokuje, hotspot z telefonu.
- [ ] Ustalacie kanał komunikacji. D pilnuje czasu i punktów kontrolnych.

Każdy edytuje **tylko swoje pliki** (lista przy każdej osobie). Cudzy plik zmieniamy dopiero po napisaniu na czacie. Commity po angielsku, w formacie Conventional Commits (`feat:`, `fix:`…), małe i często, `git pull` przed `git push`.

---

## A: backend rdzenia

**Twoje pliki:** `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/db.ts`, `src/lib/slots.ts`, `src/lib/reservations.ts`, `src/app/api/facilities/…`, `reservations/…`, `school-blocks/…`, `series/…`

**Już zrobione ✅:** projekt Next.js, Prisma 6 + SQLite, schemat, migracja `init`, seed, `db.ts`, skrypt `npm run reset-demo`.

1. **Godz. 1–3: sloty**
   - [ ] `overlaps(aFrom, aTo, bFrom, bTo)` w `src/lib/slots.ts` + test w `slots.test.ts` (na niej stoi wszystko).
   - [ ] Generator slotów 1h, 06:00–22:00, 7 dni od `start`. Stan: `szkola` (nachodzi na `SchoolBlock` po `weekday` **albo** `date`), `zajety` (rezerwacja `OCZEKUJE`/`OPLACONA`), inaczej `wolny`.
2. **Godz. 3–6: pierwsze endpointy dla B**
   - [ ] `GET /api/facilities`: lista obiektów (**bez `secret`!**).
   - [ ] `GET /api/facilities/:id/week?start=YYYY-MM-DD`: sloty tygodnia.
   - [ ] Daj znać B, że może przepiąć się z udawanych danych.
3. **Godz. 6–10: rezerwacja i płatność (S1, S2)**
   - [ ] `expireOverdue()` w `reservations.ts`: `OCZEKUJE` z minionym `expiresAt` → `WYGASLA`. Wywoływana na początku **każdego** endpointu rezerwacji i slotów.
   - [ ] `POST /api/reservations`: ponowne sprawdzenie kolizji ze szkołą i rezerwacjami, 409 przy kolizji, inaczej `OCZEKUJE` z `expiresAt = now + EXPIRY_SECONDS`.
   - [ ] `GET /api/reservations/:id`: status, `expiresAt`, `pin?`, obiekt, termin.
   - [ ] `POST /api/reservations/:id/pay`: tylko z `OCZEKUJE` i przed `expiresAt` → `OPLACONA` + `pin = generatePin(…, "jednorazowy")`.
   - [ ] `POST /api/reservations/:id/abandon` → `WYGASLA`.
   - **Gotowe, gdy:** przez `curl`/Thunder Client: rezerwacja → płatność → PIN; nieopłacona po 60 s ma `WYGASLA`.
4. **Godz. 10–15: serie klubowe (S4)**
   - [ ] `POST /api/series`: seria z losowym 6-cyfrowym PIN-em, **unikalnym w obrębie obiektu**. Format PIN-u uzgodnij z C.
   - [ ] Endpoint do odczytu serii trenera dla ekranu B (np. `GET /api/series?club=…`), uzgodnij z B.
5. **Godz. 15–18: szkoła zmienia plan (S3)**
   - [ ] `POST /api/school-blocks`: zapisuje blokadę, kolidujące rezerwacje `OCZEKUJE`/`OPLACONA` → `ANULOWANA`, zwraca `{block, cancelled}`.
   - [ ] Daj znać C: anulowane PIN-y trafiają do `revoked` w `sync`.
6. **Godz. 18–24**
   - [ ] Pomoc tam, gdzie się sypie (zwykle B lub C).
   - [ ] Dla D: lista danych testowych do README (obiekty, PIN trenera `246810`, niska bateria `orlik-2-brama`).
   - [ ] Po zamrożeniu: tylko poprawki.

---

## B: frontend mieszkańca i dyrektora

**Twoje pliki:** `src/app/page.tsx`, `src/app/obiekty/[id]/page.tsx`, `src/app/platnosc/[id]/page.tsx`, `src/app/dyrektor/page.tsx`, ekran trenera (np. `src/app/trener/page.tsx`), wspólne komponenty UI (np. `src/components/…`), `src/app/layout.tsx`, `globals.css`

1. **Godz. 1–3: makiety na udawanych danych**
   - [ ] Strona „Zaloguj jako…”: 4 przyciski (Mieszkaniec Anna, Trener KS Siatkarz, Dyrektor, Operator MOSiR). Rola trafia do `localStorage`, przekierowanie na odpowiedni ekran (operator → `/operator`, to strona D).
   - [ ] Lista obiektów i **siatka tygodnia** na tablicy w pliku. Kolory: szary = szkoła, zielony = wolny, czerwony = zajęty.
2. **Godz. 3–6: płatność i bilet (dalej na udawanych danych)**
   - [ ] `/platnosc/[id]`: obiekt, termin, cena, **odliczanie** do `expiresAt`, przyciski „Zapłać” i „Porzuć”.
   - [ ] **Bilet:** duży PIN, obiekt, data, godziny, lista zamków na ścieżce („Brama, Zaplecze sanitarne”).
3. **Godz. 6–10: podpięcie API od A (S1, S2)**
   - [ ] Siatka z `GET /api/facilities/:id/week`.
   - [ ] Klik w zielony slot → `POST /api/reservations` → przejście na `/platnosc/:id` (obsłuż 409: „Ktoś właśnie zajął ten termin”).
   - [ ] Strona płatności odpytuje `GET /api/reservations/:id` co 2 s; przy `WYGASLA`: „Rezerwacja wygasła, slot wrócił do puli”.
   - **Gotowe, gdy:** cały S1 i S2 da się przeklikać w przeglądarce.
4. **Godz. 10–15: trener i dyrektor**
   - [ ] Ekran trenera: „Twój kod: 246810, wt i czw 18:00–19:30, do 31.01”.
   - [ ] Panel dyrektora: lista blokad obiektu + formularz (data, od, do, powód) → `POST /api/school-blocks`.
5. **Godz. 15–18: skutki blokady (S3)**
   - [ ] Po dodaniu blokady: „Anulowano N rezerwacji” z listą.
6. **Godz. 18–20: szlif**
   - [ ] Spójny wygląd, logo „LubSport”, **bilet czytelny na telefonie** (sprawdź na prawdziwym telefonie).
7. **Godz. 20–24**
   - [ ] Tylko poprawki. Na próbach demo klikasz kroki 1 i 5 skryptu.

---

## C: kody i kłódka

**Twoje pliki:** `src/lib/codes.ts`, `src/lib/codes.test.ts`, `src/app/lock/[id]/page.tsx` (+ komponenty kłódki), `src/app/api/locks/…`

**Już zrobione ✅:** `generatePin`, `verifyPin`, `isSchoolTime` z 7 testami (`npm test`). Masz więc przewagę czasową: zaczynasz od razu od symulatora.

1. **Godz. 1–5: symulator kłódki v1**
   - [ ] `/lock/[id]`: wygląd urządzenia (ciemna obudowa), wyświetlacz, klawiatura 0–9, „C”, „OK”.
   - [ ] Dioda: zielona 3 s przy otwarciu, czerwona przy odmowie, **z powodem** na wyświetlaczu („Kod nieważny”, „Trwają lekcje”, „Zablokowano na 5 min”).
   - [ ] Dźwięk (`AudioContext` beep).
   - [ ] Stan w `localStorage` według Załącznika B w [KROK_PO_KROKU.md](KROK_PO_KROKU.md). Na razie sekret i plan szkoły wpisane na sztywno.
2. **Godz. 5–10: logika w kłódce**
   - [ ] **Zegar demo:** `datetime-local` + przycisk „Teraz”; czas = `Date.now() + clockOffsetMs`.
   - [ ] Weryfikacja przez `verifyPin`; licznik błędów, po 5 blokada na 5 min i zdarzenie `BLOKADA`.
   - [ ] Każda próba → zdarzenie w kolejce (`OTWARCIE` / `ODMOWA`).
3. **Godz. 10–15: połączenie z systemem**
   - [ ] `POST /api/locks/:id/sync`: przyjmuje `{events, battery}`, woła `processEvents` od D, zapisuje `battery` i `lastSyncAt`, zwraca `{facilityId, secret, schoolBlocks, series, revoked}` (`revoked` = PIN-y rezerwacji `ANULOWANA`).
   - [ ] Duży przełącznik **„Zasięg: ON/OFF”**. Online: sync co 3 s; offline: zdarzenia czekają, na ekranie „N zdarzeń czeka na zasięg”.
   - **Gotowe, gdy:** PIN z biletu otwiera `orlik-husarska-brama` przy wyłączonym zasięgu; na `sala-1-wejscie` jest odrzucony; o złej godzinie też.
4. **Godz. 15–18: scenariusze dodatkowe**
   - [ ] Kod trenera: PIN z `series` działa tylko w dni z `weekdays` i w godzinach `from–to` (S4). Logika jest już w `verifyPin`; trzeba zamienić `weekdays: "2,4"` z bazy na `[2, 4]`.
   - [ ] Suwak baterii 0–100, wartość idzie przy sync (S7).
   - [ ] Z A: format PIN-u serii.
5. **Godz. 18–20: szlif**
   - [ ] Kłódka ładnie wygląda na tablecie w pełnym ekranie (F11 / „dodaj do ekranu głównego”).
6. **Godz. 20–24**
   - [ ] Poprawki. Na próbach demo obsługujesz tablet (kroki 2, 3, 6, 8 skryptu).
   - [ ] Przygotuj odpowiedź na „a co, jak ktoś zgadnie kod?” i „jak unieważnić kod offline?” (sekcja Bezpieczeństwo w [SUMMARY.md](SUMMARY.md)).

---

## D: operator, README, pitch

**Twoje pliki:** `src/lib/alerts.ts`, `src/app/api/operator/…`, `src/app/operator/page.tsx`, `README.md`, slajdy

**Już zrobione ✅:** dane do seeda (5 obiektów, zamki, blokady, seria KS Siatkarz, bateria 35% na `orlik-2-brama`).

1. **Godz. 1–6: alerty i panel v1**
   - [ ] `alerts.ts`: `processEvents(lockId, events, battery)` zapisuje `Event`-y i tworzy `Alert`: przy `BLOKADA` → `ZGADYWANIE_KODU`; przy `battery < 20` → `NISKA_BATERIA` (najwyżej jeden otwarty alert baterii na zamek). **C potrzebuje tej funkcji do godz. 10.**
   - [ ] `/operator`: tabela zamków (obiekt, zamek, bateria, < 20% na czerwono, ostatnia synchronizacja, bieżąca rezerwacja).
2. **Godz. 6–10: API operatora + slajdy**
   - [ ] `GET /api/operator/overview`: obiekty, zamki, baterie, bieżące rezerwacje.
   - [ ] `GET /api/operator/alerts`: nierozwiązane alerty; przycisk „Rozwiązane” (endpoint do oznaczenia, w `api/operator/`).
   - [ ] Lista alertów w panelu odświeżana co 3 s.
   - [ ] Slajdy: same tytuły (problem, rozwiązanie, schemat, demo, decyzje, następny krok).
3. **Godz. 10–15: kod serwisowy i „błąd serwera”**
   - [ ] „Wydaj kod serwisowy” → `POST /api/operator/service-code {facilityId}` → `generatePin(…, "serwis")` dla bieżącego kwadransu, `to = from + 30`. Okienko z dużym PIN-em i „ważny do HH:MM”.
   - [ ] Przycisk **„Symulacja błędu serwera”**: własny endpoint w `api/operator/` generuje kod jednorazowy na godziny lekcji z pominięciem walidacji. Tylko do demo: kłódka i tak go odrzuci („Trwają lekcje”).
   - [ ] README: sekcje „Uruchomienie” i „Dane testowe”.
4. **Godz. 15–18: sprawdzenie end-to-end**
   - [ ] S6: 5 złych PIN-ów w kłódce → alert w panelu w ~3 s.
   - [ ] S7: suwak baterii na 18% → alert „Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A”.
5. **Godz. 18–20**
   - [ ] Wszystkie slajdy w wersji roboczej, w tym schemat architektury z [PLAN.md](PLAN.md).
6. **Godz. 20–24: oddanie**
   - [ ] README: opis problemu i rozwiązania, **decyzje projektowe** (4 punkty z Fazy 7 w [KROK_PO_KROKU.md](KROK_PO_KROKU.md)), bezpieczeństwo, testy.
   - [ ] Prowadzisz **2 próby demo** z zegarem (godz. ~21 i ~23), notujesz, co się sypie.
   - [ ] Pilnujesz ostatniego push **przed terminem** i sprawdzasz, że świeży `git clone` się uruchamia.

---

## Kto na kogo czeka (przekazania)

| Kiedy | Od → do | Co | Jeśli się spóźnia |
|---|---|---|---|
| godz. ~6 | A → B | `GET /api/facilities` i `/week` | B dalej na udawanych danych |
| godz. ~8 | A → B | rezerwacja, `pay`, `abandon`, `GET reservation` | B pomaga A |
| godz. ~10 | D → C | `processEvents` z `alerts.ts` | C robi sync bez alertów, D dopina później |
| godz. ~10 | A ↔ C | format PIN-u serii | stały PIN z seeda (`246810`) |
| godz. ~15 | A → C | anulowane rezerwacje (`ANULOWANA`) dla `revoked` | `revoked = []`, S3 tylko na slajdzie |
| godz. ~15 | A → B | `POST /api/school-blocks` z `cancelled` | panel dyrektora wycinamy (plan cięć) |
| godz. ~12–20 | wszyscy → D | zrzuty ekranu i 1–2 zdania o swojej części do README i slajdów | D pisze sam z kodu |

## Punkty kontrolne (prowadzi D)

| Godz. | Co sprawdzamy | Jeśli nie działa |
|---|---|---|
| 6 | stand-up 10 min: co działa, co blokuje | przesunięcie ludzi |
| **10** | S1 i S2 klikalne od początku do końca | B i D pomagają A; wycinamy panel dyrektora, S3, serie, dźwięk |
| **15** | PIN z biletu otwiera kłódkę offline | sync „na sztywno” (sekret w kodzie), alerty pokazujemy w samej kłódce |
| **20** | zamrożenie funkcji | to, co się sypie, wypada z demo i idzie na slajd jako „następny krok” |
| 21 i 23 | pełne próby demo | poprawki tylko tego, co wyszło na próbie |

## Na pitchu (~3 min demo)

| Krok | Kto | Co |
|---|---|---|
| intro | D | problem i rozwiązanie w 30 s |
| 1 | B | Anna rezerwuje Orlik, płaci, dostaje PIN |
| 2–3 | C | tablet: zasięg OFF, PIN otwiera bramę; na sali odmowa |
| 4 | D | „Symulacja błędu serwera” → kłódka: „Trwają lekcje” |
| 5 | B | rezerwacja bez płatności wygasa po 60 s |
| 6–7 | C → D | 5 złych PIN-ów i bateria 18% → alerty; kod serwisowy otwiera |
| 8 | C | kod trenera: wtorek tak, środa nie |
| pytania | C (technika), A (dane i zasady), D (prowadzi) | |
