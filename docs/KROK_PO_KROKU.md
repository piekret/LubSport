# LubSport: plan wykonania krok po kroku (24h, 4 osoby)

> Projekt: **LubSport**. Ten plik mówi **co, kto i w jakiej kolejności** robi.
> Źródło: sesja planowania zespołu (Claude Code). Koncepcja i uzasadnienie: [PLAN.md](PLAN.md); skrót koncepcji jest w [AGENTS.md](../AGENTS.md).
>
> **Stan repo:** Faza 2 dla A i C jest już zrobiona (projekt Next.js, Prisma 6 + SQLite, schemat z 1.2, migracja `init`, `src/lib/db.ts`, `src/lib/codes.ts` z testami, seed z danymi D). Zostało: wszystko od Fazy 2 B/D dalej.

**Role:** **A** backend + przepływ rezerwacji (z płatnością) · **B** proste ekrany (mniejsze doświadczenie, bez pitchu) · **C** kody, kłódka, ekran operatora · **D** alerty, API operatora, README, pitch

> **Kto co robi i w jakiej kolejności: obowiązuje [PODZIAL_ZADAN.md](PODZIAL_ZADAN.md).** Ten plik opisuje fazy i szczegóły techniczne; przydziały poniżej są z nim zgodne.

**Najważniejsza zasada:** w 10. godzinie scenariusze S1 (rezerwacja → płatność → PIN) i S2 (porzucona płatność) muszą działać od początku do końca. Wszystko inne jest dodatkiem.

---

## Faza 0: przed startem (30 min, wszyscy)

- [ ] Każdy ma **Node.js 20+** (`node -v`), VS Code i konto GitHub.
- [ ] A zakłada repo na GitHubie i dodaje resztę jako współpracowników.
- [ ] **Test sieci z tabletem lub telefonem:** laptop i tablet w tej samej sieci; na laptopie `npm run dev:lan`, a na tablecie `http://<IP-laptopa>:3000`.
  Szkolne Wi-Fi często blokuje połączenia między urządzeniami. Wtedy **hotspot z telefonu** i oba urządzenia do niego. Sprawdźcie to teraz, nie na pitchu.
- [ ] Ustalcie jeden kanał komunikacji (Discord/Messenger) i kto pilnuje czasu (D).

---

## Faza 1: kontrakt (godz. 0–1, wszyscy razem przy jednym ekranie)

Cel: każdy wie, jakie dane istnieją i jakie są adresy API, więc może pracować równolegle.

### 1.1 Stack (bez dyskusji, decyzja zapada tu)
- **Next.js (App Router) + TypeScript**: frontend i API w jednym projekcie.
- **Prisma 6 + SQLite**: baza w jednym pliku, bez instalowania serwera.
  ⚠️ Zostajemy na **wersji 6** (`prisma@6`). Wersja 7 zmieniła konfigurację SQLite i zje wam godzinę.
- **@noble/hashes**: HMAC w czystym JS, działa identycznie na serwerze i w przeglądarce tabletu.
  ⚠️ Nie używajcie `crypto.subtle` w przeglądarce: na tablecie otwartym przez `http://192.168…` po prostu nie istnieje (działa tylko na https/localhost).
- **Vitest**: testy modułu kodów.
- **Tailwind**: szybkie style.

### 1.2 Model danych
Jest już w [`prisma/schema.prisma`](../prisma/schema.prisma): `Facility`, `Lock`, `SchoolBlock`, `Reservation`, `Series`, `Event`, `Alert`.
Statusy trzymamy jako `String`, bo SQLite w Prisma nie lubi enumów. Godziny jako tekst `"HH:MM"`, daty jako `"YYYY-MM-DD"`: najprostsze i bez problemów ze strefami czasowymi.

- `Reservation.status`: `OCZEKUJE | OPLACONA | WYGASLA | ANULOWANA | ZAKONCZONA`
- `Reservation.pin`: powstaje **dopiero po płatności**
- `SchoolBlock`: `weekday` (1=pon … 7=nd, cotygodniowe) **albo** `date` (jednorazowe)
- `Series.weekdays`: `"2,4"` = wtorek i czwartek
- `Event.type`: `OTWARCIE | ODMOWA | BLOKADA | BATERIA`
- `Alert.kind`: `ZGADYWANIE_KODU | NISKA_BATERIA`

### 1.3 Endpointy (kontrakt, nie zmieniamy bez uzgodnienia)

