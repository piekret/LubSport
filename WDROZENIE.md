# WDROZENIE.md: postawienie LubSport na VPS

Instrukcja dla Claude Code (albo człowieka) uruchomionego **na serwerze**.
Serwer to współdzielony VPS: ma osobnego użytkownika, pod którym stoją inne strony zarządzane przez **pm2**.
Cel: LubSport działa pod własną domeną po HTTPS, stabilnie, **nie psuje innych stron i zjada mało RAM-u i CPU**.

> Najpierw rozpoznanie, potem plan, dopiero potem zmiany. Każdy krok z `sudo`, zmianę DNS i wpisanie sekretów zostaw człowiekowi albo poproś o zgodę.

## 0. Zasady (nie łamać)

1. **Nie ruszaj innych stron.** Żadnego `pm2 kill`, `pm2 restart all`, `pm2 delete all`, `pm2 update` ani zmian w cudzych katalogach i konfiguracjach. Komendy pm2 zawsze z nazwą procesu: `pm2 restart lubsport`.
2. **Naśladuj istniejący układ.** Jeśli inne strony leżą np. w `~/sites/<nazwa>` i mają wspólny `ecosystem.config.js`, LubSport ląduje tak samo. Nie wymyślaj nowego systemu.
3. **Sekrety wpisuje człowiek.** `RESEND_API_KEY` i inne klucze wpisuje właściciel do `.env`. Ty zostawiasz puste pole i mówisz, gdzie je wpisać. Nigdy nie wypisuj zawartości `.env` w odpowiedzi ani w logach.
4. **`sudo` tylko po zgodzie.** Dotyczy konfiguracji nginx/Caddy, certyfikatów, swapu i firewalla. Pokaż dokładne polecenia i poczekaj na „tak”.
5. **Baza poza repo.** SQLite trzymamy w osobnym katalogu danych, żeby `git pull` ani `git clean` jej nie ruszyły.
6. **Jeden proces.** Tryb `fork`, jedna instancja. Bez `cluster`: SQLite ma jednego pisarza, a dwie instancje to podwójny RAM bez zysku.

## 1. Rozpoznanie (tylko odczyt)

Zbierz i streść właścicielowi, zanim cokolwiek zmienisz:

```bash
whoami; hostname; cat /etc/os-release | head -3
nproc; free -h; df -h ~ /tmp
node -v; npm -v; which node            # nvm? systemowy? wersja ≥ 20.9 (wymóg Next 16)
pm2 -v; pm2 ls                          # jakie procesy, ile RAM-u zjadają
pm2 conf 2>/dev/null | head -20; ls ~/.pm2/modules 2>/dev/null   # czy jest pm2-logrotate
ls ~; ls ~/*/ 2>/dev/null | head -50    # gdzie leżą inne strony
find ~ -maxdepth 3 -name "ecosystem.config.*" 2>/dev/null
ss -ltnp 2>/dev/null | grep LISTEN      # zajęte porty
ls /etc/nginx/sites-enabled 2>/dev/null; ls /etc/caddy 2>/dev/null; ls /etc/apache2/sites-enabled 2>/dev/null
systemctl list-units --type=service --state=running 2>/dev/null | grep -Ei "nginx|caddy|apache|pm2"
crontab -l 2>/dev/null
```

Z tego ustal i zapisz w krótkim podsumowaniu:

- **reverse proxy:** nginx, Caddy czy Apache, i jak wyglądają konfiguracje innych stron (skopiuj ich styl);
- **katalog na aplikację** według wzorca innych stron, np. `~/sites/lubsport`;
- **wolny port** tylko na `127.0.0.1`, np. 3100, sprawdzony w `ss`;
- **domenę** (zapytaj właściciela, np. `lubsport.maksymilianwojcik.eu`) i czy DNS już wskazuje na ten serwer: `dig +short <domena>`;
- **pamięć:** ile wolnego RAM-u i czy jest swap. Od tego zależy, czy build zmieści się na serwerze (krok 4);
- **Node:** jeśli inne strony mają starszy Node, a jest nvm, zainstaluj 22 LTS obok (`nvm install 22`) i użyj go tylko dla LubSport (`interpreter` w pm2). Nie zmieniaj domyślnej wersji.

**Stop:** pokaż podsumowanie i plan (katalog, port, domena, proxy, gdzie build) i poczekaj na akceptację.

## 2. Kod

