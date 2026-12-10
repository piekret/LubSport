# LubSport („Kod bez zasięgu”) – rozpisanie koncepcji z kłódką (24h, zespół bez doświadczenia ze sprzętem)

> Plan wykonania krok po kroku: [KROK_PO_KROKU.md](KROK_PO_KROKU.md) · instrukcje dla zespołu i agentów: [AGENTS.md](../AGENTS.md)

## Krótka odpowiedź: czy budować fizyczną kłódkę?
**Moim zdaniem nie, przynajmniej nie jako część planu.** Przy zerowym doświadczeniu ESP32 w 24h oznacza: sterowniki USB na Macu, zasilanie serwa, okablowanie klawiatury i debugowanie bez wiedzy, czy winny jest kod, czy kabel. Realnie to 6–10h jednej osoby z dużą szansą, że na scenie nie zadziała. Jury i tak tego nie wymaga: w dokumencie jest wprost „sprzętu nie kupujecie, zamki symulujecie programowo”.

**Lepiej:** zrobić **przekonujący symulator kłódki w przeglądarce**, uruchomiony w trybie pełnoekranowym na telefonie lub tablecie, który na stole „udaje” kłódkę. Daje 90% efektu przy 10% ryzyka.

**Furtka:** jeśli w 16. godzinie wszystko działa, a ktoś ma chęci, jest „wersja minimalna” sprzętu (opis na końcu). To dodatek, bez którego projekt jest kompletny.

---

## Idea w jednym zdaniu
Kłódka na Orliku często nie ma zasięgu, więc **kod nie jest do niej wysyłany. Kłódka sama potrafi sprawdzić, czy kod jest prawdziwy**, bo zna wspólny sekret z serwerem. Do tego ma zapisane godziny szkolne i w tym czasie odrzuca każdy kod komercyjny.

## Jak to działa (wyjaśnienie dla zespołu)
1. Serwer i kłódka znają ten sam **sekret** obiektu, czyli losowy ciąg znaków ustawiony przy montażu.
2. Po opłaceniu rezerwacji serwer liczy:
   `PIN = 6 cyfr z HMAC-SHA256(sekret, "orlik-husarska | 2026-12-15 | 19:00 | 20:00")`
   HMAC to „podpis”, którego nie da się podrobić bez sekretu. Każdy język ma go w bibliotece standardowej.
3. Użytkownik wpisuje PIN. Kłódka **nie wie**, jakie są rezerwacje. Sprawdza za to wszystkie możliwe przedziały na dziś, które obejmują teraźniejszość (krok 30 min, maksymalnie 4h, czyli kilkaset obliczeń w ułamek sekundy). Jeśli któryś daje ten sam PIN, otwiera.
4. **Bezpiecznik dyrektora:** kłódka ma zapisany plan szkoły (synchronizowany, gdy jest zasięg). W godzinach szkolnych kod komercyjny jest odrzucany zawsze, nawet przy błędzie serwera.
5. **S2 (porzucona płatność):** PIN liczy się dopiero po płatności, więc nieopłacona rezerwacja **nigdy nie miała kodu** i nie ma czego usuwać.

**Rodzaje kodów**

| Kod | Jak działa | Offline? |
|---|---|---|
| Jednorazowy / czasowy (mieszkaniec) | HMAC z datą i godzinami, jak wyżej | ✅ w pełni |
| Cykliczny (trener, S4) | Stały PIN z harmonogramem wt/czw 18:00–19:30, wgrywany do kłódki przy synchronizacji | ⚠️ wymaga jednej synchronizacji |
| Serwisowy (S7) | HMAC z typem „serwis” i oknem 15 min, wydawany przez operatora | ✅ |
| Lekcyjny / passage mode | Kłódka otwarta na stałe w zadanych godzinach | ⚠️ synchronizacja |

**Ścieżka dostępu:** sekret jest przypisany do obiektu, a każdy zamek wie, do której ścieżki należy. Jeden PIN otwiera więc bramę i zaplecze sanitarne Orlika (albo wejście, szatnię i salę), ale żadnych innych drzwi szkoły.

**Bezpieczeństwo (argument na pytania jury):** zgadnięcie 6 cyfr przy kilkuset kandydatach na dziś to ok. 0,05% szansy na próbę, a po 5 błędnych próbach klawiatura blokuje się na 5 min i operator dostaje alert (S6). Na slajdzie warto też pokazać, że w produkcji transmisja idzie po AES-128 zgodnie z PRD.

