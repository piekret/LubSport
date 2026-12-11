# Prezentacja: plan i skrypt demo

**Sprzęt:** laptop (Mac albo Windows) podpięty do rzutnika + iPad jako kłódka.
Na laptopie po lewej emulator telefonu z aplikacją mieszkańca, po prawej przeglądarka z panelem operatora / dyrektora.
iPad stoi na stole przodem do jury (najlepiej na stojaku). Kłódka jest powiększona na cały ekran, widać ją z kilku metrów.

| Kto | Co robi na scenie |
|---|---|
| **Paweł** | otwiera (problem, 40 s), klika panel dyrektora (S3), zamyka |
| **Maks** | telefon (emulator) i iPad: rezerwacja, płatność, PIN, offline, bezpiecznik dyrektora, zgadywanie kodu |
| **Patryk** | panel operatora: alerty, bateria, kod serwisowy; odpowiada na pytania o backend i bezpieczeństwo |

## Przygotowanie (30 min przed)

1. **Sieć:** laptop i iPad w tej samej sieci. Wi-Fi hackathonu zwykle izoluje urządzenia, więc od razu hotspot z telefonu (i drugi telefon w zapasie).
2. Laptop, w katalogu repo:
   ```bash
   npm run reset-demo        # czysta baza + konta demo; w .env: DEMO_DATE = dzień prezentacji, AUTH_SECRET, DEMO_QUICK_LOGIN=1
   npm run dev:lan
   ```
   W drugim terminalu: `cd mobile && npx expo start`, potem `i` (Mac, symulator iOS) albo `a` (Windows, emulator Android z Google Play).
3. **iPad:** Expo Go → zeskanuj QR → wybierz zamek **Orlik przy Husarskiej · Brama** (albo ten obiekt, który rezerwujecie w demo). Sprawdź, czy stopka mówi „Zsynchronizowano”. Jasność na maksimum, tryb Nie przeszkadzać, **Dostęp nadzorowany** włączony, ładowarka podpięta.
4. **Konto w telefonie:** `anna@lubsport.test`, hasło z `DEMO_PASSWORD` (puste = `lubsport-demo`). Seed zakłada je przy `reset-demo` i przypina do niego rezerwacje demo, więc nie czekamy na maila na scenie. Rejestrację na żywo robimy tylko, jeśli sieć i Resend działają na próbie: mail z kodem, który przychodzi w kilka sekund, robi wrażenie.
5. **Przeglądarka:** sesja logowania jest jedna na przeglądarkę, więc operator i dyrektor w **dwóch różnych oknach**: zwykłe okno → „Szybkie logowanie” → Operator MOSiR, okno prywatne (albo drugi profil) → Dyrektor szkoły. Powiększenie 125%.
6. Próba całego skryptu z zegarem. Dwa razy.

## Skrypt (ok. 5 min)

| Czas | Kto | Co pokazujemy | Co mówimy |
|---|---|---|---|
| 0:00 | Paweł | slajd z problemem | Orliki i sale po lekcjach stoją puste: nikt nie ma czasu na klucze i rezerwacje. |
| 0:40 | Maks | **telefon:** mapa Lublina z cenami, filtr „Orliki” → Orlik przy Husarskiej → dwie wieczorne godziny → „Rezerwuję” | Mieszkaniec widzi od razu, gdzie i za ile jest wolne. |
| 1:20 | Maks | „Zapłać” → bilet z PIN-em (**S1**) | PIN powstaje dopiero po płatności. Nieopłacona rezerwacja po prostu wygasa (S2) i nigdy nie miała kodu. |
| 1:50 | Maks | **iPad:** menu (przytrzymaj „LubSport”) → **Zasięg OFF** → wpisz PIN | Kłódka nie ma internetu. A mimo to… |
| 2:10 | Maks | LCD: „Kod na inny termin”, np. „wt 19:00–21:00” → menu → „Na termin ostatniego kodu” → ten sam PIN → **Otwarte**, zielona dioda | …sama policzyła z wspólnego sekretu, kiedy ten kod działa. Nic do niej nie wysyłaliśmy. |
| 2:50 | Maks | menu → „Środa 10:00 (lekcje)” → LCD „Trwają lekcje” → PIN → odmowa | Bezpiecznik dyrektora siedzi w samym zamku: w godzinach lekcji nie wejdzie nikt z zewnątrz, nawet gdy serwer się pomyli. |
| 3:20 | Maks | 5 × zły PIN → „Zablokowano” → Zasięg ON | Ktoś zgaduje kod… |
| 3:30 | Patryk | **/operator:** alert „Zgadywanie kodu” (**S6**); na iPadzie bateria 18% → alert baterii → „Kod serwisowy” | …operator MOSiR widzi to od razu i wydaje 15-minutowy kod serwisowy (**S7**). |
| 4:00 | Maks | kod serwisowy na iPadzie → Otwarte (działa też w lekcjach) | Serwisant wchodzi zawsze. |
| 4:20 | Paweł | **/dyrektor:** blokada na sobotę → odwołana rezerwacja mieszkańca (**S3**) | Szkoła zmienia plan, a system sam odwołuje kolidujące rezerwacje i daje znać mieszkańcowi. |
| 4:45 | Paweł | slajd końcowy | *„Wchodzisz bez kluczy, szkoła śpi spokojnie, a kod działa nawet bez zasięgu.”* |

