# LubSport

Rezerwacja szkolnych obiektów sportowych po lekcjach z wejściem na 6-cyfrowy PIN, który kłódka sprawdza **bez internetu**.
Projekt na hackathon „Sport po dzwonku” (MOSiR Lublin × Techni Schools).

> README jest do uzupełnienia (właściciel: D): opis problemu, decyzje projektowe, dane testowe. Plan: [docs/KROK_PO_KROKU.md](docs/KROK_PO_KROKU.md).

## Uruchomienie

Wymagany Node.js 20+.

```bash
cp .env.example .env     # NAJPIERW: bez .env `npm install` się wywali
npm install
npm run db:deploy       # przy pierwszym uruchomieniu tworzy tabele SQLite
npm run db:seed         # przy pierwszym uruchomieniu ładuje dane demo do pustej bazy
npm run dev             # http://localhost:3000
```

W PowerShell skopiuj plik poleceniem `Copy-Item .env.example .env`.
`npm run dev` i `npm run dev:lan` stosują oczekujące migracje przed startem serwera.
Seed uruchom ręcznie tylko przy przygotowywaniu pustej bazy demo, ponieważ zastępuje istniejące dane.

Z tabletu (symulator kłódki): `npm run dev:lan`, potem na tablecie `http://<IP-laptopa>:3000/lock/orlik-husarska-brama`.
Laptop i tablet muszą być w tej samej sieci (w razie problemów: hotspot z telefonu).

## Komendy

| Komenda | Co robi |
|---|---|
| `npm run dev` / `npm run dev:lan` | serwer deweloperski (lokalnie / w sieci LAN) |
| `npm test` | testy (Vitest) |
| `npm run reset-demo` | czyści bazę i ładuje dane testowe od nowa |
| `npm run db:studio` | podgląd bazy |
| `npm run build` | build produkcyjny |

## Dane testowe

- Obiekty: `basen-1`, `orlik-husarska`, `orlik-2`, `sala-1`, `sala-2`; lekcje pn–pt 08:00–15:00, SKS śr 15:00–16:30 na `sala-1`.
- PIN trenera KS Siatkarz (`sala-1`, wt i czw 18:00–19:30): `246810`.
- Niska bateria na demo: `orlik-2-brama` (35%).