**Świadomie rezygnujemy z:** natychmiastowego unieważnienia kodu offline. Zwrot po opłaceniu trafia na listę unieważnień, która dociera do kłódki przy najbliższej synchronizacji. To uczciwa odpowiedź na pytanie „z czego zrezygnowaliście”.

---

## Schematy działania

### 1. Architektura (z czego składa się system)
```
 [Aplikacja mieszkańca]   [Panel dyrektora]   [Panel operatora MOSiR]
            \                    |                    /
             \                   |                   /
              ▼                  ▼                  ▼
        ┌──────────────────── API + baza SQLite ────────────────────┐
        │  rezerwacje i kalendarz │ mock płatności │ job wygasania   │
        │  moduł `codes` (generatePin)                               │
        │  zdarzenia + reguły alertów (5 prób, bateria < 20%)        │
        └────────────────────────────────────────────────────────────┘
                              ▲      │
             log + bateria    │      │  plan szkoły, kody cykliczne,
             (gdy online)     │      ▼  lista unieważnień
                    ┌──────────────────────────────┐
                    │ SYMULATOR KŁÓDKI (tablet)    │
                    │ moduł `codes` (verifyPin)    │  ← działa też offline
                    │ lokalny stan: plan, licznik  │
                    └──────────────────────────────┘
```
**Kluczowe:** symulator kłódki to **osobna aplikacja z własnym stanem** (localStorage). Przełącznik „brak zasięgu” odcina mu API naprawdę, a nie tylko na niby. Moduł `codes` jest współdzielony przez serwer i kłódkę, dlatego najprościej pisać wszystko w TypeScript (np. Next.js).

### 2. Rezerwacja i płatność (S1, S2)
```
Mieszkaniec                 Serwer                              Mock płatności
    │ wybiera slot ───────────► czy godzina szkolna? czy zajęte?
    │                          tak → błąd │ nie ↓
    │                          rezerwacja [OCZEKUJE], wygasa za 15 min
    │ ◄──────── link do płatności
    │ klika „Zapłać” ───────────────────────────────────────────────►
    │                          ◄──────────────── potwierdzenie
    │                          [OPŁACONA] → generatePin() → zdarzenie w logu
    │ ◄──────── bilet z PIN-em i godzinami ważności
    │
    └─ (nie płaci) ─► job co minutę: czas minął → [WYGASŁA], slot wolny, PIN nigdy nie powstał
```

**Statusy rezerwacji:**
```
OCZEKUJE ──zapłata──► OPŁACONA ──koniec czasu──► ZAKOŃCZONA
    │                     │
    └─15 min─► WYGASŁA    └─szkoła zmienia plan / zwrot─► ANULOWANA (PIN na liście unieważnień)
```

### 3. Generowanie PIN-u (serwer)
```
sekret obiektu ─┐
                ├─► HMAC-SHA256 ─► liczba ─► mod 1 000 000 ─► PIN „482 913”
"orlik-husarska | 2026-12-15 | 19:00 | 20:00 | jednorazowy" ─┘
```

### 4. Sprawdzanie PIN-u w kłódce (offline)
```
Wpisano PIN
 │
 ├─ klawiatura zablokowana po 5 błędach?  ── tak ──► ODMOWA
 │
 ├─ PIN na liście kodów cyklicznych?      ── tak ──► czy dziś i teraz jest w harmonogramie trenera? → OTWÓRZ / ODMOWA
 │
 ├─ czy teraz trwają lekcje (plan szkoły)? ── tak ──► przyjmij tylko kod serwisowy, resztę ODMOWA  ◄ bezpiecznik dyrektora
 │
 ├─ dla każdego przedziału [od, do] na dziś, który obejmuje „teraz”:
 │      policz HMAC → zgadza się z PIN-em?
 │        tak → PIN na liście unieważnień? → ODMOWA : OTWÓRZ ✅
 │
 └─ brak dopasowania → licznik błędów +1 → przy 5: blokada 5 min + zdarzenie „alert”
```
Każda próba (udana i nieudana) trafia do **lokalnego logu**. Offline log czeka w kolejce i wysyła się przy synchronizacji.

