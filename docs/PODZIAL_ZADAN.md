# LubSport: kto co robi (4 osoby, 24h)

> Lista zadań **dla każdej osoby osobno**, w kolejności wykonania. Szczegóły techniczne (Załączniki A i B, kontrakt API) są w [KROK_PO_KROKU.md](KROK_PO_KROKU.md); kontekst projektu w [SUMMARY.md](SUMMARY.md).
> **Kto co robi: obowiązuje ten plik.** Godziny liczymy od startu kodowania (godz. 0). ✅ = już zrobione w repo.

## Skład zespołu

| Rola | Osoba | Doświadczenie | Zakres | Na pitchu |
|---|---|---|---|---|
| **A** backend + przepływ rezerwacji | _(wpisz imię)_ | doświadczona | API rezerwacji i slotów, wygasanie, **strona płatności**, serie, blokady szkoły | klika demo (rezerwacja, panel operatora), pytania o dane i zasady |
| **B** proste ekrany | _(wpisz imię)_ | **mniejsze** | logowanie „jako…”, lista obiektów, siatka tygodnia, bilet, ekran trenera, panel dyrektora, wygląd | **bez pitchu** |
| **C** kody, kłódka, panel operatora | _(wpisz imię)_ | doświadczona | `codes.ts` ✅, symulator kłódki, synchronizacja, **ekran** panelu operatora | obsługuje tablet, pytania techniczne |
| **D** alerty, API operatora, pitch | _(wpisz imię)_ | doświadczona | `alerts.ts`, **API** operatora, kod serwisowy, README, slajdy, czas | **prowadzi pitch** |

**Jak wyrównany jest workload:**
- **A i C** kodują przez cały czas.
- **D** ma mniej kodu, ale trudniejszy (reguły alertów, kod serwisowy, endpointy). Mniej kodu wyrównuje pitch, README i slajdy.
- **B** ma ekrany bez logiki biznesowej: wyświetla dane z gotowego API i wysyła proste formularze. Każde zadanie B ma kogoś do pomocy i plan awaryjny, więc nic krytycznego nie wisi tylko na B.

---

## Oś czasu w skrócie

| Godz. | A | B | C | D |
|---|---|---|---|---|
| 0–1 | **wszyscy:** start, kontrakt, test sieci z tabletem | ← | ← | ← |
| 1–5 | `overlaps`, `slots.ts`, `GET facilities` i `/week` | logowanie, lista obiektów, siatka na udawanych danych | symulator kłódki v1 (UI, klawiatura, dioda) | `alerts.ts` + testy, szkic slajdów |
| 5–10 | rezerwacja, `pay`, `abandon`, wygasanie, **strona płatności** | siatka z API, klik w slot, komponent `Bilet` | zegar demo, `verifyPin`, blokada po 5 błędach | `GET overview`, `GET alerts`, oznaczanie alertu |
| **10** | 🏁 **punkt kontrolny: S1 i S2 działają w przeglądarce** | ← | ← | ← |
| 10–15 | `series` (zapis + odczyt), pomoc B | ekran trenera | `sync`, przełącznik zasięgu, kolejka zdarzeń | kod serwisowy, „błąd serwera”, README start |
| **15** | 🏁 **punkt kontrolny: PIN z biletu otwiera kłódkę offline** | ← | ← | ← |
| 15–18 | `school-blocks` + anulowanie (S3) | panel dyrektora | ekran `/operator`, kod trenera i bateria w kłódce | test S6/S7 end-to-end, slajdy |
| 18–20 | `reset-demo` ✅, pomoc innym | wygląd, logo, bilet na telefonie | pełny ekran na tablecie | slajdy, skrypt demo, zapasowe wideo demo |
| **20** | 🧊 **zamrożenie funkcji** | ← | ← | ← |
| 20–24 | poprawki, dane do README | poprawki UI, testowanie aplikacji | poprawki kłódki | README, 2× próba demo, pilnowanie oddania |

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

## A: backend + przepływ rezerwacji (doświadczona)

**Twoje pliki:** `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/db.ts`, `src/lib/slots.ts`, `src/lib/reservations.ts`, `src/app/api/facilities/…`, `reservations/…`, `school-blocks/…`, `series/…`, `src/app/platnosc/[id]/page.tsx`

**Już zrobione ✅:** projekt Next.js, Prisma 6 + SQLite, schemat, migracja `init`, seed, `db.ts`, skrypt `npm run reset-demo`.

Odpowiadasz za kamień milowy z 10. godziny: **S1 i S2 od początku do końca**.

