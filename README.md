# LubSport

Rezerwacja szkolnych obiektów sportowych po lekcjach z wejściem na 6-cyfrowy PIN, który kłódka sprawdza **bez internetu**.
Projekt na hackathon „Sport po dzwonku” (MOSiR Lublin × Techni Schools).

## Problem

Szkolne Orliki, sale gimnastyczne i baseny w Lublinie po lekcjach stoją puste. Szkoła jest właścicielem obiektu, MOSiR operatorem po godzinach,
ale nikt nie ma czasu wydawać kluczy i pilnować rezerwacji. Pilotaż to 5 obiektów (basen, 2 Orliki, 2 sale), cel gminy: +50% wykorzystania popołudni.

## Rozwiązanie

Mieszkaniec rezerwuje obiekt w aplikacji, płaci w telefonie i dostaje 6-cyfrowy PIN. Kłódka sama sprawdza ten PIN, nawet bez internetu, bo zna wspólny
sekret z serwerem i liczy ten sam kod z godziny rezerwacji. W godzinach lekcji kłódka odrzuca każdy kod oprócz serwisowego, a operator MOSiR widzi alerty
(zgadywanie kodu, słaba bateria) i wydaje 15-minutowy kod serwisowy.

Scenariusze z wyzwania: S1 rezerwacja → płatność → PIN, S2 porzucona płatność, S3 szkoła zmienia plan, S4 kod trenera, S6 zgadywanie kodu, S7 bateria i kod serwisowy.
Pełny kontekst: [docs/SUMMARY.md](docs/SUMMARY.md), koncepcja ze schematami: [docs/PLAN.md](docs/PLAN.md), kontrakt API: [docs/KROK_PO_KROKU.md](docs/KROK_PO_KROKU.md).

## Architektura

```
 aplikacja mieszkańca (iPhone)   strona: /obiekty /moje   panele: /dyrektor /operator /trener
            \                          |                          /
             ▼                         ▼                         ▼
        ┌────────────── Next.js: strony + API (src/app/api) ──────────────┐
        │ rezerwacje i sloty │ udawana płatność │ wygasanie „leniwe”      │
        │ src/lib/codes.ts: generatePin │ zdarzenia → alerty             │
        │ Prisma 6 + SQLite                                               │
        └──────────────────────────────────────────────────────────────────┘
                   ▲  zdarzenia, bateria          │ sekret, plan szkoły,
                   │  (gdy jest zasięg)           ▼ kody klubów, revoked
        ┌──────────────────────────────────────────────────────────────────┐
        │ kłódka: pinpad na iPadzie (mobile/) albo symulator /lock/[id]    │
        │ ten sam src/lib/codes.ts: verifyPin, działa offline              │
        └──────────────────────────────────────────────────────────────────┘
```

Aplikacja mobilna (Expo) i pinpad iPada leżą w [mobile/](mobile/README.md) i importują logikę kodów z `src/lib/`.

## Decyzje projektowe

| Decyzja | Dlaczego |
|---|---|
| **PIN = 6 cyfr z HMAC-SHA256** (`secret`, `obiekt\|data\|od\|do\|typ`), liczony offline | Kłódka na Orliku często nie ma zasięgu. Nic do niej nie wysyłamy: sprawdza wszystkie okna czasowe obejmujące „teraz” i porównuje wynik. Tak działają kody czasowe zamków typu TTLock, a logikę da się w całości przetestować. |
| **Bezpiecznik dyrektora w zamku i na serwerze** | Serwer nie pozwala zarezerwować godzin szkoły, a `verifyPin` w kłódce i tak odrzuca w tym czasie każdy kod poza serwisowym. Błąd serwera albo stary PIN nie otworzy sali w trakcie lekcji. |
| **PIN dopiero po płatności** | Nieopłacona rezerwacja (`OCZEKUJE`) nie ma kodu, więc po wygaśnięciu (S2) nie ma czego unieważniać. |
| **Wygasanie „leniwe” bez crona** | `expireOverdue()` na początku endpointów rezerwacji i slotów. Jeden proces, brak workerów i `setInterval`, a stan jest zawsze aktualny przy odczycie. |
| **Jeden projekt Next.js + SQLite** | Strony i API w jednym repo i jednym procesie, baza w jednym pliku bez serwera. Najmniej rzeczy do postawienia w 24 h i na małym VPS. |
| **`@noble/hashes` zamiast `crypto.subtle`** | Ten sam `codes.ts` działa w Node, w przeglądarce i w React Native. `crypto.subtle` nie istnieje na tablecie otwartym przez `http://192.168…`. |
| **Unieważnianie przez listę `revoked`** | Odwołany opłacony PIN trafia na listę, którą kłódka dostaje przy najbliższej synchronizacji. Świadomy kompromis: offline unieważnienie nie jest natychmiastowe. |
| **Potwierdzenie synchronizacji (ack)** | `POST /api/locks/:id/sync` tylko oddaje plan, a `…/sync/ack` zapisuje `lastSyncAt` dopiero, gdy zamek zapisał go u siebie. Dyrektor widzi prawdziwą datę ostatniej synchronizacji, a nie samą próbę kontaktu. |

