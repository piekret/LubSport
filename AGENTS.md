# AGENTS.md: LubSport

Instrukcje dla agentów AI (Claude Code, Codex, Cursor…) i ludzi pracujących w tym repo.
Projekt na hackathon **„Sport po dzwonku”** (MOSiR Lublin × Techni Schools): 24h kodowania, 4 osoby.
**Zacznij od [docs/SUMMARY.md](docs/SUMMARY.md)**: pełny kontekst projektu (wyzwanie, scenariusze S1–S9, wybrana koncepcja, architektura, dane demo, słowniczek).
Pełny plan wykonania i kontrakt API: **[docs/KROK_PO_KROKU.md](docs/KROK_PO_KROKU.md)**. Czytaj go przed większą zmianą.
Kto co robi (osoby A–D, zadania w kolejności, przekazania): **[docs/PODZIAL_ZADAN.md](docs/PODZIAL_ZADAN.md)**.

## O co chodzi (TL;DR)

Szkolne Orliki, sale i baseny po lekcjach stoją puste. Mieszkaniec rezerwuje obiekt, płaci w telefonie (płatność udawana) i wchodzi **6-cyfrowym PIN-em**, bez woźnego.

- **Kłódka sama sprawdza kod, bez internetu.** Serwer i kłódka znają wspólny sekret obiektu; PIN = 6 cyfr z `HMAC-SHA256(secret, "facilityId|date|from|to|type")`. Kłódka sprawdza wszystkie okna czasowe obejmujące „teraz”. Nic nie trzeba do niej wysyłać.
- **Bezpiecznik dyrektora:** kłódka zna plan lekcji i w tym czasie odrzuca każdy kod komercyjny (oprócz serwisowego), nawet gdy serwer się pomyli.
- **PIN powstaje dopiero po płatności.** Nieopłacona rezerwacja wygasa (15 min, na demo 60 s) i nigdy nie miała kodu.
- **Operator** widzi alerty (5 błędnych prób → blokada 5 min, bateria < 20%) i wydaje 15-minutowy kod serwisowy.
- **Trener** ma jeden stały kod cykliczny na semestr, ważny tylko w swoich dniach i godzinach.
- Sprzętu nie budujemy: kłódka to **symulator w przeglądarce** na tablecie (`/lock/[id]`), z przełącznikiem „Zasięg ON/OFF” i zegarem demo.

Scenariusze z wyzwania: S1 rezerwacja → płatność → PIN · S2 porzucona płatność · S3 szkoła zmienia plan · S4 kod trenera · S6 zgadywanie kodu · S7 bateria / kod serwisowy.
**Nigdy nie wycinamy:** S1, S2 i działania PIN-u offline.

## Stack (ustalony, nie zmieniamy)

| Co | Wersja | Uwagi |
|---|---|---|
| Next.js (App Router, `src/`) + TypeScript | 16.5 | frontend i API w jednym projekcie; React 19 |
| Prisma + SQLite | **6.x** | **Nie podbijać do 7** (inna konfiguracja SQLite). `npm audit` zgłasza podatność w `effect` (zależność Prisma CLI, tylko narzędzie dev); ignorujemy, `npm audit fix --force` zainstalowałby Prismę 7. |
| @noble/hashes | 2.x | importy z końcówką `.js`: `@noble/hashes/hmac.js`, `sha2.js`, `utils.js` |
| Tailwind CSS | 4.x | przez `@tailwindcss/turbopack` (patrz `next.config.ts`) |
| Vitest | 4.x | testy w `*.test.ts` obok kodu |

## Komendy

```bash
cp .env.example .env        # NAJPIERW, przed npm install (Windows PowerShell: Copy-Item .env.example .env)
npm install                 # postinstall uruchamia `prisma generate`, które bez .env (DATABASE_URL) kończy się błędem
npm run db:migrate          # prisma migrate dev (tworzy prisma/dev.db i uruchamia seed)
npm run dev                 # http://localhost:3000
npm run dev:lan             # nasłuch na 0.0.0.0, tablet otwiera http://<IP-laptopa>:3000/lock/orlik-husarska-brama
npm test                    # vitest run
npm run lint                # eslint
npm run build               # build produkcyjny, sprawdzaj przed pushem większych zmian
npm run reset-demo          # czyści bazę i odpala seed (przed każdą próbą demo)
npm run db:studio           # podgląd bazy
```

Po zmianie `prisma/schema.prisma`: `npx prisma migrate dev --name <krotki_opis>` i commit folderu `prisma/migrations/`.

## Struktura i właściciele plików