1. **Godz. 1–3: sloty**
   - [ ] `overlaps(aFrom, aTo, bFrom, bTo)` w `src/lib/slots.ts` + test w `slots.test.ts` (na niej stoi wszystko).
   - [ ] Generator slotów 1h, 06:00–22:00, 7 dni od `start`. Stan: `szkola` (nachodzi na `SchoolBlock` po `weekday` **albo** `date`), `zajety` (rezerwacja `OCZEKUJE`/`OPLACONA`), inaczej `wolny`.
2. **Godz. 3–5: pierwsze endpointy dla B**
   - [ ] `GET /api/facilities`: lista obiektów (**bez `secret`!**).
   - [ ] `GET /api/facilities/:id/week?start=YYYY-MM-DD`: sloty tygodnia.
   - [ ] Pokaż B, jak wywołać te endpointy (przykład `fetch` + jak wygląda odpowiedź).
3. **Godz. 5–8: rezerwacja i płatność (S1, S2)**
   - [ ] `expireOverdue()` w `reservations.ts`: `OCZEKUJE` z minionym `expiresAt` → `WYGASLA`. Wywoływana na początku **każdego** endpointu rezerwacji i slotów.
   - [ ] `POST /api/reservations`: ponowne sprawdzenie kolizji ze szkołą i rezerwacjami, 409 przy kolizji, inaczej `OCZEKUJE` z `expiresAt = now + EXPIRY_SECONDS`.
   - [ ] `GET /api/reservations/:id`, `POST /api/reservations/:id/pay` (tylko z `OCZEKUJE` i przed `expiresAt` → `OPLACONA` + `pin = generatePin(…, "jednorazowy")`), `POST /api/reservations/:id/abandon` → `WYGASLA`.
4. **Godz. 8–10: strona płatności**
   - [ ] `/platnosc/[id]`: obiekt, termin, cena, **odliczanie** do `expiresAt`, „Zapłać” i „Porzuć”; odpytywanie `GET /api/reservations/:id` co 2 s; przy `WYGASLA` komunikat „Rezerwacja wygasła, slot wrócił do puli”.
   - [ ] Po zapłacie pokazuje komponent `Bilet` od B (do czasu, aż B go skończy, wystarczy duży PIN w `<div>`).
   - **Gotowe, gdy:** cały S1 i S2 da się przeklikać w przeglądarce; nieopłacona rezerwacja po 60 s ma `WYGASLA`.
5. **Godz. 10–15: serie klubowe (S4) + pomoc B**
   - [ ] `POST /api/series`: seria z losowym 6-cyfrowym PIN-em, **unikalnym w obrębie obiektu**.
   - [ ] `GET /api/series?club=…` (albo podobny) dla ekranu trenera B.
   - [ ] Godzina na pomoc B (podpięcie siatki, kliknięcie w slot), jeśli tego potrzebuje.
6. **Godz. 15–18: szkoła zmienia plan (S3)**
   - [ ] `POST /api/school-blocks`: zapisuje blokadę, kolidujące rezerwacje `OCZEKUJE`/`OPLACONA` → `ANULOWANA`, zwraca `{block, cancelled}`.
   - [ ] Daj znać C: anulowane PIN-y trafiają do `revoked` w `sync`.
7. **Godz. 18–24**
   - [ ] Pomoc tam, gdzie się sypie. Dla D: dane testowe do README (obiekty, PIN trenera `246810`, niska bateria `orlik-2-brama`).
   - [ ] Po zamrożeniu: tylko poprawki. Na demo klikasz kroki 1, 4, 5 i 7.

---

## B: proste ekrany (mniejsze doświadczenie, bez pitchu)

**Twoje pliki:** `src/app/page.tsx`, `src/app/obiekty/[id]/page.tsx`, `src/app/trener/page.tsx`, `src/app/dyrektor/page.tsx`, `src/components/Bilet.tsx` (i inne proste komponenty w `src/components/`), `src/app/layout.tsx`, `src/app/globals.css`

**Zasady dla Ciebie:**
- Twoje ekrany **tylko wyświetlają dane i wysyłają formularze**. Nie piszesz logiki biznesowej ani endpointów, to robią A i D.
- **Zawsze zaczynasz od udawanych danych** (tablica w pliku), a do API przepinasz się, gdy A albo D powie, że endpoint działa.
- Utknąłeś na ponad 20 minut? Pisz do **A** (dane, API) albo **C** (React, wygląd). To normalne, a nie porażka.
- Pomoc AI: otwórz repo w Claude Code / Cursor. Agent czyta [AGENTS.md](../AGENTS.md) i zna projekt. Proś go o jeden ekran naraz i sprawdzaj w przeglądarce, czy działa.
- Każdą stronę, która używa `useState`, `useEffect` albo `onClick`, zaczynasz od linii `"use client";`.