## Świadome cięcia

- **S5** (szkoda wykryta po fakcie), **S8** i **S9** (oświetlenie, domofon): poza zakresem 24 h.
- **Raport dla gminy** (wykorzystanie obiektów): tylko pomysł na dalszy rozwój.
- **Prawdziwe płatności:** płatność jest udawana; w produkcji PIN liczyłby webhook bramki (np. Przelewy24 / BLIK).
- **Fizyczny sprzęt:** kłódkę symuluje iPad albo przeglądarka.

## Następne kroki

Pomysły zebrane po pierwszych testach, w kolejności, w jakiej byśmy je robili:

- **Zgłaszanie usterek:** przycisk „Zgłoś usterkę” na stronie obiektu i w aplikacji (data, miejsce, opis, opcjonalne zdjęcie), lista zgłoszeń w panelu operatora. Domyka scenariusz S5.
- **Stały plan lekcji w rękach dyrektora:** dziś dyrektor dodaje i usuwa wydarzenia z datą; brakuje edycji bloków cotygodniowych. Kłódka dostanie nowy plan przy synchronizacji.
- **Wstępna rezerwacja terminu:** dyrektor zaznacza niepotwierdzony termin (np. możliwy konkurs). Mieszkaniec widzi ostrzeżenie, a po potwierdzeniu termin staje się zwykłą blokadą szkoły.
- **Godziny otwarcia obiektu:** dyrektor ustawia np. 8–20 albo 8–22. Kłódka i tak nie wpuści poza 6–22, więc serwer może tylko zawężać te godziny.
- **Nowy obiekt z panelu operatora:** formularz z nazwą, szkołą, dzielnicą, typem, ceną i godzinami; serwer losuje sekret, który trafia do kłódki przy montażu.
- **Historia rezerwacji z limitem czasu:** dziś „Minione” pokazuje ostatnie 50 rezerwacji; łatwo ograniczyć do 3 miesięcy wstecz.
- **Kod trenera ważny kilka godzin:** rozważaliśmy PIN generowany przez trenera na 3 h. Wymaga synchronizacji kłódki przed wejściem, więc traci działanie offline; na razie zostajemy przy stałym kodzie cyklicznym.

## Znane ograniczenia

- Dyrektor nie jest przypisany do szkoły: może dodać blokadę na dowolnym obiekcie i widzi PIN-y klubów z innych szkół w `GET /api/series`.
- `npm audit` pokazuje podatności tylko w Prisma CLI (narzędzie do migracji, nie część działającej aplikacji). Nie podbijamy Prismy do 7 (inna konfiguracja SQLite).
- Rezerwować można najwyżej 30 dni do przodu (`BOOKING_HORIZON_DAYS` w `src/lib/slots.ts`).
- Unieważnienie PIN-u dociera do kłódki dopiero przy synchronizacji (patrz wyżej).
- Limity prób są w pamięci jednego procesu (bez Redisa): restart serwera zeruje liczniki, a dwie instancje liczyłyby osobno.

## Pierwsze uruchomienie

Potrzebujesz Git oraz Node.js z npm. Do uruchomienia demo użyj Node.js 24.

### Windows (PowerShell)

```powershell
git clone https://github.com/piekret/LubSport.git
Set-Location LubSport
git switch dev
Copy-Item .env.example .env
npm install
node -e "require('node:fs').closeSync(require('node:fs').openSync('prisma/dev.db', 'a'))"
npm run db:deploy
npm run db:seed
npm run dev
```

### macOS lub Linux

```sh
git clone https://github.com/piekret/LubSport.git
cd LubSport
git switch dev
cp .env.example .env
npm install
node -e "require('node:fs').closeSync(require('node:fs').openSync('prisma/dev.db', 'a'))"
npm run db:deploy
npm run db:seed
npm run dev
```

