"use client";
// Mapa obiektów dla mieszkańca (/obiekty): pinezka z ceną za godzinę w kolorze typu obiektu (murawa, parkiet, woda),
// klik → /obiekty/[id]. Wzór: mobile/src/app/(tabs)/index.tsx i PricePin. Właściciel: B.
// Leaflet ładujemy dynamicznie w useEffect (dotyka `window`), kafelki OpenStreetMap z podpisem, jak w OperatorMap.
import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const LUBLIN: [number, number] = [51.2465, 22.5684];

// Kolory typów z globals.css (te same co plany obiektów na liście).
const KOLOR: Record<string, string> = {
  orlik: "var(--color-turf)",
  sala: "var(--color-wood)",
  basen: "var(--color-pool)",
};

export type ObiektNaMapie = {
  id: string;
  name: string;
  type: string;
  pricePerHour: number;
  lat: number | null;
  lng: number | null;
};

// Nazwy pochodzą z bazy, a Leaflet wstawia HTML: zawsze escapujemy.
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function pinezka(o: ObiektNaMapie, wolny: boolean): string {
  const kolor = KOLOR[o.type] ?? KOLOR.sala;
  return `<div class="lubsport-price-pin${wolny ? "" : " is-full"}" style="--pin:${kolor}">
    <span class="lubsport-price-pin-pill">${o.pricePerHour} zł</span>
    <span class="lubsport-price-pin-tail" aria-hidden="true"></span>
  </div>`;
}

export default function FacilitiesMap({
  obiekty,
  wolne,
}: {
  obiekty: ObiektNaMapie[];
  /** id obiektu → czy ma wolny termin w tym tygodniu; brak wpisu = jeszcze nie wiadomo (pinezka kolorowa). */
  wolne: Record<string, boolean> | null;
}) {
  const router = useRouter();
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const [ready, setReady] = useState(false);
  const [blad, setBlad] = useState(false);

  useEffect(() => {
    let cancelled = false;
    import("leaflet")
      .then((mod) => {
        if (cancelled || !el.current) return;
        const L = mod.default;
        const map = L.map(el.current, { scrollWheelZoom: false }).setView(LUBLIN, 12);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);
        leafletRef.current = L;
        mapRef.current = map;
        layerRef.current = L.layerGroup().addTo(map);
        setReady(true);
      })
      .catch(() => !cancelled && setBlad(true));
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const naMapie = obiekty.filter((o) => typeof o.lat === "number" && typeof o.lng === "number");
  // Klucz zmienia się tylko, gdy zmienia się zestaw pinezek (filtr) albo ich wygląd (wolne terminy).
  const klucz = naMapie.map((o) => `${o.id}:${o.pricePerHour}:${wolne?.[o.id] ?? "?"}`).join("|");

  // Lista nie odświeża się sama, więc przy zmianie po prostu rysujemy pinezki od nowa.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();
    for (const o of naMapie) {
      const wolny = wolne?.[o.id] ?? true;
      L.marker([o.lat!, o.lng!], {
        title: `${o.name}, ${o.pricePerHour} zł za godzinę${wolny ? "" : ", brak wolnych terminów w tym tygodniu"}`,
        keyboard: true, // Tab + Enter działa jak klik
        icon: L.divIcon({ className: "", html: pinezka(o, wolny), iconSize: [56, 38], iconAnchor: [28, 38] }),
        riseOnHover: true,
      })
        .bindTooltip(esc(o.name), { direction: "top", offset: [0, -38] })
        .on("click", () => router.push("/obiekty/" + o.id))
        .addTo(layer);
    }
    if (naMapie.length > 1) {
      map.fitBounds(L.latLngBounds(naMapie.map((o) => [o.lat!, o.lng!] as [number, number])), { padding: [50, 50] });
    } else if (naMapie.length === 1) {
      map.setView([naMapie[0].lat!, naMapie[0].lng!], 14);
    }
    // naMapie i wolne są zawarte w `klucz`; router jest stały.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, klucz]);

  return (
    <section aria-label="Mapa obiektów" className="panel mt-6 overflow-hidden">
      <div className="relative">
        <div
          ref={el}
          className="h-[300px] w-full bg-subtle sm:h-[360px]"
          role="application"
          aria-label="Mapa Lublina z obiektami i ceną za godzinę. Wybierz pinezkę, żeby zobaczyć wolne godziny."
        />
        {!ready && !blad && (
          <p className="absolute inset-0 grid place-items-center text-sm text-muted" role="status">
            Wczytywanie mapy…
          </p>
        )}
        {blad && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted" role="status">
            Nie udało się wczytać mapy. Obiekty są na liście poniżej.
          </p>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-sm text-ink-soft">
        <span>Cena za godzinę. Kliknij pinezkę, żeby wybrać godziny.</span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-full border border-line-strong bg-surface" aria-hidden />
          biała: brak wolnych terminów w tym tygodniu
        </span>
      </p>
    </section>
  );
}
