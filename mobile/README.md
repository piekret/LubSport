# LubSport: aplikacja mobilna (Expo)

Jeden projekt, dwa tryby:

- **telefon** (emulator Android / symulator iOS / prawdziwy telefon): aplikacja mieszkańca. Konto e-mail + hasło + kod z maila, mapa Lublina z cenami, rezerwacja kilku godzin, płatność testowa, bilety z PIN-em.
- **iPad**: pinpad kłódki. Wykrywany sam (`Platform.isPad`). Sprawdza PIN offline tą samą logiką co serwer (`../src/lib/codes.ts`, `lock.ts`).

Tryb można wymusić: `EXPO_PUBLIC_APP_MODE=pinpad` albo `resident`.

## Uruchomienie

Backend (w katalogu głównym repo) **musi** nasłuchiwać w sieci:

```bash
npm run dev:lan
```

Aplikacja:

```bash
cd mobile
npm install
npx expo start
```

| Gdzie | Jak |
|---|---|
| Mac, symulator iOS | Xcode z App Store, potem w terminalu Expo klawisz `i` |
| Windows/Mac, emulator Android | Android Studio → Device Manager → telefon z obrazem **Google Play** (mapy), uruchom emulator, potem klawisz `a` |
| iPad / telefon | **Expo Go** z App Store / Google Play, ta sama sieć Wi-Fi co laptop, zeskanuj kod QR z terminala aparatem |

Adres API aplikacja zgaduje sama: ten sam komputer co Metro, port 3000 (na emulatorze Androida `10.0.2.2`).
Gdy coś nie gra, ustaw go ręcznie: `EXPO_PUBLIC_API_URL=http://192.168.1.23:3000 npx expo start`.
Stopka pinpada pokazuje stan sieci i adres, z którym się łączy.

**Z serwerem (VPS) zamiast laptopa:** `EXPO_PUBLIC_API_URL=https://<adres-serwera> npx expo start`.
Dane i PIN-y idą wtedy z serwera, a laptop serwuje tylko kod aplikacji (Metro). Gdy telefon i laptop są w różnych sieciach,
dodaj `--tunnel`. Aplikacja bez laptopa (własna ikona na iPadzie) wymaga buildu przez EAS i konta Apple Developer.

**Sieć na hackathonie:** Wi-Fi dla gości często blokuje ruch między urządzeniami. Wtedy laptop i iPad podłączcie do hotspotu z telefonu.

## Maile (kod potwierdzający konto, opcjonalny)

Wysyła je backend przez [Resend](https://resend.com). W głównym `.env`:

```
RESEND_API_KEY=re_...
MAIL_FROM="LubSport <lubsport@twoja-domena.pl>"
```

Bez klucza (albo z `EMAIL_VERIFICATION=off`) kodu nie ma: konto jest aktywne od razu po „Załóż konto”.

## Pinpad: obsługa

- Pierwsze uruchomienie: wybierz zamek („Montaż kłódki”). Kłódka pobiera sekret obiektu i plan lekcji, potem działa bez internetu.
- **Menu serwisowe:** przytrzymaj napis „LubSport” na kłódce przez 1,6 s. Zasięg ON/OFF, zegar demo, bateria, zdjęcie blokady, ostatnie zdarzenia, zmiana zamka.
- Po „Kod na inny termin” menu ma przycisk **„Na termin ostatniego kodu”**: przestawia zegar demo tak, żeby ten sam PIN otworzył.
- Na prezentację włącz na iPadzie **Dostęp nadzorowany** (Ustawienia → Dostępność), żeby nikt nie wyszedł z aplikacji.

## Kod

```
src/app/           ekrany (expo-router): (auth) logowanie/rejestracja/kod, (tabs) mapa/rezerwacje/konto,
                   obiekt/[id], zamowienie/[id], pinpad
src/components/    UI, bilet, pinezka z ceną
src/lib/           api.ts (adres API, fetch), auth.tsx (sesja w SecureStore), theme.ts, format.ts
```

`@shared/*` to `../src/lib/*` (konfiguracja w `tsconfig.json` i `metro.config.js`). Sprawdzenie typów: `npx tsc --noEmit`.