1. **Godz. 1–3: logowanie i lista obiektów**
   - [ ] Strona `/`: „Zaloguj jako…” z 4 przyciskami (Mieszkaniec Anna, Trener KS Siatkarz, Dyrektor, Operator MOSiR). Kliknięcie zapisuje rolę w `localStorage` i przenosi: mieszkaniec → lista obiektów, trener → `/trener`, dyrektor → `/dyrektor`, operator → `/operator`.
   - [ ] Lista 5 obiektów (nazwa, typ, cena za godzinę) jako karty z linkiem do `/obiekty/[id]`. Na razie dane z tablicy w pliku.
2. **Godz. 3–6: siatka tygodnia na udawanych danych**
   - [ ] `/obiekty/[id]`: tabela, w której kolumny to dni, a wiersze godziny 06:00–22:00. Kolory: szary = szkoła, zielony = wolny, czerwony = zajęty.
   - [ ] Udawane dane mają ten sam kształt co odpowiedź API: `{date, from, to, state}`.
3. **Godz. 6–10: siatka z API i bilet**
   - [ ] Zamiana udawanych danych na `fetch("/api/facilities/" + id + "/week?start=…")`. A pokaże, jak to zrobić.
   - [ ] Klik w zielony slot → `POST /api/reservations` → przejście na `/platnosc/<id>` (strona A). Przy błędzie 409: komunikat „Ktoś właśnie zajął ten termin”.
   - [ ] Komponent `Bilet` (`src/components/Bilet.tsx`): dostaje gotowe dane (`pin`, nazwa obiektu, data, godziny, lista zamków) i tylko je ładnie wyświetla. **Duży PIN**, czytelny na telefonie. Użyje go A na stronie płatności.
4. **Godz. 10–15: ekran trenera**
   - [ ] `/trener`: „Twój kod: 246810, wt i czw 18:00–19:30, ważny do 31.01”. Najpierw wpisane na sztywno, potem z endpointu serii od A (jeśli zdąży).
5. **Godz. 15–18: panel dyrektora**
   - [ ] `/dyrektor`: formularz (obiekt, data, od, do, powód) → `POST /api/school-blocks`.
   - [ ] Pod formularzem komunikat z odpowiedzi: „Anulowano N rezerwacji” + lista (kto, kiedy).
   - Jeśli nie zdążysz, panel dyrektora wypada z demo (plan cięć), nic się nie stanie.
6. **Godz. 18–20: wygląd**
   - [ ] Spójne kolory i odstępy, logo / nazwa „LubSport” w nagłówku, sprawdzenie wszystkich swoich ekranów **na prawdziwym telefonie**.
7. **Godz. 20–24: testowanie**
   - [ ] Poprawki swoich ekranów.
   - [ ] Przeklikujesz całą aplikację jak zwykły użytkownik i zapisujesz na czacie wszystko, co dziwnie działa. Na pitchu nie występujesz.

---

## C: kody, kłódka, ekran operatora (doświadczona)

**Twoje pliki:** `src/lib/codes.ts`, `src/lib/codes.test.ts`, `src/app/lock/[id]/page.tsx` (+ komponenty kłódki), `src/app/api/locks/…`, `src/app/operator/page.tsx`

**Już zrobione ✅:** `generatePin`, `verifyPin`, `isSchoolTime` z 7 testami (`npm test`). Dzięki temu masz czas na ekran operatora.

Odpowiadasz za kamień milowy z 15. godziny: **PIN z biletu otwiera kłódkę offline**.

1. **Godz. 1–5: symulator kłódki v1**
   - [ ] `/lock/[id]`: wygląd urządzenia (ciemna obudowa), wyświetlacz, klawiatura 0–9, „C”, „OK”.
   - [ ] Dioda: zielona 3 s przy otwarciu, czerwona przy odmowie, **z powodem** na wyświetlaczu („Kod nieważny”, „Trwają lekcje”, „Zablokowano na 5 min”). Dźwięk (`AudioContext` beep).
   - [ ] Stan w `localStorage` według Załącznika B w [KROK_PO_KROKU.md](KROK_PO_KROKU.md). Na razie sekret i plan szkoły wpisane na sztywno.