```bash
cd ~/sites                                  # albo katalog ustalony w kroku 1
git clone https://github.com/piekret/LubSport.git lubsport
cd lubsport
git checkout dev                            # albo main, gdy zespół tak zdecyduje
mkdir -p ~/data/lubsport                    # baza i kopie zapasowe, poza repo
```

Repo jest prywatne? Wtedy właściciel dodaje klucz wdrożeniowy (deploy key, tylko odczyt) albo robi klon sam.
Katalog `mobile/` na serwerze nie jest potrzebny. Leży obok i niczego nie uruchamia.

## 3. Konfiguracja `.env`

```bash
cp .env.example .env
chmod 600 .env
```

Ustaw:

```
DATABASE_URL="file:/home/<użytkownik>/data/lubsport/lubsport.db"   # ścieżka absolutna, poza repo
EXPIRY_SECONDS=900          # 15 min na płatność (na demo: 60)
RESEND_API_KEY=             # ← wpisuje właściciel
MAIL_FROM="LubSport <noreply@<zweryfikowana-domena>>"
EMAIL_VERIFICATION=         # off = konto mieszkańca aktywne od razu, bez kodu z maila; puste = kod tylko z RESEND_API_KEY
DEMO_DATE=                  # puste = dziś (seed)

# Logowanie na stronie (Auth.js), patrz sekcja 11
AUTH_SECRET=                # ← wygeneruj: openssl rand -base64 33  (zmiana = wylogowanie wszystkich)
AUTH_TRUST_HOST=true        # aplikacja stoi za nginx/Caddy
TRUST_PROXY=1               # limity prób po IP z X-Real-IP (tylko za nginx, sekcja 6)
DEMO_PASSWORD=              # ← wpisuje właściciel; hasło kont dyrektor@/operator@/trener@/anna@lubsport.test
DEMO_QUICK_LOGIN=           # 1 tylko na czas prezentacji; puste = brak przycisków logowania bez hasła

# Klucz zamków: skrót SHA-256 klucza, który wpisuje się w pinpadzie. Wygeneruj: npm run lock:key
LOCK_KEY_HASH=              # ← bez niego w produkcji synchronizacja zamków zwraca 503
```

**Klucz zamka.** `POST /api/locks/:id/sync` oddaje sekret obiektu, z którego da się policzyć każdy PIN, więc wymaga
nagłówka `Authorization: Bearer <klucz zamka>`. `npm run lock:key` losuje klucz i wypisuje dwie linie: sam klucz
(właściciel wpisuje go na iPadzie w „Montaż kłódki”, nie wklejaj go nigdzie indziej) i `LOCK_KEY_HASH=…` do `.env`.
Serwer trzyma tylko skrót. Symulator w przeglądarce (`/lock/[id]`) nie zna klucza: działa po zalogowaniu operatora MOSiR.
Lokalnie bez `LOCK_KEY_HASH` działa klucz demo `lubsport-zamek-demo` (tylko poza `NODE_ENV=production`).

**Maile a zakładanie kont.** Kod potwierdzający dociera tylko z `RESEND_API_KEY` i `MAIL_FROM` z domeny zweryfikowanej w Resend.
Z samym `onboarding@resend.dev` Resend wysyła wyłącznie na adres właściciela konta Resend, więc nikt inny nie dokończy rejestracji.
W takim wypadku (albo bez klucza) ustaw `EMAIL_VERIFICATION=off`: konto jest aktywne od razu, a maile z PIN-ami po prostu nie wychodzą.

`DEMO_PASSWORD` puste oznacza `lubsport-demo`, a to hasło jest w publicznym repo. Na serwerze z publicznym adresem
właściciel **musi** wpisać własne. Przy `DEMO_QUICK_LOGIN=1` każdy, kto zna adres, wejdzie do paneli jednym kliknięciem:
włączaj tylko na czas demo i wyłącz zaraz po nim (`pm2 restart lubsport --update-env` po zmianie `.env`).

**Strefa czasowa jest krytyczna.** Godziny rezerwacji, plan lekcji i zwroty liczymy w czasie lokalnym. Serwer w UTC przesunie wszystko o 1–2 h.
Dlatego `TZ=Europe/Warsaw` ustawiamy w pm2 (krok 5) **i** przy każdej komendzie Prisma/seed (`TZ=Europe/Warsaw npm run …`).

## 4. Instalacja, baza, build

