# Co dalej: zadania do końca hackathonu

Stan na 10.12, wieczór. Na `dev` jest już:
- aplikacja mobilna: mieszkaniec i iPad-pinpad;
- konta z rolami i logowanie personelu na stronie;
- maile: kod przy rejestracji, PIN po płatności, odwołanie przez szkołę, odwołanie przez mieszkańca;
- odwołanie rezerwacji ze zwrotem zależnym od czasu;
- mapa operatora.

Kontrakt API: [KROK_PO_KROKU.md](KROK_PO_KROKU.md). Plan prezentacji: [PREZENTACJA.md](PREZENTACJA.md).

**Godzina 20 = zamrożenie funkcji.** Potem tylko poprawki, próby demo i slajdy. Jeśli zadanie nie zdąży, wycinamy je, a nie przesuwamy próby.

---

## Paweł: mieszkaniec na stronie, tak jak w aplikacji

Cel: mieszkaniec z laptopa robi to samo co w telefonie:
- zakłada konto z kodem z maila;
- loguje się;
- wybiera obiekt na mapie;
- rezerwuje kilka godzin;
- płaci;
- ma bilet z PIN-em;
- odwołuje rezerwację ze zwrotem.

Backend jest gotowy, potrzebne są tylko ekrany. Wzorem jest aplikacja w `mobile/src/app/`: te same kroki i teksty, w Twoim stylu strony.

Wszystkie endpointy poniżej przyjmują ciasteczko logowania strony (Auth.js), więc wystarczy zwykły `fetch` bez tokenu.
Logowanie `haslo` w `src/auth.ts` przyjmuje już konta mieszkańców (rola `MIESZKANIEC`, start na `ROLE_HOME` = `/obiekty`).

Kolejność (każdy punkt to osobny, działający commit):

1. **Strona startowa `/`.** Obok „Logowanie dla szkoły i MOSiR” dodaj sekcję dla mieszkańca: „Zaloguj się” i „Załóż konto”.
   - Zmień tekst „Aplikacja mieszkańca jest na telefonie” na: telefon albo przeglądarka.
   - Plan B „rezerwacja jako Anna” może zostać.
2. **Rejestracja `/konto/rejestracja`:** e-mail i hasło (min. 8 znaków) → `POST /api/auth/register` → przejście na `/konto/kod?email=…`.
   - 409 („konto już potwierdzone”) → link do logowania.
   - 502 → „Nie udało się wysłać maila, spróbuj za chwilę”.
3. **Kod z maila `/konto/kod`:**
   - 6 pól albo jedno pole `inputMode="numeric"` → `POST /api/auth/verify {email, code}`.
   - Po sukcesie zaloguj przez `signIn("haslo", {email, password})`. Hasło trzymaj w stanie z kroku 2, bez `localStorage`.
   - „Wyślij kod ponownie” → `POST /api/auth/resend`, przycisk zablokowany 60 s (serwer i tak zwraca 429).
   - Wzór: `mobile/src/app/(auth)/kod.tsx`.
4. **Mapa obiektów na `/obiekty`:**
   - Leaflet jak w `src/app/operator/OperatorMap.tsx`; pinezka z ceną za godzinę, klik → `/obiekty/[id]`.
   - Dane: `GET /api/facilities` (pola `lat`, `lng`, `pricePerHour`).
   - Pod mapą zostaje lista, bo ktoś może woleć listę.
   - Wzór: `mobile/src/app/(tabs)/index.tsx`.
5. **Rezerwacja.** `/obiekty/[id]` (WeekGrid) i `/zamowienie/[id]` już działają. Sprawdź tylko:
   - że przy zalogowanym mieszkańcu zamówienie idzie na jego konto (`accountId`), a nie na „Annę”;
   - że po płatności przychodzi mail z PIN-em.
6. **Odwołanie na `/moje`.** Przy każdym opłaconym bilecie przycisk „Odwołaj rezerwację”. Otwiera okno albo stronę `/moje/odwolaj/[id]` z:
   - kwotą „Odzyskasz teraz X zł” i procentem: `quoteRefund(price, startOf(date, from), new Date())` z `src/lib/refund.ts`;
   - wykresem słupkowym z `refundCurve()` (25 słupków; minione szare, „teraz” wyróżnione);
   - tekstem „Zwrot spadnie do N% za …” (pola `nextDropAt`, `nextRefundPercent`);
   - potwierdzeniem i wywołaniem `POST /api/me/reservations/:id/cancel`. Odpowiedź: `{refund, fee, feePercent}`.
   - Po sukcesie: ekran „Odwołano, zwrot X zł”. Rezerwacja sama przejdzie do „Minione” (grupuje to `groupMyReservations` po `cancelledBy`).
   - Wzór ekranu: `mobile/src/app/odwolaj/[id].tsx`.