### 5. Synchronizacja kłódki
```
Kłódka wraca online (lub co X min)
   ──► POST /locks/:id/sync  { zdarzenia z kolejki, poziom baterii }
   ◄── { plan szkoły, kody cykliczne, lista unieważnień }
Serwer przepuszcza zdarzenia przez reguły alertów → panel operatora
```

### 6. Alert i reakcja operatora (S6, S7)
```
Zdarzenie (5 złych PIN-ów / bateria 18%)
   ─► reguła ─► ALERT w panelu (czerwony) + zadanie dla serwisu (bateria)
                    │
          operator klika „Kod serwisowy”
                    ▼
       generatePin(typ = serwis, ważny 15 min) ─► podaje przez domofon/telefon
```

### 7. Szkoła zmienia plan (S3, opcjonalnie)
```
Dyrektor dodaje blokadę (sob 9–14)
  ─► serwer szuka kolidujących rezerwacji ─► ANULOWANA + PIN na liście unieważnień
  ─► powiadomienie w aplikacji: „Twoja rezerwacja koliduje, wybierz inny termin / zwrot”
  ─► nowy plan szkoły trafia do kłódki przy synchronizacji
```

---

## Co budujemy (24h)

**Moduły**
1. **Rdzeń (01–02):** obiekty i harmonogram szkoły, siatka tygodnia, rezerwacja, mock płatności („Zapłać” / „Porzuć”), wygasanie po 15 min (na demo 60 s przez zmienną środowiskową).
2. **`codes`:** jedna funkcja `generatePin(secret, object, date, from, to, type)` i jedna `verifyPin(secret, pin, now, schoolSchedule)`. Ten sam kod działa na serwerze i w symulatorze, z testami jednostkowymi.
3. **Symulator kłódki** `/lock/:id`, strona na telefon:
   - klawiatura PIN, dioda zielona/czerwona, dźwięk,
   - **przełącznik „brak zasięgu”**, który odcina symulator od API,
   - wskaźnik baterii (suwak do S7),
   - **zegar demo** do przestawienia daty i godziny (np. „środa 10:00”). Bez niego nie pokażecie bezpiecznika dyrektora na żywo.
4. **Log zdarzeń i mini-panel operatora:** lista otwarć i błędnych prób, alert po 5 błędnych, alert przy baterii < 20%, przycisk „wydaj kod serwisowy”.

**Wycinamy:** prawdziwe OAuth (zamiast niego „zaloguj jako…”), prawdziwe płatności, Wallet, raport dla gminy, mapę.

## Podział 24h

| Godziny | Zakres | Kamień milowy |
|---|---|---|
| 0–2 | model danych, seed (5 obiektów, plan lekcji, 3 role) | aplikacja startuje |
| 2–10 | kalendarz, rezerwacja, mock płatności, wygasanie | **S1 i S2 działają od początku do końca** |
| 10–15 | moduł `codes` z testami, symulator kłódki, zegar demo | PIN otwiera kłódkę także offline |
| 15–18 | bezpiecznik dyrektora, kod cykliczny, log, alert po 5 próbach, bateria i kod serwisowy | S4, S6, S7 |
| 18–20 | dopracowanie UI, bufor na błędy | – |
| 20–24 | README, dane testowe, slajdy, **2× próba demo** | – |

---

## Podział ról na 4 osoby

### Godzina 0–1: wszyscy razem ustalają „kontrakt”
Zanim ktokolwiek zacznie kodować, w 30–60 min ustalacie **model danych i listę endpointów** (poniżej). Dzięki temu każdy pracuje równolegle: frontend na udawanych danych, backend bez czekania na UI.

**Model danych (minimum):**
`Szkoła → Obiekt (sekret) → Zamek (ścieżka, bateria) → BlokadaSzkolna → Rezerwacja (status, od, do, expires_at, pin) → SeriaKlubowa → Zdarzenie (typ, zamek, czas) → Alert`

**Endpointy:**

| Endpoint | Kto robi | Kto używa |
|---|---|---|
| `GET /api/facilities`, `GET /api/facilities/:id/slots?week=` | A | B |
| `POST /api/reservations` → `{id, status, expiresAt}` | A | B |
| `POST /api/payments/:id/pay` i `/abandon` | A | B |
| `GET /api/reservations/:id` → `{status, pin?}` | A | B |
| `POST /api/school-blocks` (dyrektor) | A | B |
| `POST /api/series` (klub na semestr, kod cykliczny) | A + C | B |
| `POST /api/locks/:id/sync` | C | symulator kłódki |
| `GET /api/operator/alerts`, `GET /api/operator/events` | D | panel operatora |
| `POST /api/operator/service-code` | D (z `codes` od C) | panel operatora |