```bash
export TZ=Europe/Warsaw
npm ci                       # pełne zależności: build i seed (tsx) potrzebują devDependencies
npm run db:deploy            # prisma migrate deploy; NIGDY `migrate dev` ani `reset-demo` na produkcji bez zgody
npm run db:seed              # tylko przy pierwszym wdrożeniu, gdy baza jest pusta: obiekty, zamki, plan lekcji, konta demo
npm run db:staff             # gdy baza już jest: zakłada/aktualizuje konta demo (hasło z DEMO_PASSWORD), niczego nie kasuje
npm run build
```

**Mało RAM-u?** `next build` potrafi zająć 1–1,5 GB.

- **Do ok. 1,5 GB wolnego:** ogranicz stertę: `NODE_OPTIONS=--max-old-space-size=1024 npm run build`.
- **Gdy build pada z braku pamięci (`Killed`, `heap out of memory`), do wyboru:**
  - swap 1–2 GB (`sudo`, zapytaj);
  - build na laptopie i wysłanie katalogu `.next` przez `rsync`. Laptop musi mieć tę samą wersję Node i ten sam commit.
- Build nie powinien iść w godzinach ruchu innych stron. Uruchom go z `nice -n 10`, żeby nie zabierał im CPU.

Sprawdź, zanim podepniesz proxy:

```bash
PORT=3100 TZ=Europe/Warsaw NODE_ENV=production npx next start -H 127.0.0.1 -p 3100 &
sleep 5; curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3100/api/facilities   # 200
kill %1
```

## 5. pm2 (oszczędnie)

Jeśli inne strony mają wspólny `ecosystem.config.js`, dopisz do niego wpis. Jeśli nie, utwórz `ecosystem.config.cjs` w katalogu aplikacji:

```js
module.exports = {
  apps: [
    {
      name: "lubsport",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3100",
      // interpreter: "/home/<użytkownik>/.nvm/versions/node/v22.x.x/bin/node",  // gdy Node dla LubSport jest z nvm
      exec_mode: "fork",
      instances: 1,
      node_args: "--max-old-space-size=256",   // sterta V8; serwer Next zwykle zajmuje 120–200 MB
      max_memory_restart: "350M",              // bezpiecznik: przy wycieku restart zamiast zjadania RAM-u innym
      env: {
        NODE_ENV: "production",
        TZ: "Europe/Warsaw",
        NEXT_TELEMETRY_DISABLED: "1",
      },
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      kill_timeout: 5000,
      time: true,                              // znaczniki czasu w logach
    },
  ],
};
```

```bash
pm2 start ecosystem.config.cjs --only lubsport
pm2 save                     # dopisuje LubSport do zapisanej listy (pm2 startup prawdopodobnie już jest; sprawdź, nie rób drugi raz)
pm2 show lubsport            # status, restarty, pamięć
```

Logi: jeśli nie ma `pm2-logrotate`, zapytaj, czy go dodać (`pm2 install pm2-logrotate`, `pm2 set pm2-logrotate:max_size 10M`). Bez niego logi rosną bez końca.

Czemu to jest lekkie:

- żadnych cronów ani workerów, bo rezerwacje wygasają „leniwie” przy zapytaniu;
- baza to jeden plik SQLite, nie trzeba osobnego serwera bazy;
- jeden proces z limitem pamięci.

## 6. Reverse proxy i HTTPS

Zrób to **tak jak dla innych stron** na serwerze. Przykład dla nginx (wymaga `sudo`, pokaż i zapytaj):

```nginx
# /etc/nginx/sites-available/lubsport  →  ln -s do sites-enabled
limit_req_zone $binary_remote_addr zone=lubsport_auth:1m rate=5r/m;
limit_req_zone $binary_remote_addr zone=lubsport_orders:1m rate=10r/m;
limit_req_zone $binary_remote_addr zone=lubsport_locks:1m rate=60r/m;   # zamek synchronizuje się co 3 s

server {
    server_name lubsport.example.pl;          # domena z kroku 1
    client_max_body_size 100k;                # aplikacja i tak odrzuca większe ciała JSON (413)

    gzip on;
    gzip_types text/plain text/css application/json application/javascript image/svg+xml;

    # Statyczne pliki Next mają hash w nazwie: można je cache'ować na zawsze.
    location /_next/static/ {
        proxy_pass http://127.0.0.1:3100;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # Rejestracja i logowanie wysyłają maile przez Resend: ogranicz, żeby nikt nie zrobił z nas spamera.
    location /api/auth/ {
        limit_req zone=lubsport_auth burst=5 nodelay;
        proxy_pass http://127.0.0.1:3100;
        include /etc/nginx/proxy_params;
    }

    # Logowanie paneli na stronie (Auth.js): ten sam limit przeciw zgadywaniu haseł.
    location /api/staff-auth/callback/ {
        limit_req zone=lubsport_auth burst=5 nodelay;
        proxy_pass http://127.0.0.1:3100;
        include /etc/nginx/proxy_params;
    }

    # Zamówienia blokują terminy na 15 min: ogranicz, żeby skrypt nie zajął całego tygodnia.
    location /api/orders {
        limit_req zone=lubsport_orders burst=10 nodelay;
        proxy_pass http://127.0.0.1:3100;
        include /etc/nginx/proxy_params;
    }

    location /api/locks/ {
        limit_req zone=lubsport_locks burst=20 nodelay;
        proxy_pass http://127.0.0.1:3100;
        include /etc/nginx/proxy_params;
    }

    location / {
        proxy_pass http://127.0.0.1:3100;
        include /etc/nginx/proxy_params;      # Host, X-Real-IP, X-Forwarded-For, X-Forwarded-Proto
        proxy_read_timeout 30s;
    }

    listen 80;
}
```

