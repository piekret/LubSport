# LubSport

Rezerwacja szkolnych obiektów sportowych po lekcjach z wejściem na 6-cyfrowy PIN, który kłódka sprawdza **bez internetu**.
Projekt na hackathon „Sport po dzwonku” (MOSiR Lublin × Techni Schools).

> README jest do uzupełnienia o opis problemu i decyzje projektowe (właściciel D). Plan prac jest w [docs/KROK_PO_KROKU.md](docs/KROK_PO_KROKU.md).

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
