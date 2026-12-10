# LubSport: podsumowanie projektu (kontekst dla LLM-ów)

> Ten plik ma dać modelowi (i nowej osobie) pełny obraz w 5 minut: **co budujemy, dla kogo, dlaczego tak i co już jest**.
> Zasady pracy w repo: [AGENTS.md](../AGENTS.md) · Koncepcja ze schematami: [PLAN.md](PLAN.md) · Plan wykonania i kontrakt API: [KROK_PO_KROKU.md](KROK_PO_KROKU.md) · Kto co robi: [PODZIAL_ZADAN.md](PODZIAL_ZADAN.md)

## 1. Kontekst: hackathon „Sport po dzwonku”

- Organizatorzy: **MOSiR Lublin × Techni Schools**. Zespół 4-osobowy, **24h kodowania** (2 dni wydarzenia). Na koniec pitch przed jury; dobry projekt może otworzyć rozmowę o stażu w MOSiR.
- Problem: szkolne obiekty sportowe w Lublinie stoją po lekcjach puste. Pilotaż obejmuje **5 obiektów: 1 basen, 2 Orliki, 2 sale gimnastyczne**. **Szkoła jest właścicielem** obiektu, a **MOSiR operatorem po godzinach**. Cel gminy: **+50% wykorzystania popołudni**.
- Mieszkaniec ma zarezerwować obiekt, zapłacić w telefonie i wejść **kodem**, bez woźnego i bez kluczy. Wzorem jest zdalne centrum dyspozytorskie z Tarnowskich Gór (12 → 3 etaty).
- Wymagania z dokumentu wyzwania:
  - obowiązkowy rdzeń: **01 kalendarz szkoła/operator** + **02 rezerwacja i płatność z blokadą 15 min**;
  - do tego 1–2 rozszerzenia z **03–06**: 03 dostęp i kody, 04 log zdarzeń / odpowiedzialność za obiekt, 05 zdalne centrum dyspozytorskie (alerty, bateria, domofon), 06 raport dla gminy;
  - **sprzętu nie kupujemy, zamki, światło i domofon symulujemy programowo**;
  - jury woli **jeden przepływ od początku do końca** niż dużo ekranów;
  - kod przechodzi **automatyczną analizę** (testy jednostkowe się liczą);
  - README musi zawierać **decyzje projektowe**, a pitch ma ich bronić;
  - PRD MOSiR wymaga bezpieczeństwa transmisji do zamków (AES-128 / SHA); zamki referencyjne to typ **TTLock** (kody czasowe offline).

### Scenariusze testowe z wyzwania

| Kod | Scenariusz | U nas |
|---|---|---|
| S1 | Rezerwacja → płatność → kod dostępu | ✅ rdzeń |
| S2 | Porzucona płatność: rezerwacja wygasa, slot wraca | ✅ rdzeń |
| S3 | Szkoła zmienia plan, kolidujące rezerwacje trzeba anulować | ✅ dodatek (panel dyrektora) |
| S4 | Klub/trener na cały semestr, stałe godziny | ✅ kod cykliczny |
| S5 | Szkoda wykryta po fakcie: kto odpowiada | ❌ poza zakresem (byłaby to koncepcja K5 z check-inem) |
| S6 | Ktoś zgaduje kod (błędne próby) | ✅ blokada + alert |
| S7 | Niska bateria zamka / awaria: kod serwisowy | ✅ alert + kod serwisowy 15 min |
| S8, S9 | (oświetlenie, domofon, dodatkowe scenariusze z dokumentu) | ❌ poza zakresem |

**Nigdy nie wycinamy S1, S2 ani działania PIN-u offline.** To jest serce projektu.

## 2. Wybrana koncepcja: „Kod bez zasięgu”

Rozważano 5 koncepcji: K1 kody offline, K2 centrum dyspozytorskie, K3 kalendarz warstwowy, K4 zapełnianie pustych slotów, K5 check-in i odpowiedzialność za szkody. **Wybrano K1 na solidnym rdzeniu 01–02**, bo:
- daje najmocniejszą odpowiedź na pytanie jury „co, gdy technologia zawodzi?”,
- jest realna: tak działają kody czasowe TTLock,
- logikę da się w 100% przetestować jednostkowo,
- ma najniższe ryzyko czasowe dla zespołu bez doświadczenia ze sprzętem.