`/etc/nginx/proxy_params` ustawia m.in. `proxy_set_header X-Real-IP $remote_addr;` i
`proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Jeśli serwer nie ma tego pliku, wpisz te linie w każdy `location`.
Aplikacja ufa tym nagłówkom tylko przy **`TRUST_PROXY=1`** w `.env` (wtedy limity logowania i zamówień liczą się na adres IP klienta).
Bez tej zmiennej wszyscy dzielą jeden licznik, bo nagłówek mógłby podrobić każdy. Ustaw ją tylko, gdy port aplikacji
słucha na `127.0.0.1` i ruch idzie wyłącznie przez nginx.

**Za Cloudflare** `$remote_addr` to adres serwera Cloudflare, nie klienta: wszyscy wyglądaliby jak kilka adresów.
Wtedy w bloku `http` dodaj moduł real_ip z zakresami Cloudflare (https://www.cloudflare.com/ips/):
`set_real_ip_from 173.245.48.0/20;` (…każdy zakres…) i `real_ip_header CF-Connecting-IP;`.
Nginx podmieni wtedy `$remote_addr` na prawdziwy adres i zarówno `limit_req`, jak i `X-Real-IP` zaczną działać.

```bash
sudo nginx -t && sudo systemctl reload nginx     # reload, nie restart: inne strony nie zauważą
sudo certbot --nginx -d lubsport.example.pl      # jeśli inne strony też mają certyfikaty z certbota
```

Caddy: wystarczy blok `lubsport.example.pl { encode gzip; reverse_proxy 127.0.0.1:3100 }` i `sudo systemctl reload caddy`. Certyfikat zrobi się sam.

### Bezpieczeństwo (ważne przed publicznym adresem)

Panele personelu mają logowanie e-mailem i hasłem, a ich API sprawdza rolę (401/403, sekcja 11). Zostają trzy ryzyka:

1. **`DEMO_QUICK_LOGIN=1`** wpuszcza do paneli bez hasła (operator otwiera też symulator kłódki). Tylko na czas prezentacji.
2. **`DEMO_PASSWORD`** puste = `lubsport-demo`, czyli hasło znane z repo. Na serwerze zawsze własne.
3. **Klucz zamka jest jeden dla wszystkich zamków** (`LOCK_KEY_HASH`). Kto go wyciągnie z jednego iPada, pobierze sekret
   każdego obiektu. W produkcji każdy zamek miałby własny klucz w bezpiecznym elemencie sprzętu.

HTTPS jest wymagany: Auth.js w produkcji ustawia ciasteczka `__Secure-`, które przeglądarka przyjmuje tylko po https.
Bez certyfikatu logowanie na stronie nie zadziała.

Dodatkowa warstwa (opcjonalnie, np. gdy demo musi zostać online z `DEMO_QUICK_LOGIN=1`): hasło w proxy na panele.

```nginx
# sudo htpasswd -c /etc/nginx/.htpasswd-lubsport mosir   (hasło ustala właściciel)
location ~ ^/(operator|dyrektor|trener)(/|$) {
    auth_basic "LubSport: personel";
    auth_basic_user_file /etc/nginx/.htpasswd-lubsport;
    proxy_pass http://127.0.0.1:3100;
    include /etc/nginx/proxy_params;
}
location ~ ^/api/(operator|school-blocks|series)(/|$) {
    auth_basic "LubSport: personel";
    auth_basic_user_file /etc/nginx/.htpasswd-lubsport;
    proxy_pass http://127.0.0.1:3100;
    include /etc/nginx/proxy_params;
}
```

Nie zamykaj hasłem `/`, `/api/staff-auth`, `/api/facilities`, `/api/orders`, `/api/auth`, `/api/me` ani `/api/locks`:
używają ich strona startowa (logowanie), aplikacja mobilna i iPad.

## 7. Sprawdzenie

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<domena>/                      # 200
curl -s https://<domena>/api/facilities | head -c 200                           # JSON z obiektami
curl -s -X POST https://<domena>/api/locks/orlik-husarska-brama/sync \
  -H 'content-type: application/json' -d '{"events":[],"battery":100}' | head -c 80   # zamek działa
curl -s -o /dev/null -w "%{http_code}\n" https://<domena>/api/operator/overview # 401: API paneli wymaga logowania
curl -s https://<domena>/api/staff-auth/providers | head -c 120                 # Auth.js odpowiada (haslo, demo)
pm2 show lubsport | grep -Ei "status|restarts|memory"
date; TZ=Europe/Warsaw date                                                     # strefa się zgadza?
```