Jeśli zostaje czas: **odwołanie** na telefonie (Rezerwacje → „Odwołaj rezerwację”): wykres pokazuje, że do 24 h przed wraca 100%, a potem z każdą godziną coraz mniej. Odwołany PIN kłódka odrzuci po synchronizacji.
Albo **trener (S4)**, menu → „Wtorek 18:30 (klub)” → stały PIN klubu otwiera; „+1 dzień” → ten sam PIN już nie.

## Plan B

| Co padło | Co robimy |
|---|---|
| iPad stracił sieć | Nic: kłódka działa offline, o ile zsynchronizowała się wcześniej. Tak to właśnie sprzedajemy. |
| Expo Go na iPadzie | Safari na iPadzie: `http://<IP-laptopa>:3000/lock/orlik-husarska-brama` (kłódka w przeglądarce). |
| Emulator | Ścieżka mieszkańca w przeglądarce: `/obiekty` → rezerwacja → płatność → bilet. |
| Mail nie przychodzi | Konto demo jest już założone; kod widać też w konsoli `npm run dev:lan`. |

## Pytania, których się spodziewamy

- **„6 cyfr da się zgadnąć?”** Po 5 błędach blokada na 5 min i alert. Kłódka akceptuje kilkaset okien na dobę, więc jeden strzał to ok. 0,05% szansy, a po 5 próbach koniec.
- **„A jak ktoś wyciągnie sekret z kłódki?”** Sekret jest osobny dla każdego obiektu, więc otworzy najwyżej drzwi tego obiektu.
  W produkcji: siedzi w bezpiecznym elemencie zamka (jak w zamkach TTLock), transmisja jest szyfrowana (AES), a po wycieku sekret
  się wymienia i stare PIN-y przestają działać. W demo: sekret dostaje tylko zamek, który przy synchronizacji poda swój klucz
  (`Authorization: Bearer`), i tylko po HTTPS. Bez klucza serwer odpowiada 401 i nie zwraca żadnych danych.
- **„Czy da się włamać przez API?”** Sekretów obiektów nie zwraca żadne API dla mieszkańca, dyrektora ani operatora, tylko
  synchronizacja zamka z jego kluczem (serwer trzyma sam skrót klucza i porównuje go w stałym czasie). Panele sprawdzają rolę
  na serwerze. Zgadywanie haseł blokują limity po IP i adresie (5 błędów z jednego miejsca, 20 z IP, 30 na konto w 10 min),
  zamówienia mają limit 10 żądań z IP i najwyżej 2 nieopłacone naraz, żeby nikt nie zajął skryptem całego tygodnia.
  Za duże żądania (ponad 100 KB) dostają 413. Znane ograniczenie: dyrektor nie jest przypisany do swojej szkoły.
- **„Jak unieważnić kod offline?”** Świadomy kompromis: zwrot trafia na listę unieważnień, którą kłódka dostaje przy najbliższej synchronizacji.
- **„Płatności?”** Mock. W produkcji Przelewy24 / BLIK; PIN generuje się w webhooku po potwierdzeniu płatności.
- **„Dane osobowe?”** Mieszkaniec podaje tylko e-mail. Hasła hashowane (scrypt), sesje trzymamy jako skrót tokenu.
- **„Ile to kosztuje szkołę?”** Zamek z klawiaturą i Bluetooth/LTE to kilkaset zł. Bez etatu woźnego wieczorem.