### Jak to działa

1. **Wspólny sekret.** Serwer i każda kłódka obiektu znają ten sam losowy `secret` (w produkcji wgrywany przy montażu).
2. **PIN = HMAC.** Po opłaceniu rezerwacji serwer liczy `PIN = HMAC-SHA256(secret, "facilityId|date|from|to|type") → pierwsze 4 bajty → mod 1 000 000 → 6 cyfr`.
3. **Kłódka nie zna rezerwacji.** Po wpisaniu PIN-u sprawdza wszystkie okna czasowe obejmujące „teraz” (krok 15 min, maks. 4h, kilkaset HMAC-ów, milisekundy). Jeśli któreś daje ten sam PIN, otwiera. **Nic nie trzeba do niej wysyłać, działa bez zasięgu.**
4. **Bezpiecznik dyrektora.** Kłódka ma zapisany plan lekcji i w godzinach szkolnych odrzuca każdy kod oprócz serwisowego („Trwają lekcje”), **nawet gdy serwer się pomyli**. Ta sama reguła obowiązuje na serwerze przy rezerwacji.
5. **PIN tylko po płatności.** Nieopłacona rezerwacja wygasa po 15 min (na demo 60 s) i **nigdy nie miała kodu**, więc nie ma czego unieważniać (S2).
6. **Ścieżka dostępu.** PIN jest liczony z `facilityId`, więc otwiera wszystkie zamki swojego obiektu (np. brama + zaplecze sanitarne Orlika), ale nic poza nim.
7. **Synchronizacja, gdy jest zasięg.** Kłódka wysyła log zdarzeń i stan baterii, a dostaje plan szkoły, kody cykliczne i listę unieważnionych PIN-ów (`revoked`).

### Rodzaje kodów

| Kod | Dla kogo | Jak | Offline |
|---|---|---|---|
| jednorazowy | mieszkaniec | HMAC z datą i godzinami rezerwacji | ✅ |
| cykliczny | trener/klub (S4) | stały 6-cyfrowy PIN + dni tygodnia i godziny, ważny w semestrze | ⚠️ po 1. synchronizacji |
| serwisowy | operator (S7) | HMAC z typem `serwis`, okno 15–30 min, działa też w godzinach lekcji | ✅ |

### Bezpieczeństwo (odpowiedzi na pytania jury)
- Szansa trafienia 6 cyfr przy kilkuset ważnych dziś oknach ≈ 0,05% na próbę; **po 5 błędach klawiatura blokuje się na 5 min i operator dostaje alert** (S6).
- W produkcji transmisja do zamków przez AES-128 (zgodnie z PRD); u nas symulator.
- RODO: tylko imię (i e-mail), żadnych danych kart.
- **Świadome ograniczenie:** unieważnienie kodu offline nie jest natychmiastowe. Lista `revoked` dociera do kłódki przy najbliższej synchronizacji.

## 3. Role w systemie (użytkownicy)

| Rola | Co robi | Ekran |
|---|---|---|
| Mieszkaniec (np. „Anna”) | przegląda tydzień obiektu, rezerwuje, płaci (mock), dostaje bilet z PIN-em | aplikacja mobilna; plan B w przeglądarce: `/obiekty/[id]`, `/zamowienie/[id]`, `/moje` |
| Trener (KS Siatkarz) | widzi swój stały kod i godziny | `/trener` |
| Dyrektor szkoły | dodaje blokady (dzień otwarty, remont); widzi przed zapisem, kogo odwoła; lista odwołanych | `/dyrektor` |
| Operator MOSiR (dyspozytor) | mapa Lublina ze stanem zamków, baterie, alerty; wydaje kod serwisowy | `/operator` |
| Kłódka (symulator na tablecie) | klawiatura PIN, dioda, przełącznik zasięgu, suwak baterii, zegar demo | `/lock/[id]` |