Na koniec w przeglądarce: `/` (zaloguj się jako operator@lubsport.test), `/operator` (mapa z pinezkami), `/obiekty`,
`/lock/orlik-husarska-brama`.
W `pm2 logs lubsport --lines 50` nie może być błędów.

## 8. Aplikacja mobilna z serwerem

Telefon i iPad nie muszą wtedy być w jednej sieci z laptopem, żeby rozmawiać z API:

```bash
cd mobile
EXPO_PUBLIC_API_URL=https://<domena> npx expo start --tunnel   # --tunnel: Metro też przez internet
```

## 9. Aktualizacja (skrypt `deploy.sh` w katalogu aplikacji)

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export TZ=Europe/Warsaw
cp "$(grep -oP '(?<=file:)[^"]+' .env)" "$HOME/data/lubsport/backup-$(date +%F-%H%M).db" 2>/dev/null || true
git pull --ff-only
npm ci
npm run db:deploy
nice -n 10 npm run build
pm2 reload lubsport --update-env
ls -t "$HOME"/data/lubsport/backup-*.db 2>/dev/null | tail -n +8 | xargs -r rm --   # trzymaj 7 kopii
```

`chmod +x deploy.sh`. Uruchamia go człowiek albo Claude na prośbę. Nie dodawaj automatycznych wdrożeń z crona.

## 10. Co zgłosić właścicielowi na końcu

- domenę i port, katalog aplikacji, ścieżkę bazy;
- zużycie RAM-u przez `lubsport` (z `pm2 show`) na tle innych procesów;
- czego brakuje po jego stronie: `RESEND_API_KEY` i `DEMO_PASSWORD` w `.env`, rekord DNS, ewentualnie `htpasswd`;
- czy `DEMO_QUICK_LOGIN` jest włączone (i kiedy je wyłączyć);
- jak aktualizować (`./deploy.sh`) i jak podejrzeć logi (`pm2 logs lubsport`).

## 11. Logowanie personelu na stronie

Strona to panel szkoły i MOSiR. Mieszkaniec rezerwuje w aplikacji mobilnej, a w przeglądarce tylko w planie B.

### Co jest gdzie

| Element | Plik | Uwagi |
|---|---|---|
| Logowanie (Auth.js / next-auth v5) | `src/auth.ts` | dwa providery Credentials: `haslo` (e-mail + hasło) i `demo` (szybkie logowanie) |
| Endpointy Auth.js | `src/app/api/staff-auth/[...nextauth]/route.ts` | `basePath: /api/staff-auth` |
| Kto wysłał żądanie, rola w API | `src/lib/session.ts` | `currentAccount(request)`, `requireStaff(request, [role…])` |
| Role, `checkRole`, ekran startowy roli, konta demo | `src/lib/roles.ts` | bez Node, działa też w przeglądarce |
| Konta demo bez kasowania bazy | `prisma/staff.ts`, `prisma/seed-staff.ts` | `npm run db:staff`; seed woła to samo |
| Sesja w przeglądarce | `src/components/AuthProvider.tsx`, `src/lib/use-account.ts` | `useAccount()`, `logout()` |
| Strażnik paneli (wygoda, nie ochrona) | `src/components/RequireRole.tsx` | prawdziwa ochrona jest w API |
| Strona startowa dla jury + logowanie | `src/app/page.tsx`, `src/app/StaffLogin.tsx` | |
| Mapa operatora | `src/app/operator/OperatorMap.tsx` | Leaflet + kafelki OpenStreetMap |

### Jak to działa

Są **dwa wejścia do tej samej tabeli `Account`** i tych samych haseł (scrypt, `src/lib/password.ts`):

1. **Aplikacja mobilna** (bez zmian): `POST /api/auth/login` → token, potem nagłówek `Authorization: Bearer <token>`.
2. **Strona:** Auth.js pod `/api/staff-auth/*`. Sesja to **JWT w ciasteczku httpOnly**, zaszyfrowany `AUTH_SECRET`,
   ważny 12 h. Bez nowych tabel w bazie.

Auth.js stoi pod `/api/staff-auth`, a nie pod domyślnym `/api/auth`, bo `/api/auth/login|register|verify|resend|logout`
to już kontrakt z aplikacją mobilną.

`currentAccount(request)`: najpierw nagłówek Bearer, potem ciasteczko. W obu przypadkach konto jest **czytane z bazy przy
każdym żądaniu**, więc zmiana roli albo usunięcie konta działa od razu, nawet przy ważnym ciasteczku.
Nazwa w nagłówku panelu nie jest w bazie: `displayName()` z `roles.ts` (rola personelu albo e-mail mieszkańca).

| Endpoint | Role |
|---|---|
| `GET /api/school-blocks` | DYREKTOR, OPERATOR, TRENER |
| `POST /api/school-blocks`, `DELETE /api/school-blocks/:id`, `GET …/preview`, `GET …/cancelled` | DYREKTOR |
| `/api/operator/*` | OPERATOR |
| `GET /api/series` | TRENER (tylko swój klub), OPERATOR, DYREKTOR |
| `POST /api/series` | OPERATOR |
| `GET /api/me`, `POST /api/orders` | każde zalogowane konto (Bearer albo ciasteczko); zamówienie także anonimowo z `userName` |

Bez logowania (celowo): `/api/facilities/*`, `/api/orders/:id*` (id zamówienia jest losowy), `/api/locks/:id/sync`, `/api/auth/*`.

Konta demo (`DEMO_ACCOUNTS` w `src/lib/roles.ts`, hasło `DEMO_PASSWORD`; domena `.test` nie przyjmuje poczty):
`dyrektor@`, `operator@`, `trener@` (klub „KS Siatkarz”) i `anna@lubsport.test` (mieszkaniec, plan B).
Przy `DEMO_QUICK_LOGIN=1` provider `demo` loguje na nie bez hasła. Flaga jest czytana przy każdym żądaniu: wystarczy restart z nowym env.

### Do dokończenia (dla kolejnego agenta)

1. **Limit prób logowania w aplikacji.** Auth.js go nie ma; teraz tylko `limit_req` w nginx (sekcja 6). Lepiej: licznik
   nieudanych prób na e-mail w bazie (jak `codeAttempts`) w `authorize()` w `src/auth.ts`.
2. **Zmiana hasła personelu.** Teraz tylko `DEMO_PASSWORD` + `npm run db:staff` (jedno hasło dla wszystkich kont demo).
   Docelowo osobne konta z zaproszeniem mailem i zmianą hasła w panelu.
3. **Dyrektor przypisany do szkoły.** Dziś dyrektor widzi i blokuje wszystkie obiekty. Do zrobienia: `Account.school`
   (albo tabela uprawnień) i filtr w `POST /api/school-blocks`, `preview`, `cancelled`.
4. **Ekran wydawania serii klubom** (operator). `POST /api/series` wymaga roli OPERATOR, ale ekranu jeszcze nie ma.
5. **Dane osobowe u dyrektora.** Podgląd i lista odwołań pokazują `userName`, a dla kont to e-mail mieszkańca.
   Rozważyć maskowanie (np. `an…@gmail.com`).
6. **`/moje` w przeglądarce** wrzuca odwołania mieszkańca (zwrot z `refund`) do grupy „Odwołane przez szkołę”.
   Rozróżnić po `cancelledAt`/`refund` (aplikacja mobilna robi to już dobrze).
7. **Kafelki mapy.** `tile.openstreetmap.org` wystarcza na demo i mały ruch (podpis jest). Przy większym ruchu własny
   serwer kafelków albo płatny dostawca: https://operations.osmfoundation.org/policies/tiles/
8. **CSP i nagłówki bezpieczeństwa** w `next.config.ts` (`img-src` dla kafelków OSM).
9. **Sekret obiektu w `/api/locks/:id/sync`** (sekcja 6): kłódka powinna dostać własny klucz urządzenia.