```
prisma/schema.prisma, seed.ts            A (dane seeda: D)
prisma.config.ts                         konfiguracja Prisma (ładuje .env przez dotenv, seed: tsx prisma/seed.ts)
src/lib/db.ts                            A, jeden współdzielony PrismaClient (`import { db } from "@/lib/db"`)
src/lib/slots.ts, reservations.ts        A
src/lib/codes.ts, codes.test.ts          C, generatePin / verifyPin / isSchoolTime
src/lib/alerts.ts                        D
src/app/api/facilities|reservations|school-blocks|series/…   A
src/app/api/locks/…                      C
src/app/api/operator/…                   D
src/app/page.tsx, StaffLogin.tsx         B (strona dla jury + logowanie personelu)
src/auth.ts, src/lib/session.ts          B (Auth.js na stronie, requireStaff w API paneli; WDROZENIE.md)
src/lib/roles.ts                         A (role, checkRole); B dopisał ROLE_HOME, konta demo
src/app/obiekty/[id]/page.tsx            B (siatka tygodnia, plan B w przeglądarce)
src/app/zamowienie/[id]/page.tsx         C (mock płatności zamówienia, odliczanie, odpytywanie)
src/app/moje/                            A (moje rezerwacje; B: przez GET /api/me)
src/app/operator/OperatorMap.tsx         B (mapa Leaflet + OpenStreetMap)
src/components/Bilet.tsx                 B (bilet z PIN-em, używa go A)
src/app/trener/page.tsx                  B
src/app/dyrektor/page.tsx                B
src/app/lock/[id]/page.tsx               C (symulator kłódki)
src/app/operator/page.tsx                C (ekran; dane z API D)
README.md                                D
```

**Aplikacja mobilna** (`mobile/`, Expo, właściciel: C): telefon = aplikacja mieszkańca (mapa, rezerwacja, płatność, bilety), iPad = pinpad kłódki.
Logikę kodów bierze z `src/lib/` (`codes.ts`, `lock.ts`, `slots.ts`…), więc te pliki **muszą zostać bez importów serwerowych**. Uruchomienie: [mobile/README.md](mobile/README.md).
Konta i maile (Resend): `src/lib/auth.ts`, `src/lib/account.ts`, `src/lib/mail.ts`, `src/app/api/auth/*`, `src/app/api/me`.

Role (szczegóły i kolejność zadań: [docs/PODZIAL_ZADAN.md](docs/PODZIAL_ZADAN.md)):
**A** backend + przepływ rezerwacji · **B** proste ekrany (mniejsze doświadczenie) · **C** kody, kłódka, ekran operatora · **D** alerty, API operatora, README, pitch.

**Gdy pomagasz osobie B** (mniejsze doświadczenie w programowaniu): rób jeden ekran naraz, w najprostszym możliwym kodzie (zwykły `useState` / `useEffect` / `fetch`, bez dodatkowych bibliotek i abstrakcji), krótko tłumacz, co i dlaczego zmieniasz, i nie ruszaj logiki biznesowej ani endpointów. To pliki A, C i D.
Zmieniaj pliki tylko w zakresie zadania, o które poproszono. **Kontrakt endpointów** (tabela 1.3 w planie) zmieniamy tylko po uzgodnieniu z zespołem. Jeśli zadanie tego wymaga, powiedz to wprost, zamiast po cichu zmieniać kształt odpowiedzi.

## Zasady domenowe (nie łamać)

1. **Czas jako tekst:** daty `"YYYY-MM-DD"`, godziny `"HH:MM"`, dni tygodnia 1=pon … 7=nd (`weekday()` z `codes.ts`). Do konwersji używaj `toMin`, `toHHMM`, `toDate` z `src/lib/codes.ts`, nie pisz własnych.
2. **Statusy jako String**, bez enumów Prisma (SQLite):
   - `Reservation.status`: `OCZEKUJE | OPLACONA | WYGASLA | ANULOWANA | ZAKONCZONA`
   - `Event.type`: `OTWARCIE | ODMOWA | BLOKADA | BATERIA`; `Alert.kind`: `ZGADYWANIE_KODU | NISKA_BATERIA`
   Trzymaj te wartości w stałych / unii typów TS, żeby nie było literówek.