Strona `/` jest dla jury (czym jest projekt) i do logowania personelu. Logowanie: **e-mail i hasło** (Auth.js na stronie,
token Bearer w aplikacji mobilnej; jedna tabela kont z rolami). Na demo przyciski „Szybkie logowanie” (`DEMO_QUICK_LOGIN=1`).
Szczegóły: [WDROZENIE.md](../WDROZENIE.md#logowanie-personelu-na-stronie).

## 4. Architektura

```
[mieszkaniec]  [dyrektor]  [operator MOSiR]      ← Next.js (strony w src/app)
        \           |           /
         ▼          ▼          ▼
     API (Next.js route handlers, src/app/api)  +  Prisma 6 + SQLite (prisma/dev.db)
     - rezerwacje, sloty, wygasanie "leniwe"
     - src/lib/codes.ts: generatePin
     - zdarzenia → reguły alertów
                 ▲                 │
   log + bateria │ (gdy online)    │ plan szkoły, kody cykliczne, revoked
                 │                 ▼
        [SYMULATOR KŁÓDKI /lock/[id], tablet]
        - ten sam src/lib/codes.ts: verifyPin (działa offline)
        - własny stan w localStorage, kolejka zdarzeń
```

- **Jeden projekt Next.js** (frontend + API), **jedna baza SQLite**, wszystko zewnętrzne (płatności, OAuth, zamki) jako mock.
- **Symulator kłódki to osobna „aplikacja” z własnym stanem.** Przełącznik „Zasięg OFF” naprawdę odcina go od API.
- **`src/lib/codes.ts` jest współdzielony** przez serwer i przeglądarkę. Dlatego HMAC liczymy przez `@noble/hashes`: `crypto.subtle` nie działa na tablecie otwartym przez `http://192.168…`.

### Model danych (`prisma/schema.prisma`)
`Facility` (obiekt + `secret` + cena/h) → `Lock` (zamek na ścieżce, bateria, ostatni sync) · `SchoolBlock` (lekcje/remonty: `weekday` albo `date`, `from`–`to`) · `Reservation` (status, `expiresAt`, `pin?`) · `Series` (klub na semestr, stały PIN) · `Event` (log z kłódki) · `Alert` (zgadywanie kodu, niska bateria).
Daty `"YYYY-MM-DD"`, godziny `"HH:MM"`, statusy jako polskie stringi (`OCZEKUJE | OPLACONA | WYGASLA | ANULOWANA | ZAKONCZONA`).

### Przepływ rezerwacji
```
wybrane sloty → POST /api/orders → OCZEKUJE (expiresAt = now + EXPIRY_SECONDS)
   ├─ „Zapłać”  → OPLACONA + PIN (generatePin) → bilet → po czasie ZAKONCZONA
   ├─ „Porzuć” / minął czas → WYGASLA (slot wolny, PIN nigdy nie powstał)
   └─ dyrektor dodaje blokadę → ANULOWANA (PIN trafia na listę revoked)
```
Wygasanie jest **„leniwe”**: `expireOverdue()` na początku każdego endpointu rezerwacji i slotów, bez crona.

## 5. Dane demo (seed)

- Obiekty: `basen-1` (25 zł/h), `orlik-husarska`, `orlik-2` (80 zł/h), `sala-1`, `sala-2` (100 zł/h).
- Zamki: Orlik → Brama, Zaplecze sanitarne; Sala → Wejście, Szatnia, Sala; Basen → Kołowrót, Szafka. Id np. `orlik-husarska-brama`, `sala-1-wejscie`.
- Lekcje pn–pt 08:00–15:00 wszędzie; SKS śr 15:00–16:30 na `sala-1`.
- Seria KS Siatkarz: `sala-1`, wt i czw 18:00–19:30, PIN **`246810`**.
- `orlik-2-brama` ma baterię 35% (na demo suwakiem do 18% → alert).
- Sekrety obiektów są losowane przy każdym seedzie, więc PIN-y zmieniają się po `npm run reset-demo`.

## 6. Demo na pitchu (~3 min)

1. Anna rezerwuje Orlik przy Husarskiej, wt 19:00–20:00, płaci i dostaje PIN (S1).
2. Tablet-kłódka: zegar wt 19:05, **Zasięg OFF**, PIN → zielono. *„Kłódka nie pytała serwera.”*
3. Ten sam PIN na zamku sali → odmowa. *„Kod otwiera tylko swoją ścieżkę.”*
4. „Symulacja błędu serwera” wydaje kod na godziny lekcji → kłódka: „Trwają lekcje”. *„Lekcje są chronione w samym zamku.”*
5. Rezerwacja bez płatności → po 60 s „wygasła”, slot znów wolny (S2).
6. 5 złych PIN-ów → alert u operatora (S6); bateria 18% → alert (S7).
7. Kod serwisowy 15 min → otwiera. *„Plan B bez jechania z kluczem.”*
8. Kod trenera: wt 18:30 otwiera, śr 18:30 nie (S4).

Hasło: *„Wchodzisz bez kluczy, szkoła śpi spokojnie, a kod działa nawet bez zasięgu.”*

## 7. Czego świadomie NIE robimy

Prawdziwe płatności (PayU/P24), prawdziwe OAuth, Wallet / Google Pay, raport dla gminy, mapa, maile i SMS-y, import planu lekcji z CSV, fizyczna kłódka (ESP32 tylko jako opcja „jeśli zostanie czas”, raczej nie), natychmiastowe unieważnianie offline, check-in ze zdjęciem (K5), lista oczekujących i dynamiczny cennik (K4).

## 8. Stan repo i źródła prawdy

**Gotowe:** szkielet Next.js 16 + Prisma 6 + SQLite, schemat i migracja, seed, `src/lib/db.ts`, `src/lib/codes.ts` z testami (`npm test`), dokumentacja.
**Do zrobienia:** wszystkie strony i endpointy API (fazy 2–7 w [KROK_PO_KROKU.md](KROK_PO_KROKU.md), rozpisane na osoby A–D w [PODZIAL_ZADAN.md](PODZIAL_ZADAN.md)).

Gdy dokumenty się różnią, obowiązuje kolejność: **kod w repo → [KROK_PO_KROKU.md](KROK_PO_KROKU.md) (kontrakt API, tabela 1.3) → [AGENTS.md](../AGENTS.md) → [PLAN.md](PLAN.md)**.
PLAN.md to wcześniejsza wersja koncepcji. Te miejsca są w nim nieaktualne:
- endpoint płatności to `POST /api/orders/:id/pay` i `/abandon` (nie `/api/payments/...`);
- wygasanie jest „leniwe”, bez joba co minutę;
- okna kodów mają krok 15 min, nie 30;
- podział ról się zmienił: obowiązuje [PODZIAL_ZADAN.md](PODZIAL_ZADAN.md) (B ma prostsze zadania i nie występuje na pitchu, D koduje alerty i API operatora oraz prowadzi pitch, strona płatności jest u A, ekran operatora u C).

## 9. Słowniczek (PL → w kodzie)

| PL | W kodzie |
|---|---|
| obiekt (Orlik, sala, basen) | `Facility` |
| zamek / kłódka | `Lock`, strona `/lock/[id]` |
| blokada szkolna, plan lekcji | `SchoolBlock` |
| rezerwacja | `Reservation` |
| seria klubowa, kod cykliczny | `Series`, typ `"cykliczny"` |
| kod jednorazowy / serwisowy | `CodeType = "jednorazowy" \| "serwis"` |
| zdarzenie (otwarcie, odmowa, blokada, bateria) | `Event`, `OTWARCIE \| ODMOWA \| BLOKADA \| BATERIA` |
| alert (zgadywanie kodu, niska bateria) | `Alert`, `ZGADYWANIE_KODU \| NISKA_BATERIA` |
| bezpiecznik dyrektora | `isSchoolTime()` w `verifyPin()` + walidacja na serwerze |
| lista unieważnień | `revoked` (z `/api/locks/:id/sync`) |
| zegar demo | `clockOffsetMs` w stanie symulatora |
