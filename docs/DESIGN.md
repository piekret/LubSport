# LubSport: system wizualny

Krótka ściąga dla każdego, kto robi ekran. Tokeny są w [`src/app/globals.css`](../src/app/globals.css), fonty w [`src/app/layout.tsx`](../src/app/layout.tsx), ikony w [`src/components/ui/Icon.tsx`](../src/components/ui/Icon.tsx).
Wzorcowe ekrany: `/operator` (panel) i `/lock/[id]` (urządzenie).

## Kierunek

Spokojny, urzędowy styl „szwajcarski”: jasne betonowe tło, białe panele z linią 1px, tekst w kolorze atramentu. **Kolor tylko dla statusu.** Jedyny „efektowny” element to kłódka: grafitowe urządzenie z odblaskowym wyświetlaczem LCD.

Nie używamy: gradientów, poświat (`glow`), emoji jako ikon, etykiet WERSALIKAMI, kart z cieniem na wszystkim.

## Kolory (klasy Tailwind)

| Rola | Klasa | Kiedy |
|---|---|---|
| tło strony | `bg-canvas` | `<body>` już to ma |
| panel | `panel` (komponent) albo `bg-surface border border-line` | sekcje, tabele |
| tekst | `text-ink`, pomocniczy `text-muted`, drugorzędny `text-ink-soft` | |
| linie | `border-line`, mocniejsze `border-line-strong` | |
| status | `text-ok` / `text-warn` / `text-danger` / `text-info` (+ tła `bg-ok-bg` itd.) | **zawsze z ikoną albo tekstem**, nigdy sam kolor |

Kontrast wszystkich par sprawdzony (min. 4,5:1).

**Typy obiektów** (strona mieszkańca): `text-turf`/`bg-turf-bg` (orlik), `text-wood`/`bg-wood-bg` (sala), `text-pool`/`bg-pool-bg` (basen). Używaj przez `facilityTheme(type)` z `src/components/FacilityPlan.tsx`.

**Panel placówki** (`/dyrektor`): `board` (zieleń szkolnej tablicy, przyciski `.btn-board`), tło `bg-corridor`. Tydzień obiektu to plan lekcji: lekcje zakreskowane klasą `.hatch`, wydarzenia szkoły zamalowane na `board`, rezerwacje mieszkańców obrysowane na `warn`.

## Rysunek obiektu

`<FacilityPlan type="orlik" className="h-28 w-full bg-turf-bg" />` rysuje linie boiska, parkietu albo torów basenu w kolorze typu. To jedyny ozdobny element strony mieszkańca: nagłówek karty obiektu, strony terminów i zamówienia. Nie dokładaj obok niego innych ozdób.

## Typografia

- **Public Sans**: cały interfejs. Cyfry są tabelaryczne (kolumny się nie rozjeżdżają).
- **IBM Plex Mono** (`font-mono`): tylko PIN-y i wyświetlacz kłódki.
- Skala: 12–13 px meta, 14 px tekst w tabelach, 15–16 px nagłówki sekcji, 17 px nazwa aplikacji, 48 px PIN w oknie.
- Zdania, nie wersaliki: „Kod serwisowy”, nie „KOD SERWISOWY”.

## Komponenty (w `globals.css`)

- Przyciski: `btn btn-primary` (jedna główna akcja na widok), `btn btn-secondary`, `btn btn-quiet`.
- `panel`, `badge badge-ok|warn|danger|neutral`, `field` (pola formularzy).
- `ResidentHeader` (`src/components/ResidentHeader.tsx`): pasek u góry ekranów mieszkańca.
- Ikony: `<Icon name="lock" />`, `<BatteryIcon level={18} />`. Ikona obok tekstu jest dekoracyjna; przycisk z samą ikoną potrzebuje `aria-label`.

## Ruch

Tylko w odpowiedzi na zdarzenie: `anim-rise` (pojawienie się komunikatu, okna), `anim-arrive` (nowy wiersz, np. alert). `prefers-reduced-motion` wyłącza animacje globalnie.

## Teksty

Po polsku, konkretnie, w trybie działania: „Oznacz jako rozwiązany”, „Wydaj kod serwisowy”. Komunikat błędu mówi, co się stało i co zrobić dalej, bez przepraszania.