2. **Godz. 5–10: logika w kłódce**
   - [ ] **Zegar demo:** `datetime-local` + przycisk „Teraz”; czas = `Date.now() + clockOffsetMs`.
   - [ ] Weryfikacja przez `verifyPin`; licznik błędów, po 5 blokada na 5 min i zdarzenie `BLOKADA`.
   - [ ] Każda próba → zdarzenie w kolejce (`OTWARCIE` / `ODMOWA`).
   - Jeśli w 10. godzinie S1/S2 nie działa: najpierw pomagasz A.
3. **Godz. 10–15: połączenie z systemem**
   - [ ] `POST /api/locks/:id/sync`: przyjmuje `{events, battery}`, woła `processEvents` od D, zapisuje `battery` i `lastSyncAt`, zwraca `{facilityId, secret, schoolBlocks, series, revoked}` (`revoked` = PIN-y rezerwacji `ANULOWANA`; `weekdays: "2,4"` z bazy zamień na `[2, 4]`).
   - [ ] Duży przełącznik **„Zasięg: ON/OFF”**. Online: sync co 3 s; offline: zdarzenia czekają, na ekranie „N zdarzeń czeka na zasięg”.
   - **Gotowe, gdy:** PIN z biletu otwiera `orlik-husarska-brama` przy wyłączonym zasięgu; na `sala-1-wejscie` jest odrzucony; o złej godzinie też.
4. **Godz. 15–18: ekran operatora + scenariusze kłódki**
   - [ ] `/operator`: tabela zamków z `GET /api/operator/overview` (obiekt, zamek, bateria, < 20% na czerwono, ostatnia synchronizacja, bieżąca rezerwacja); lista alertów z `GET /api/operator/alerts` odświeżana co 3 s, przycisk „Rozwiązane”.
   - [ ] Przyciski „Wydaj kod serwisowy” (okienko z dużym PIN-em i „ważny do HH:MM”) i „Symulacja błędu serwera”. Oba wołają endpointy D.
   - [ ] Kod trenera w kłódce (S4) i suwak baterii 0–100 wysyłany przy sync (S7).
5. **Godz. 18–20: szlif**
   - [ ] Kłódka ładnie wygląda na tablecie w pełnym ekranie (F11 / „dodaj do ekranu głównego”).
6. **Godz. 20–24**
   - [ ] Poprawki. Na demo obsługujesz tablet (kroki 2, 3, 6, 8 skryptu).
   - [ ] Odpowiedzi na „a co, jak ktoś zgadnie kod?” i „jak unieważnić kod offline?” (sekcja Bezpieczeństwo w [SUMMARY.md](SUMMARY.md)).

---

## D: alerty, API operatora i pitch (doświadczona)

**Twoje pliki:** `src/lib/alerts.ts` (+ `alerts.test.ts`), `src/app/api/operator/…`, `README.md`, slajdy

**Już zrobione ✅:** dane do seeda (5 obiektów, zamki, blokady, seria KS Siatkarz, bateria 35% na `orlik-2-brama`).

Kodu jest mniej niż u A i C, ale to logika, na której stoją scenariusze S6 i S7. Resztę czasu zajmuje pitch, README i pilnowanie zespołu.

1. **Godz. 1–5: reguły alertów**
   - [ ] `alerts.ts`: `processEvents(lockId, events, battery)` zapisuje `Event`-y i tworzy `Alert`: przy `BLOKADA` → `ZGADYWANIE_KODU`; przy `battery < 20` → `NISKA_BATERIA` z treścią „Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A”. **Najwyżej jeden otwarty alert baterii na zamek.**
   - [ ] Testy w `alerts.test.ts` (np. dwa razy bateria 15% → nadal jeden alert). **C potrzebuje tej funkcji do godz. 10.**
   - [ ] Szkic slajdów: same tytuły (problem, rozwiązanie, schemat, demo, decyzje, następny krok).
2. **Godz. 5–10: API operatora**
   - [ ] `GET /api/operator/overview`: obiekty, zamki, baterie, `lastSyncAt`, bieżące rezerwacje (**bez `secret`**).
   - [ ] `GET /api/operator/alerts`: nierozwiązane alerty; `POST /api/operator/alerts/:id/resolve` (oznaczenie „Rozwiązane”).
   - [ ] Daj znać C, że może budować ekran `/operator`.
3. **Godz. 10–15: kody operatora + README**
   - [ ] `POST /api/operator/service-code {facilityId}` → `generatePin(…, "serwis")`: `from` = bieżący kwadrans, `to = from + 30`; zwraca `{pin, validUntil}`.
   - [ ] `POST /api/operator/simulate-error {facilityId}`: kod **jednorazowy na godziny lekcji** z pominięciem walidacji. Tylko do demo: kłódka i tak go odrzuci („Trwają lekcje”).
   - [ ] README: sekcje „Uruchomienie” i „Dane testowe”.