### Osoba A: backend rdzenia (rezerwacje i kalendarz)
- Projekt, baza, model danych, **seed** (5 obiektów, plan lekcji, mieszkaniec, klub, dyrektor).
- Logika slotów: godziny szkolne są zablokowane, kolizje wykrywane.
- Rezerwacja → mock płatności → statusy → **job wygasania** (S2).
- Po płatności wywołuje `generatePin()` z modułu osoby C.
- **Kamień milowy, godzina 10:** S1 i S2 działają przez API.
- *Profil:* osoba najlepiej znająca backend i bazy.

### Osoba B: frontend mieszkańca i dyrektora
- Ekran „zaloguj jako…” (mieszkaniec, trener, dyrektor).
- Siatka tygodnia obiektu (szkoła, wolne, zajęte), wybór slotu.
- Strona mock płatności (licznik 15 min, „Zapłać” / „Porzuć”).
- **Bilet z PIN-em** (duże cyfry, godziny ważności, nazwa obiektu i ścieżki).
- Panel dyrektora: dodanie blokady i lista kolidujących rezerwacji.
- Do godziny ~6 pracuje na udawanych danych, potem podpina API osoby A.
- *Profil:* osoba z wyczuciem UI, bo to widzi jury.

### Osoba C: kody i kłódka (najważniejsza technicznie rola)
- Moduł `codes`: `generatePin`, `verifyPin`, kod cykliczny, kod serwisowy, **testy jednostkowe** (to też wizytówka w automatycznej analizie kodu).
- Symulator kłódki `/lock/:id`: klawiatura, dioda, dźwięk, **przełącznik offline**, **suwak baterii**, **zegar demo**, licznik błędów i blokada.
- Lokalny stan kłódki (plan szkoły, kody cykliczne, kolejka zdarzeń) i endpoint `sync`.
- **Kamień milowy, godzina 15:** PIN z biletu otwiera kłódkę offline, a w godzinach lekcji jest odrzucany.
- *Profil:* najmocniejszy programista; na pitchu odpowiada na pytania techniczne.

### Osoba D: operator, jakość i pitch
- Reguły alertów (5 prób, bateria < 20%) uruchamiane przy `sync`.
- Panel operatora: tabela 5 obiektów (zamek, bateria, online, bieżąca rezerwacja), lista alertów odświeżana co 2–3 s, przycisk „kod serwisowy”.
- Od godziny ~12: **README** (opis, uruchomienie, decyzje projektowe), dane testowe, **slajdy** (problem, rozwiązanie, schemat, demo, następny krok), **skrypt demo**.
- Pilnuje czasu i kamieni milowych, prowadzi próby demo.
- *Profil:* osoba dobrze mówiąca; **prowadzi pitch**.

### Wspólne punkty kontrolne

| Godzina | Co |
|---|---|
| 0–1 | kontrakt: model danych i endpointy, podział repo na foldery |
| 6 | szybki stand-up (10 min): co działa, co blokuje |
| 10 | **integracja rdzenia:** S1 i S2 klikalne od początku do końca, inaczej cięcie zakresu |
| 15 | **integracja kłódki:** PIN z biletu działa w symulatorze |
| 20 | **zamrożenie funkcji:** od teraz tylko poprawki, README i demo |
| 22–24 | 2× pełna próba demo z zegarem, ostatni commit |

**Git dla początkujących:** każdy edytuje tylko swoje pliki (dokładny przydział w [KROK_PO_KROKU.md](KROK_PO_KROKU.md), sekcja 1.4), robi małe commity i często pobiera zmiany (`pull`). Mniej konfliktów, mniej stresu.

**Na pitchu:** D prowadzi i opowiada historię, B klika demo aplikacji, C obsługuje tablet z kłódką i odpowiada na pytania techniczne, A odpowiada na pytania o dane i zasady rezerwacji.