7. **Nagłówek mieszkańca** (`ResidentHeader`): „Obiekty”, „Moje rezerwacje”, e-mail i „Wyloguj”.

Gotowe, gdy na laptopie da się przejść całą ścieżkę:
- rejestracja (mail z kodem; bez `RESEND_API_KEY` kod jest w terminalu serwera);
- mapa → obiekt → 2 godziny → płatność;
- bilet na `/moje`;
- odwołanie z wykresem i ten sam PIN odrzucony na `/lock/...` po synchronizacji.

Przed pushem: `npm test`, `npm run lint`, `npm run build`.

Nie zmieniaj kształtu odpowiedzi API. Jeśli czegoś brakuje, napisz do Patryka.

---

## Patryk: backend i dane demo

1. **Seed pod demo odwołania.** Anna ma mieć opłaconą rezerwację **jutro rano** (ok. 10–14 h od startu prezentacji), żeby na scenie było widać częściowy zwrot. Druga rezerwacja dalej niż za 24 h: tam zwrot jest pełny.
   - Godziny licz od `DEMO_DATE`, tak jak resztę seeda.
2. **Limit rejestracji i logowania** (Resend jest płatny i ma limity):
   - `POST /api/auth/register` i `/login`: max 5 prób na e-mail na 10 min, w pamięci procesu (zwykła `Map`, bez Redisa), 429 z polskim komunikatem;
   - test w Vitest.
3. **Testy endpointu odwołania.** Logika jest w `src/lib/refund.ts` (testy są), ale nie ma testu, że:
   - drugie odwołanie zwraca 409;
   - nie da się odwołać cudzej rezerwacji;
   - po starcie jest 409.
   - Jeśli testy tras są za drogie w czasie, opisz scenariusz w `docs/` jako ręczny test na próbę.
4. **Sprawdź, czy maile się nie gryzą:**
   - w mailu „szkoła odwołała” dopisz kwotę zwrotu (`refund`, czyli cała cena; pole jest już w bazie);
   - przy odwołaniu przez mieszkańca mail już idzie (`notifyCancelledByResident`).

---

## Maks: aplikacja, iPad i wdrożenie

1. **Android:** emulator na Windowsie (Expo Go z Google Play) przejść całą ścieżkę: rejestracja, rezerwacja, płatność, bilet, odwołanie. Poprawić, co się rozjedzie (cienie, czcionki, klawiatura).
2. **iPad fizyczny:** pinpad przez hotspot i synchronizacja. Sprawdzić czytelność z 3 m.
3. **VPS:** postawić według [WDROZENIE.md](../WDROZENIE.md), w `.env`:
   - `AUTH_SECRET`, `AUTH_TRUST_HOST=true`;
   - własne `DEMO_PASSWORD`;
   - `RESEND_API_KEY` i `MAIL_FROM` ze zweryfikowanej domeny;
   - `DEMO_QUICK_LOGIN=1` tylko na czas prezentacji.

   Po wdrożeniu aplikacja: `EXPO_PUBLIC_API_URL=https://<domena>`. Wtedy telefon i iPad nie muszą być w sieci laptopa.
4. **Próby demo** według [PREZENTACJA.md](PREZENTACJA.md), dwa razy, z zegarem:
   - operator i dyrektor w dwóch oknach przeglądarki (sesja jest jedna na przeglądarkę);
   - konto w telefonie: `anna@lubsport.test`.

---

## Wspólne zasady, żeby się nie gryzło

- **Odwołanie ma dwa źródła:**
  - `cancelledBy = "SZKOLA"` (blokada dyrektora, zawsze pełny zwrot);
  - `cancelledBy = "MIESZKANIEC"` (zwrot z `src/lib/refund.ts`).

  Ekrany rozróżniają je po tym polu, a nie po samym statusie `ANULOWANA`.
- **Zwrot liczy jedna funkcja:** `quoteRefund` w `src/lib/refund.ts`. Nie liczcie procentów w komponentach.
- **Aplikacja mobilna jest tylko dla mieszkańców.** Konto personelu dostaje w niej komunikat, żeby zalogować się na stronie.
- **Nowa migracja na `dev`:** po pullu uruchom `npm run db:deploy`. Gdy coś nie gra z bazą, `npm run reset-demo`: kasuje bazę i zakłada konta demo od nowa.