4. **Godz. 15–18: test end-to-end + slajdy**
   - [ ] S6: 5 złych PIN-ów w kłódce → alert w panelu w ~3 s. S7: bateria 18% → alert. Kod serwisowy otwiera kłódkę.
   - [ ] Slajdy w wersji roboczej, w tym schemat architektury z [PLAN.md](PLAN.md).
5. **Godz. 18–20: przygotowanie pitchu**
   - [ ] Skrypt demo minuta po minucie i kto co klika (tabela na dole).
   - [ ] **Zapasowe wideo demo** (nagranie ekranu całego przepływu), na wypadek gdyby na scenie padła sieć albo laptop.
6. **Godz. 20–24: oddanie**
   - [ ] README: opis problemu i rozwiązania, **decyzje projektowe** (4 punkty z Fazy 7 w [KROK_PO_KROKU.md](KROK_PO_KROKU.md)), bezpieczeństwo, testy.
   - [ ] Prowadzisz **2 próby demo** z zegarem (godz. ~21 i ~23), notujesz, co się sypie.
   - [ ] Pilnujesz ostatniego push **przed terminem** i sprawdzasz, że świeży `git clone` się uruchamia.

---

## Kto na kogo czeka (przekazania)

| Kiedy | Od → do | Co | Jeśli się spóźnia |
|---|---|---|---|
| godz. ~5 | A → B | `GET /api/facilities` i `/week` | B dalej na udawanych danych |
| godz. ~8 | A → B | `POST /api/reservations` (klik w slot) | A sam podpina kliknięcie |
| godz. ~10 | B → A | komponent `Bilet` | A pokazuje sam PIN, B podmienia później |
| godz. ~10 | D → C | `processEvents` z `alerts.ts` | C robi sync bez alertów, D dopina później |
| godz. ~10 | D → C | `GET /api/operator/overview` i `/alerts` | C buduje ekran na udawanych danych |
| godz. ~13 | A → B | odczyt serii trenera | B zostawia kod wpisany na sztywno (`246810`) |
| godz. ~15 | D → C | `service-code` i `simulate-error` | przyciski wyłączone do czasu podpięcia |
| godz. ~17 | A → B, C | `POST /api/school-blocks` i anulowane PIN-y | panel dyrektora i S3 wypadają z demo |
| godz. ~12–20 | wszyscy → D | zrzuty ekranu i 1–2 zdania o swojej części | D pisze sam z kodu |

## Punkty kontrolne (prowadzi D)

| Godz. | Co sprawdzamy | Jeśli nie działa |
|---|---|---|
| 6 | stand-up 10 min: co działa, co blokuje (zwłaszcza u B) | przesunięcie pomocy |
| **10** | S1 i S2 klikalne od początku do końca | C i D pomagają A; wycinamy panel dyrektora, S3, serie, dźwięk |
| **15** | PIN z biletu otwiera kłódkę offline | sync „na sztywno” (sekret w kodzie), alerty pokazujemy w samej kłódce |
| **20** | zamrożenie funkcji | to, co się sypie, wypada z demo i idzie na slajd jako „następny krok” |
| 21 i 23 | pełne próby demo | poprawki tylko tego, co wyszło na próbie |

## Na pitchu (~3 min demo)

D prowadzi i opowiada, A i C klikają, B nie występuje.

| Krok | Kto klika | Co | D mówi |
|---|---|---|---|
| intro | D | problem i rozwiązanie w 30 s | |
| 1 | A | Anna rezerwuje Orlik, płaci, dostaje PIN | „Bez dzwonienia do szkoły, 30 sekund.” |
| 2–3 | C | tablet: zasięg OFF, PIN otwiera bramę; na sali odmowa | „Kłódka nie pytała serwera.” |
| 4 | A | „Symulacja błędu serwera” → kłódka: „Trwają lekcje” | „Lekcje są chronione w samym zamku.” |
| 5 | A | rezerwacja bez płatności wygasa po 60 s | „Nieopłacona rezerwacja nigdy nie dostała kodu.” |
| 6 | C | 5 złych PIN-ów i bateria 18% → alerty w panelu | „Dyspozytor widzi wszystko na jednym ekranie.” |
| 7 | A | kod serwisowy → C wpisuje go na tablecie, otwiera | „Plan B bez jechania z kluczem.” |
| 8 | C | kod trenera: wtorek tak, środa nie | „Klub ma jeden kod na cały semestr.” |
| pytania | C (technika), A (dane i zasady), D (prowadzi, MOSiR i biznes) | | |