## Skrypt demo (~3 min)
1. Mieszkaniec rezerwuje Orlik przy Husarskiej, wt 19:00–20:00, płaci i dostaje PIN (S1).
2. Na tablecie „kłódka”: włączamy **brak zasięgu**, wpisujemy PIN i brama się otwiera. *„Kłódka nie pytała serwera.”*
3. Operator klika „Symulacja błędu serwera” (kod na wtorek 10:00), zegar demo na wt 10:15, kłódka odmawia: „Trwają lekcje”. *„Nawet gdy system się pomyli, lekcje są chronione w samym zamku.”*
4. Druga rezerwacja bez płatności: po 60 s status „wygasła”, slot znowu wolny (S2).
5. Pięć złych PIN-ów: alert u operatora (S6). Bateria 18%: alert i kod serwisowy (S7).
6. Trener: kod cykliczny otwiera we wtorek o 18:00, a w środę już nie (S4).

---

## SWOT tej koncepcji

| | |
|---|---|
| **Mocne strony** | Odpowiada na pytanie „co, gdy technologia zawodzi”; realistyczne, bo tak działają kody czasowe TTLock; mało kodu, ale dużo myślenia; logika w 100% testowalna |
| **Słabe strony** | Kryptografię trzeba wytłumaczyć prosto, jednym rysunkiem: „wspólny sekret → podpis → 6 cyfr”; kody cykliczne i unieważnienia wymagają synchronizacji |
| **Szanse** | Zgodne z wymaganiami bezpieczeństwa z PRD MOSiR; daje mocny argument przy rozmowie o stażu |
| **Zagrożenia** | Za dużo czasu na kody, a za mało na rdzeń. Dlatego kamień milowy w 10. godzinie |

**Plusy:** unikalność, niskie ryzyko czasowe, świetna obrona w pytaniach · **Minusy:** UI mniej efektowne niż w koncepcji z dashboardem, a demo wymaga zegara demo

---

## Furtka: sprzęt w wersji minimalnej (tylko jeśli w 16. godzinie wszystko działa)
**Bez klawiatury i bez kryptografii na urządzeniu.** ESP32 jest tylko „ryglem”: PIN wpisuje się na telefonie w symulatorze, a gdy symulator zaakceptuje kod, wysyła sygnał do ESP32, które obraca serwo i zapala zieloną diodę.
- Części: ESP32 DevKit, serwo SG90, 2 diody, płytka stykowa i kable (~60 zł, tylko odbiór osobisty w sklepie, bo wysyłka nie zdąży).
- Czas: 3–4h z pomocą AI, korzystając z gotowych przykładów Arduino IDE („WiFi WebServer” + „Servo”).
- Uwaga: to łamie historię „offline” (ESP32 potrzebuje Wi-Fi), więc mówimy uczciwie: „to tylko rygiel, w produkcji weryfikacja byłaby w kłódce”.
- **Zalecam pominąć.** Lepiej przeznaczyć te 4h na próbę demo.

---

## TL;DR
- **Problem:** szkolne Orliki, sale i basen po lekcjach stoją puste, bo nikt nie ma czasu na rezerwacje i klucze. MOSiR chce, żeby mieszkaniec zarezerwował, zapłacił w telefonie i wszedł kodem, bez woźnego.
- **Nasz pomysł:** aplikacja do rezerwacji i płatności + **kłódka, która sama sprawdza kod, nawet bez internetu**. Serwer i kłódka znają wspólny sekret, więc z godziny rezerwacji oboje potrafią policzyć ten sam 6-cyfrowy PIN. Nic nie trzeba wysyłać do kłódki.
- **Haczyk dla szkoły:** kłódka zna plan lekcji i w tym czasie nie wpuści nikogo z zewnątrz, nawet gdy serwer się pomyli. Dyrektor ma gwarancję w samym zamku.
- **Haczyk dla MOSiR:** nie ma zasięgu albo padł serwer? Kod i tak działa. Ktoś zgaduje PIN albo kończy się bateria? Operator dostaje alert i może wydać kod serwisowy.
- **Co budujemy w 24h:** rezerwację z udawaną płatnością i 15-minutową blokadą, generator kodów oraz **kłódkę w przeglądarce na tablecie** (klawiatura, dioda, przełącznik „brak zasięgu”, zegar do demo) i prosty panel alertów.
- **Sprzęt:** bez doświadczenia nie budujemy prawdziwej kłódki, bo to za duże ryzyko, a regulamin tego nie wymaga. Symulator na tablecie wystarczy.
- **Hasło na pitch:** *„Wchodzisz bez kluczy, szkoła śpi spokojnie, a kod działa nawet bez zasięgu.”*