Wszystkie trasy przyjmujące JSON odrzucają ciało większe niż ~100 KB: **413** `{error: "Za duże żądanie"}` (`src/lib/body.ts`).
Sync zamka przyjmuje najwyżej 500 zdarzeń naraz, więcej → 413.

| Metoda i adres | Zwraca | Autor |
|---|---|---|
| `GET /api/facilities` | lista obiektów | A |
| `GET /api/facilities/:id/week?start=2026-12-14` | sloty tygodnia: `{date, from, to, state: "szkola"\|"wolny"\|"zajety"}` | A |
| ~~`GET /api/reservations?user=Anna`~~ | **usunięte**: zwracało PIN-y każdemu, kto zgadł imię. `/moje` czyta teraz `GET /api/me` (konto z logowania) | B |
| `POST /api/orders` `{facilityId, userName, slots: [{date, from, to}]}` | `{id, expiresAt}`; sąsiednie godziny łączone w jedną rezerwację, wszystko albo nic (409); termin dalej niż 30 dni od dziś → 400; 429 + `Retry-After` po 10 próbach z IP w 10 min albo przy 2 nieopłaconych zamówieniach z tego IP / konta | C |
| `GET /api/orders/:id` | `{id, status, expiresAt, userName, total, facility, items: [{id, date, from, to, price, status, pin?}]}` | C |
| `POST /api/orders/:id/pay` | zamówienie z PIN-ami przy każdej pozycji; 409, gdy wygasło. Rezerwacje z `accountId`: po odpowiedzi mail z PIN-ami, godzinami i zamkami (błąd maila nie psuje płatności); 429 po 10 żądaniach z IP w 10 min | C (mail: A) |
| `POST /api/orders/:id/abandon` | zamówienie, pozycje `OCZEKUJE` → `WYGASLA`; 429 po 10 żądaniach z IP w 10 min | C |
| `GET /api/school-blocks?facilityId=` | blokady obiektu (cotygodniowe i jednorazowe); konto DYREKTOR, OPERATOR albo TRENER | A |
| `POST /api/school-blocks` `{facilityId, date, from, to, reason}` | `{block, cancelled: Reservation[]}`; odwołanym z `accountId` mail „Szkoła zajęła termin, rezerwacja odwołana” (błąd maila nie cofa blokady) | A |
| `DELETE /api/school-blocks/:id` (tylko jednorazowe, od dziś) | `{id}`; 409 dla planu lekcji i minionych | A |
| `POST /api/series` | seria z PIN-em trenera | A + C |
| `POST /api/locks/:id/sync` `{events, battery}` (zdarzenie: `{id, type, detail, at}`); **nagłówek `Authorization: Bearer <klucz zamka>`** albo zalogowany operator (symulator) | 401 bez klucza / zły klucz (bez żadnych danych); `{facilityId, facilityName, lockName, secret, battery, schoolBlocks, series, revoked, issuedAt}`; ustawia `lastSeenAt` (kontakt), **nie** `lastSyncAt`; zdarzenie z `id`, które zamek już przysłał, jest pomijane (ponowienie nie dubluje logu ani alertu) | C + A |
| `POST /api/locks/:id/sync/ack` `{issuedAt}`; ten sam nagłówek co sync | 401 bez klucza; `{id, lastSyncAt}`; zamek wysyła po zapisaniu danych z sync. `lastSyncAt = issuedAt`, tylko w przód (stare i powtórzone ack nie cofają czasu); 404 nieznany zamek, 400 zła data | A |
| `GET /api/facilities/:id/locks` | `{planChangedAt, locks: [{id, name, lastSyncAt}]}`; konto DYREKTOR; bez sekretu | A |
| `GET /api/operator/overview` | obiekty, zamki, baterie, bieżące rezerwacje | D |
| `GET /api/operator/alerts` | nierozwiązane alerty | D |
| `POST /api/operator/service-code` `{facilityId}` | `{pin, validUntil}` | D |
| `POST /api/operator/alerts/:id/resolve` | alert z `resolved: true` | D |
| `POST /api/operator/simulate-error` `{facilityId}` | `{pin}`: kod na godziny lekcji, tylko do demo | D |
| `GET /api/series?club=…` | seria trenera (PIN, dni, godziny, ważność) | A |
| `GET /api/facilities` (dodane pola) | każdy obiekt ma też `district`, `lat`, `lng` (mapa w aplikacji mobilnej) | C |
| `POST /api/auth/register` `{email, password}` | 201 `{email, needsVerification: true}`, mail z 6-cyfrowym kodem; 409, gdy konto już potwierdzone; 502, gdy mail nie wyszedł. **Bez potwierdzania maili** (`EMAIL_VERIFICATION=off` albo brak `RESEND_API_KEY`): 201 `{email, needsVerification: false, token, account}`, konto aktywne od razu, a `login` potwierdza stare niepotwierdzone konto; 429 po 5 próbach na adres albo 10 z IP w 10 min | C |
| `POST /api/auth/verify` `{email, code}` | `{token, account: {id, email, role, clubName}}`; 400 zły kod (max 5 prób, kod ważny 15 min) | C |
| `POST /api/auth/login` `{email, password}` | `{token, account: {id, email, role, clubName}}`; 401 złe dane; 403 `{needsVerification: true}` i nowy kod, gdy konto niepotwierdzone; 429 + `Retry-After` po 5 nieudanych próbach z IP na adres, 30 na adres albo 20 z IP w 10 min | C |
| `POST /api/auth/resend` `{email}` | 200 zawsze (nie zdradza, czy konto istnieje); 429 przez 30 s po poprzednim | C |
| `POST /api/auth/logout` (nagłówek `Authorization: Bearer <token>`) | `{ok: true}`, sesja usunięta | C |
| `GET /api/me` (Bearer albo ciasteczko sesji strony; token aplikacji ważny 30 dni od logowania, potem 401) | `{account: {id, email, role, clubName}, reservations: [{id, orderId, facility: {id, name, type, district, locks}, date, from, to, price, status, expiresAt, pin?, refund, cancelledAt, cancelledBy}]}`; 401 bez sesji | C, B |
| `POST /api/orders` z nagłówkiem `Authorization: Bearer` (albo ciasteczkiem strony) | jak wyżej, ale `userName` = e-mail konta, a rezerwacje dostają `accountId`; zły token → 401 | C |
| `POST /api/me/reservations/:id/cancel` (Bearer albo ciasteczko sesji strony) | odwołanie opłaconej rezerwacji przez mieszkańca: `{id, status: "ANULOWANA", price, refund, fee, feePercent}`; zwrot wg `src/lib/refund.ts` (100% do 24 h przed, potem coraz mniej, min. 20%); `cancelledBy = "MIESZKANIEC"`, mail z potwierdzeniem i kwotą; PIN trafia do `revoked`; 401 bez logowania, 404 cudza, 409 po starcie / nieopłacona | C |
| `/api/staff-auth/*` (Auth.js) | logowanie na stronie: `GET …/csrf`, `POST …/callback/haslo` `{email, password}`, `POST …/callback/demo` `{role}` (tylko `DEMO_QUICK_LOGIN=1`), `GET …/session`, `POST …/signout` | B |
| `GET /api/school-blocks/preview?facilityId=&date=&from=&to=` (DYREKTOR) | `{reservations: [{id, userName, from, to, price, status}]}`: kogo odwoła blokada, nic nie zapisuje | B |
| `GET /api/school-blocks/cancelled?facilityId=` (DYREKTOR) | `[{id, facilityId, facilityName, userName, date, from, to, price}]`: odwołane przez szkołę (`cancelledBy` ≠ `MIESZKANIEC`), od najnowszych | B |
| `GET /api/operator/overview` (dodane pola) | każdy obiekt ma też `district`, `lat`, `lng` (mapa operatora) | B |