3. **PIN tylko po płatności:** `pin` ustawia wyłącznie `POST /api/orders/:id/pay` (status `OCZEKUJE` → `OPLACONA`, przed `expiresAt`).
4. **Wygasanie „leniwe”:** `expireOverdue()` na początku każdego endpointu rezerwacji i slotów. Bez crona, bez workerów, bez `setInterval` na serwerze.
5. **Serwer nie ufa frontendowi:** `POST /api/orders` ponownie sprawdza kolizje z `SchoolBlock` i z rezerwacjami `OCZEKUJE`/`OPLACONA`; przy kolizji zwraca **409**.
6. **Bezpiecznik dyrektora jest w dwóch miejscach:** na serwerze (sloty/rezerwacje) **i** w `verifyPin` (kłódka). Nie usuwaj żadnego z nich.
7. **Kryptografia tylko przez `@noble/hashes`.** Nigdy `crypto.subtle` ani `node:crypto` w kodzie, który trafia do przeglądarki, bo na tablecie przez `http://192.168…` `crypto.subtle` nie istnieje. `src/lib/codes.ts` musi działać i w Node, i w przeglądarce: bez importów serwerowych.
8. `EXPIRY_SECONDS` z `.env` (60 na demo, 900 normalnie). Nie wpisuj tej wartości na sztywno.
9. Sekret obiektu (`Facility.secret`) wysyłamy tylko do kłódki (`/api/locks/:id/sync`). Nie zwracaj go w API dla mieszkańca, dyrektora ani operatora.

## Next.js 16: na co uważać

- Projekt ma włączone **Cache Components** (`cacheComponents: true` w `next.config.ts`). Dane są domyślnie dynamiczne, ale komponent serwerowy lub `GET` route handler, który nie dotyka danych żądania, może zostać **prerenderowany przy buildzie**. W handlerach i stronach, które czytają bazę albo zegar (`new Date()`), wywołaj na początku `await connection()` (`import { connection } from "next/server"`), a strony serwerowe z danymi owiń w `<Suspense>`.
- Nie używaj eksportów `dynamic`, `revalidate`, `runtime`, `fetchCache` (z Cache Components nie działają).
- `params` w stronach i route handlerach to **Promise**: `const { id } = await params`.
- Ekrany z odpytywaniem co 2–3 s (płatność, kłódka, panel operatora) to komponenty klienckie (`"use client"`) z `fetch` do API, bez server actions.
- W razie wątpliwości czytaj dokumentację z `node_modules/next/dist/docs/` (patrz blok poniżej), nie polegaj na pamięci.

## Prisma 6: na co uważać

- Import klienta: `import { db } from "@/lib/db"` w kodzie aplikacji. Nie twórz nowych `new PrismaClient()` poza `src/lib/db.ts` i `prisma/seed.ts`.
- `.env` ładuje `prisma.config.ts` przez `dotenv`; Next ładuje `.env` sam.
- `npm run reset-demo` (`prisma migrate reset --force`) **kasuje całą bazę**. Agent AI może go uruchomić tylko na prośbę użytkownika.
- Plik bazy `prisma/dev.db` jest w `.gitignore`. Nie commituj go.

## Testy i jakość

- Logikę bez UI (`codes.ts`, `slots.ts` z `overlaps`, `reservations.ts`) pokrywaj testami Vitest w `*.test.ts` obok pliku.
- Zmiana w `src/lib/codes.ts` wymaga zielonego `npm test`. To serce projektu.
- Przed oddaniem większej zmiany: `npm test`, `npm run lint`, `npm run build`.
- Teksty w UI i komunikaty błędów po **polsku** (np. „Kod nieważny”, „Trwają lekcje”, „Zablokowano na 5 min”). Identyfikatory w kodzie mogą być po angielsku; nazwy statusów zostają polskie, jak w schemacie.

## Czego nie robimy (świadome cięcia)

OAuth i logowanie przez Google (mieszkaniec w aplikacji mobilnej ma konto e-mail + hasło + kod z maila; personel na stronie loguje się e-mailem i hasłem przez Auth.js, na demo „Szybkie logowanie”), prawdziwe płatności, Wallet, raport dla gminy, fizyczny sprzęt, natychmiastowe unieważnianie kodu offline (unieważnienie trafia do kłódki przy następnej synchronizacji przez listę `revoked`).
Nie dodawaj nowych zależności bez potrzeby. Hackathon premiuje działające demo, a nie architekturę.

## Git

- Małe commity, push często (4 osoby równolegle).
- Wiadomości commitów **po angielsku**, w formacie [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`, opcjonalnie z zakresem, np. `feat(lock): add offline mode toggle`.
- Bez dopisków o autorstwie AI w commitach i PR-ach (żadnego `Co-Authored-By: Claude …`).
- Nie commituj `.env`, `prisma/dev.db`, `node_modules/`, `.next/`.
- Godzina 20 = **zamrożenie funkcji**: od tego momentu tylko poprawki, README, slajdy i próby demo.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