Otwórz [http://localhost:3000](http://localhost:3000). Wybierz „Mieszkaniec Anna” i sprawdź, czy lista pokazuje pięć obiektów demo.

- **Konfiguracja** — skopiuj `.env.example` przed `npm install`. Instalacja uruchamia `prisma generate`, które wymaga `DATABASE_URL`. Wartość `DATABASE_URL="file:./dev.db"` wskazuje na lokalny plik `prisma/dev.db`.
- **Baza** — polecenie `node -e` zakłada plik SQLite, jeśli go brakuje, i zachowuje jego zawartość, jeśli już istnieje. `npm run db:deploy` stosuje zapisane migracje i tworzy tabele. Gdy zmieniasz schemat Prisma, do tworzenia nowych migracji służy `npm run db:migrate`.
- **Kolejne uruchomienia** — wystarczy `npm run dev`, które samo stosuje oczekujące migracje. `npm run db:seed` uruchamiaj podczas przygotowywania pustej bazy demo, ponieważ seed zastępuje istniejące dane.

### Symulator na tablecie

1. Połącz laptop i tablet z tą samą siecią Wi-Fi lub hotspotem.
2. Na laptopie zakończ poprzedni serwer przez `Ctrl+C` i uruchom `npm run dev:lan`.
3. Odczytaj adres IPv4 laptopa. Na Windows użyj `ipconfig` i sprawdź aktywną kartę Wi-Fi. Na macOS lub Linuksie możesz go odczytać z ustawień aktywnego połączenia. Możesz też użyć adresu wyświetlonego jako `Network` w terminalu Next.js, jeśli należy do tej samej sieci co tablet.
4. Na tablecie zaloguj się jako operator („Szybkie logowanie” → Operator MOSiR), potem otwórz `http://<IP-laptopa>:3000/lock/orlik-husarska-brama`, np. `http://192.168.1.23:3000/lock/orlik-husarska-brama`. Poczekaj na synchronizację zamka przed przełączeniem „Zasięg” na OFF.
5. W „Sterowanie demo” kliknij **„Włącz tryb tabletu”**: pełny ekran, duża klawiatura, a sterowanie (zasięg, bateria, zegar) chowa się pod przyciskiem „Sterowanie” w rogu. Adres z `?tablet` na końcu (np. `…/lock/orlik-husarska-brama?tablet`) otwiera od razu ten widok. Na iPadzie można go dodać do ekranu początkowego, wtedy otwiera się bez paska przeglądarki.
6. Przez `http://` przeglądarka nie daje stronie blokady wygaszania ekranu, więc kłódka puszcza w tle niewidoczne, wyciszone wideo. Na wszelki wypadek ustaw w tablecie wygaszanie ekranu na „Nigdy”.

## Komendy

| Komenda | Co robi |
|---|---|
| `npm run dev` / `npm run dev:lan` | serwer deweloperski (lokalnie / w sieci LAN) |
| `npm test` | testy (Vitest) |
| `npm run reset-demo` | czyści bazę i ładuje dane testowe od nowa (z kontami personelu) |
| `npm run db:staff` | zakłada albo aktualizuje konta demo bez kasowania bazy (po `git pull`: najpierw `npm run db:deploy`) |
| `npm run db:studio` | podgląd bazy |
| `npm run build` | build produkcyjny |

Wdrożenie na serwer VPS, zmienne `AUTH_SECRET` / `DEMO_PASSWORD` / `DEMO_QUICK_LOGIN` i lista rzeczy do dokończenia:
[WDROZENIE.md](WDROZENIE.md) (logowanie: sekcja 11).

## Dane demo

Strona `/` jest dla jury i do logowania personelu (e-mail i hasło, Auth.js). Mieszkaniec korzysta z aplikacji mobilnej.
Przy `DEMO_QUICK_LOGIN=1` na stronie startowej są przyciski „Szybkie logowanie”. Hasło kont to `DEMO_PASSWORD` z `.env`
(puste = `lubsport-demo`). Lokalnie w `.env` potrzebny jest też `AUTH_SECRET` (`npx auth secret`).

| Konto | Rola | Ekran |
|---|---|---|
| `dyrektor@lubsport.test` | Dyrektor szkoły | `/dyrektor`: blokady, podgląd odwołań, lista odwołanych |
| `operator@lubsport.test` | Operator MOSiR | `/operator`: mapa zamków, alerty, kody serwisowe |
| `trener@lubsport.test` | Trener KS Siatkarz | `/trener`: kod cykliczny klubu |
| `anna@lubsport.test` | Mieszkaniec (plan B w przeglądarce) | `/obiekty`, `/moje` |

| Obiekt | ID | Cena za godzinę |
|---|---|---:|
| Basen | `basen-1` | 25 zł |
| Orlik przy Husarskiej | `orlik-husarska` | 80 zł |
| Orlik 2 | `orlik-2` | 80 zł |
| Sala gimnastyczna 1 | `sala-1` | 100 zł |
| Sala gimnastyczna 2 | `sala-2` | 100 zł |

- **Godziny szkolne** — pon.–pt. 08:00–15:00 na wszystkich obiektach, dodatkowo SKS w środę 15:00–16:30 na `sala-1`.
- **Kod trenera** — PIN `246810` dla `sala-1`, we wtorki i czwartki od 18:00 do 19:30, od 1 września 2026 do 31 stycznia 2027 włącznie.
- **Bateria** — zamek `orlik-2-brama` startuje z 35%. Na potrzeby demo alertu ustaw suwak na 18% i pozostaw zamek online, żeby wysłał stan do panelu operatora.
- **Wygaśnięcie rezerwacji** — `EXPIRY_SECONDS=60` z przykładowego `.env` daje minutę na demonstracyjną płatność.