Role kont (`Account.role`, String): `MIESZKANIEC` (domyślna przy rejestracji) `| DYREKTOR | OPERATOR | TRENER`; trener ma też `clubName`.
**Włączone od 10.12 (gałąź `feat/staff-web`):** panele webowe logują się przez Auth.js (ciasteczko), a API paneli sprawdza rolę przez `requireStaff(request, [role…])` z `src/lib/session.ts` (token Bearer **albo** ciasteczko): brak logowania → **401**, inna rola → **403**.
Blokady: `POST`/`DELETE` i `preview`/`cancelled` tylko DYREKTOR, `GET` także OPERATOR i TRENER. `/api/operator/*`: OPERATOR. `GET /api/series`: TRENER (tylko klub z konta), OPERATOR, DYREKTOR; `POST`: OPERATOR.
`requireRole(request, role)` z `src/lib/auth.ts` zostaje dla endpointów tylko z tokenem.
Konta demo zakłada seed i `npm run db:staff` (bez kasowania bazy): `dyrektor@`, `operator@`, `trener@`, `anna@lubsport.test`, hasło `DEMO_PASSWORD`, domyślnie `lubsport-demo`. Szczegóły i wdrożenie: [WDROZENIE.md](../WDROZENIE.md#logowanie-personelu-na-stronie).
Stary przepływ pojedynczej rezerwacji (`POST /api/reservations`, `/api/reservations/:id`, `/pay`, `/abandon`, strona `/platnosc/[id]`) usunięty: rezerwacje powstają tylko przez `/api/orders`.

### 1.4 Struktura projektu i kto jest właścicielem plików
```
LubSport/
├── prisma/schema.prisma, seed.ts         ← A (dane do seeda pisze D)
├── src/lib/codes.ts, codes.test.ts       ← C
├── src/lib/db.ts, slots.ts, reservations.ts  ← A
├── src/lib/alerts.ts                     ← D
├── src/app/api/facilities/…, reservations/…, school-blocks/…, series/…  ← A
├── src/app/api/locks/…                   ← C
├── src/app/api/operator/…                ← D
├── src/app/page.tsx                      ← B (zaloguj jako…)
├── src/app/obiekty/[id]/page.tsx         ← B (siatka tygodnia)
├── src/app/zamowienie/[id]/page.tsx      ← C (mock płatności zamówienia, odliczanie, odpytywanie)
├── src/components/Bilet.tsx              ← B (bilet z PIN-em, używa go A)
├── src/app/trener/page.tsx               ← B
├── src/app/dyrektor/page.tsx             ← B
├── src/app/lock/[id]/page.tsx            ← C (symulator kłódki)
├── src/app/operator/page.tsx             ← C (ekran; dane z API D)
└── README.md                             ← D
```
Każdy edytuje **tylko swoje pliki**. Gdy trzeba zmienić cudzy, najpierw pisze na czacie.

---

## Faza 2: szkielet (godz. 1–2)

### A: zakłada projekt ✅ zrobione
- [x] Next.js + Prisma 6 + @noble/hashes + Vitest + tsx.
- [x] Model z 1.2, migracja `init`.
- [x] Seed skonfigurowany w `prisma.config.ts` (`migrations.seed`).
- [x] `src/lib/db.ts` (jeden współdzielony `PrismaClient`).
- [ ] Commit + push. Reszta: `git clone`, `npm i`, `cp .env.example .env`, `npx prisma migrate dev`.

**Gotowe, gdy:** `npm run dev` działa u wszystkich.

### B: makiety ekranów na sztywnych danych
- [ ] Strona „Zaloguj jako…”: 4 przyciski (Mieszkaniec Anna, Trener KS Siatkarz, Dyrektor, Operator MOSiR). Rola trafia do `localStorage`.
- [ ] Siatka tygodnia na **udawanych danych** (tablica w pliku). Kolory: szary = szkoła, zielony = wolny, czerwony = zajęty.

### C: moduł kodów ✅ zrobione
- [x] `src/lib/codes.ts` + testy (opis w **Załączniku A**).
- [x] `npm test` przechodzi.

### D: dane do seeda + szkic prezentacji
- [x] Dane w `prisma/seed.ts`:
  - 5 obiektów: `basen-1`, `orlik-husarska`, `orlik-2`, `sala-1`, `sala-2` (nazwy szkół ogólne: „Szkoła Podstawowa A” itd.), każdy z losowym `secret` i ceną (Orlik 80 zł/h, sala 100 zł/h, basen 25 zł/h).
  - Zamki: Orlik → Brama + Zaplecze sanitarne; Sala → Wejście + Szatnia + Sala; Basen → Kołowrót + Szafka.
  - Blokady: pn–pt 08:00–15:00 dla wszystkich; dodatkowo śr 15:00–16:30 SKS na `sala-1`.
  - Kilka rezerwacji z przeszłości (do panelu operatora) i jedna seria KS Siatkarz (wt, czw 18:00–19:30, `sala-1`, PIN `246810`).
  - Bateria `orlik-2-brama` = 35 (żeby na demo zejść do 18%).
- [ ] Szkic slajdów: same tytuły (problem, rozwiązanie, schemat, demo, decyzje, następny krok).

---

## Faza 3: rdzeń (godz. 2–10) → S1 i S2

### A: logika rezerwacji
- [ ] `slots.ts`: generuje sloty 1h od 06:00 do 22:00 dla 7 dni; stan = `szkola`, jeśli nachodzi na `SchoolBlock` (po `weekday` **albo** `date`); `zajety`, jeśli nachodzi na rezerwację `OCZEKUJE`/`OPLACONA`; inaczej `wolny`.
- [ ] Funkcja `overlaps(aFrom, aTo, bFrom, bTo)`: na niej stoi wszystko, więc test jednostkowy.
- [ ] `POST /api/reservations`: **ponownie** sprawdza kolizję ze szkołą i rezerwacjami (nie ufa frontendowi). Przy kolizji 409. Inaczej status `OCZEKUJE`, `expiresAt = now + EXPIRY_SECONDS` (w `.env`: 900 na co dzień, **60 na demo**).
- [ ] **Wygasanie „leniwe”:** funkcja `expireOverdue()` (zmienia `OCZEKUJE` z minionym `expiresAt` na `WYGASLA`) wywoływana na początku **każdego** endpointu rezerwacji i slotów. Bez crona, bez workerów, zawsze działa.
- [ ] `pay`: tylko z `OCZEKUJE` i przed `expiresAt` → `OPLACONA` + `pin = generatePin(…, "jednorazowy")`.
- [ ] `abandon`: `WYGASLA`.

**Gotowe, gdy:** przez `curl`/Thunder Client da się zrobić rezerwację, opłacić ją i dostać PIN, a nieopłacona po 60 s ma status `WYGASLA`.

### A: strona płatności (godz. 8–10)
- [ ] **Strona płatności:** nazwa obiektu, termin, cena, **odliczanie** do `expiresAt`, przyciski „Zapłać” i „Porzuć”. Co 2 s odpytuje `GET /api/reservations/:id`; gdy status `WYGASLA`, pokazuje „Rezerwacja wygasła, slot wrócił do puli”.
- [ ] Po zapłacie pokazuje komponent `Bilet` od B.

### B: ekrany rezerwacji
- [ ] Lista obiektów → siatka tygodnia z API A (pod koniec fazy).
- [ ] Klik w zielony slot → `POST /api/reservations` → przejście na `/platnosc/:id`.
- [ ] Komponent **`Bilet`**: duży PIN, obiekt, data, godziny, lista zamków na ścieżce („Brama, Zaplecze sanitarne”).

**Gotowe, gdy:** cały S1 i S2 można przeklikać w przeglądarce.

### C: symulator kłódki, wersja 1
- [ ] `/lock/[id]`: wygląd urządzenia (ciemna obudowa), wyświetlacz, klawiatura 0–9, „C” (kasuj), „OK”.
- [ ] Dioda: zielona 3 s przy otwarciu, czerwona przy odmowie, z **powodem** na wyświetlaczu („Kod nieważny”, „Trwają lekcje”, „Zablokowano na 5 min”).
- [ ] Dźwięk (prosty `AudioContext` beep albo plik mp3).
- [ ] Stan kłódki w `localStorage` (opis w **Załączniku B**).
- [ ] Na razie sekret i plan szkoły wpisane na sztywno, a sync dochodzi w fazie 4.

### D: alerty + API operatora
- [ ] `alerts.ts`: `processEvents(lockId, events, battery)` zapisuje zdarzenia i tworzy alert przy `BLOKADA` (5 błędów) i przy `battery < 20` (tylko jeden otwarty alert baterii na zamek). Testy w `alerts.test.ts`.
- [ ] `GET /api/operator/overview` (obiekty, zamki, baterie, ostatnia synchronizacja, bieżące rezerwacje), `GET /api/operator/alerts`, `POST /api/operator/alerts/:id/resolve`.

### ✅ Godzina 10: punkt kontrolny (wszyscy, 15 min)
- Pełne przeklikanie S1 i S2 na jednym laptopie.
- **Jeśli nie działa:** C i D pomagają A, a funkcje fazy 5 lecą do kosza (patrz „Plan cięć”).

---

## Faza 4: kłódka połączona z systemem (godz. 10–15)

### C
- [ ] `POST /api/locks/:id/sync`: przyjmuje `{events, battery}`, woła `processEvents` od D (pomija zdarzenia o znanym `id`), zapisuje `battery` i `lastSeenAt`, zwraca `{facilityId, secret, schoolBlocks, series, revoked, issuedAt}` (`revoked` = PIN-y rezerwacji `ANULOWANA`, `issuedAt` = czas odczytu planu z bazy).
- [ ] `POST /api/locks/:id/sync/ack` `{issuedAt}`: zamek potwierdza zapis; dopiero to ustawia `lastSyncAt` (= `issuedAt`, tylko w przód). Panel dyrektora pokazuje ten czas przy każdym zamku.
- [ ] W symulatorze: gdy **online**, sync co 3 s; gdy **offline**, zdarzenia czekają w kolejce.
- [ ] Przełącznik **„Zasięg: ON/OFF”** (duży, widoczny na scenie).
- [ ] **Zegar demo:** pole `datetime-local` + przycisk „Teraz”. Kłódka liczy czas jako `Date.now() + offset`.
- [ ] Weryfikacja przez `verifyPin` z Załącznika A; licznik błędów i blokada 5 min po 5 błędach.

**Gotowe, gdy:** PIN z biletu otwiera bramę Orlika przy wyłączonym zasięgu; na zamku `sala-1-wejscie` ten sam PIN jest odrzucony; o złej godzinie też jest odrzucony.

### A
- [ ] `POST /api/series` + ekran trenera u B: trener widzi swój stały PIN i godziny.
- [ ] PIN serii: losowe 6 cyfr, **unikalne** w obrębie obiektu.

### B
- [ ] Ekran trenera: „Twój kod: 246810, wt i czw 18:00–19:30, do 31.01” (najpierw na sztywno, potem z API A).

### D
- [ ] `POST /api/operator/service-code` → `generatePin(…, "serwis")` dla bieżącego 15-minutowego okna; zwraca `{pin, validUntil}`.
- [ ] `POST /api/operator/simulate-error` (**„Symulacja błędu serwera”**): generuje kod jednorazowy na godziny lekcji z pominięciem walidacji. Służy wyłącznie do pokazania na demo, że kłódka i tak go odrzuci („Trwają lekcje”).
- [ ] Zaczyna README (sekcja „Uruchomienie” i „Dane testowe”).

---

## Faza 5: scenariusze dodatkowe (godz. 15–18) → S4, S6, S7

- [ ] **C:** kod cykliczny w kłódce: PIN z listy `series` działa tylko w dni z `weekdays` i w godzinach `from–to` (S4).
- [ ] **C:** suwak baterii w symulatorze (0–100), wartość idzie przy sync (S7).
- [ ] **C:** ekran `/operator`: tabela zamków (bateria < 20% na czerwono, ostatnia synchronizacja, bieżąca rezerwacja), alerty odświeżane co 3 s z przyciskiem „Rozwiązane”, przyciski „Wydaj kod serwisowy” i „Symulacja błędu serwera” (endpointy D).
- [ ] **B:** panel dyrektora: lista blokad obiektu + formularz dodania blokady (data, od, do, powód).
- [ ] **D:** sprawdzenie end-to-end: 5 złych PIN-ów → alert w panelu w ciągu ~3 s (S6); bateria 18% → alert „Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A” (S7).
- [ ] **A:** `POST /api/school-blocks` anuluje kolidujące rezerwacje (`ANULOWANA`) i zwraca je w odpowiedzi; PIN trafia do `revoked` (S3).
- [ ] **B:** po dodaniu blokady dyrektor widzi „Anulowano 2 rezerwacje” z listą.

---

## Faza 6: szlif (godz. 18–20)

- [ ] **B:** spójny wygląd, logo „LubSport”, widok mobilny biletu (otwórzcie na telefonie!).
- [ ] **C:** obudowa kłódki ładnie wygląda na tablecie w pełnym ekranie (F11 / „dodaj do ekranu głównego”).
- [x] **A:** `npm run reset-demo`, czyli skrypt, który czyści bazę i odpala seed. Przed każdą próbą demo stan jest ten sam.
  Seed pod demo: Anna ma opłacony Orlik przy Husarskiej 19:00–20:00 w dniu `DEMO_DATE` z `.env` (puste = dziś; PIN wypisuje się w konsoli) oraz rezerwację `ANULOWANA` przez festyn szkolny w najbliższą sobotę po dniu demo, 10:00–14:00.
- [ ] **D:** wszystkie slajdy w wersji roboczej.

### 🧊 Godzina 20: ZAMROŻENIE FUNKCJI
Od teraz żadnych nowych funkcji. Tylko poprawki błędów, README, slajdy i próby.

---

## Faza 7: oddanie (godz. 20–24)

### README (D, reszta poprawia)
- [ ] Opis problemu i rozwiązania (5 zdań + schemat architektury).
- [ ] **Uruchomienie:** `npm i`, `cp .env.example .env`, `npx prisma migrate dev`, `npm run reset-demo`, `npm run dev:lan`, adres kłódki na tablecie.
- [ ] Dane testowe: obiekty, role, PIN trenera, które baterie są niskie.
- [ ] **Decyzje projektowe** (wymagane przez organizatorów):
  1. *Czas szkoły a czas operatora:* blokady szkoły mają pierwszeństwo, są sprawdzane na serwerze **i** w kłódce (bezpiecznik dyrektora).
  2. *Generowanie i unieważnianie kodów:* HMAC z sekretu obiektu i okna czasowego; PIN powstaje dopiero po płatności; unieważnienie przez listę `revoked` przy synchronizacji.
  3. *Gdy technologia zawodzi:* kłódka działa offline, kod serwisowy 15 min, kolejka zdarzeń wysyłana po odzyskaniu zasięgu.
  4. *Z czego zrezygnowaliśmy:* natychmiastowe unieważnienie offline, prawdziwe OAuth i płatności, Wallet, raport dla gminy.
- [ ] Bezpieczeństwo: 6 cyfr + blokada po 5 próbach, AES-128 do zamków w produkcji (zgodnie z PRD), RODO: tylko imię i e-mail, brak danych kart.
- [ ] Testy: `npm test`.

### Próby demo (wszyscy)
- [ ] Próba 1 (godz. ~21): z zegarem, notujecie, co się sypie.
- [ ] Poprawki.
- [ ] Próba 2 (godz. ~23): na docelowym sprzęcie (laptop + tablet + hotspot).
- [ ] Ostatni commit i push **przed terminem**, sprawdzenie, że świeży `git clone` się uruchamia.

---

## Skrypt demo (~3 min)

| # | Kto | Co pokazujemy | Co mówimy |
|---|---|---|---|
| 1 | A | Anna rezerwuje Orlik przy Husarskiej, wt 19:00–20:00, płaci, dostaje PIN | „Bez dzwonienia do szkoły, 30 sekund.” |
| 2 | C | Tablet: zegar wt 19:05, **Zasięg OFF**, wpisuje PIN, zielono | „Kłódka nie pytała serwera. Sama sprawdziła kod.” |
| 3 | C | Ten sam PIN na zamku sali, odmowa | „Kod otwiera tylko swoją ścieżkę, nie całą szkołę.” |
| 4 | A | „Symulacja błędu serwera”: kod na wtorek 10:00, kłódka odmawia: „Trwają lekcje” | „Nawet gdy system się pomyli, lekcje są chronione w samym zamku.” |
| 5 | A | Druga rezerwacja bez płatności → po 60 s „wygasła”, slot zielony | „Nieopłacona rezerwacja nigdy nie dostała kodu.” |
| 6 | C | 5 złych PIN-ów → alert w panelu; bateria 18% → alert i zadanie | „Dyspozytor widzi wszystko na jednym ekranie.” |
| 7 | A → C | Kod serwisowy 15 min → otwiera | „Plan B bez jechania z kluczem.” |
| 8 | C | Kod trenera: wt 18:30 otwiera, śr 18:30 nie | „Klub ma jeden kod na cały semestr, tylko w swoich godzinach.” |

---

## Plan cięć (gdy brakuje czasu)

| Opóźnienie | Wycinamy (od góry) |
|---|---|
| W godz. 10 rdzeń nie działa | panel dyrektora, S3, serie klubowe, dźwięk kłódki |
| W godz. 15 kłódka nie działa z API | sync zostaje „na sztywno” (sekret w kodzie), alerty pokazujemy w samej kłódce |
| W godz. 20 coś się sypie | wyłączcie tę funkcję z demo i powiedzcie o niej na slajdzie jako o „następnym kroku” |

**Nigdy nie wycinamy:** S1, S2, PIN offline. To jest serce projektu.

---

## Załącznik A: moduł kodów

Kod jest w [`src/lib/codes.ts`](../src/lib/codes.ts), testy w [`src/lib/codes.test.ts`](../src/lib/codes.test.ts) (`npm test`).

- `generatePin(secret, facilityId, date, from, to, type)`: 6 cyfr z `HMAC-SHA256(secret, "facilityId|date|from|to|type")`.
- `verifyPin({secret, facilityId, pin, now, schoolBlocks, series, revoked})`: kolejno lista unieważnionych → kod cykliczny trenera → wszystkie okna HMAC (krok 15 min, maks. 4h), które obejmują „teraz”. W godzinach szkolnych kod inny niż serwisowy jest odrzucany („Trwają lekcje”).
- `isSchoolTime(now, blocks)`, pomocnicze `toMin`, `toHHMM`, `toDate`, `weekday` (1=pon … 7=nd).

Uwagi:
- Pętla „to” zaczyna od najbliższej wielokrotności 15 min większej niż „teraz”, więc sprawdza tylko okna, które **jeszcze trwają**. To kilkaset HMAC-ów, czyli milisekundy.
  (Wersja z pierwotnego planu startowała od `t + 1` i nie rozpoznawała kodów, gdy „teraz” wypadało na pełnym kwadransie, np. 10:15. Poprawione, jest na to test.)
- **Kod serwisowy:** `from` = bieżący kwadrans, `to` = `from + 30` (ważny 15–30 min).
- **Tolerancja wejścia** (opcjonalnie): wpuszczać 10 min przed startem, czyli wywołać weryfikację także dla `now + 10 min`.

---

## Załącznik B: stan symulatora kłódki (`localStorage`)

```ts
interface LockState {
  lockId: string;            // z adresu /lock/[id]
  facilityId: string;        // z pierwszego sync ("montaż")
  secret: string;            // z pierwszego sync; w produkcji wgrany fabrycznie
  online: boolean;           // przełącznik "Zasięg"
  battery: number;           // suwak
  clockOffsetMs: number;     // zegar demo: teraz = Date.now() + offset
  failCount: number;         // błędne próby z rzędu
  lockedUntil: number | null;// blokada po 5 błędach
  schoolBlocks: TimeBlock[]; // z ostatniego sync
  series: SeriesCode[];      // z ostatniego sync
  revoked: string[];         // z ostatniego sync
  queue: { id: string; type: string; detail: string; at: string }[]; // zdarzenia czekające na wysłanie
  ackPending: string | null; // issuedAt z zapisanego sync, którego serwer jeszcze nie potwierdził
}
```
**Pętla kłódki:**
1. Wciśnięto „OK” → jeśli `lockedUntil > teraz`: odmowa „Zablokowano”.
2. `verifyPin(...)` → przy sukcesie: zielono, `failCount = 0`, zdarzenie `OTWARCIE`; przy porażce: czerwono z powodem, `failCount++`, zdarzenie `ODMOWA`.
3. Przy `failCount === 5`: `lockedUntil = teraz + 5 min`, zdarzenie `BLOKADA`.
4. Co 3 s, jeśli `online` (i od razu po włączeniu zasięgu): `POST /api/locks/:id/sync` z `queue` i `battery`. Po udanej odpowiedzi: zapis planu/serii/`revoked` do `localStorage`, usunięcie z `queue` tylko wysłanych zdarzeń, `ackPending = issuedAt`. Przy błędzie dane i kolejka zostają bez zmian, ponowienie za 3 s.
5. Po zapisie: `POST /api/locks/:id/sync/ack {issuedAt}`; po sukcesie `ackPending = null`, po błędzie ponowienie przy następnym sync. Przełącznik demo „Zerwij następną synchronizację” odrzuca jedną odpowiedź (bez zapisu i ack): następna próba wysyła tę samą kolejkę, a serwer pomija znane zdarzenia.
6. Na ekranie zawsze: nazwa zamku, zegar (z offsetem), bateria, ikona zasięgu, liczba zdarzeń w kolejce („3 zdarzenia czekają na zasięg”). Ten licznik świetnie pokazuje tryb offline na scenie.

---

## Ściąga komend

```bash
npm run dev:lan        # next dev -H 0.0.0.0 (dostęp z tabletu)
npm run db:migrate     # prisma migrate dev
npm run db:seed        # prisma db seed
npm run reset-demo     # czyści bazę + seed (przed każdą próbą demo)
npm run db:studio      # podgląd bazy w przeglądarce
npm test               # vitest run
```
IP laptopa: Windows `ipconfig` (pole „Adres IPv4”), Mac `ipconfig getifaddr en0`. Na tablecie: `http://<IP>:3000/lock/orlik-husarska-brama` (zaloguj się jako operator: symulator synchronizuje się na jego sesji, bez klucza zamka).
