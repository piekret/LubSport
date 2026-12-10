"use client";
// Mapa Lublina w panelu operatora: pinezka na każdy obiekt, kolor i tekst według stanu zamków
// (alert, brak łączności, niska bateria, w porządku). Leaflet + kafelki OpenStreetMap, bez klucza API.
//
// Leaflet dotyka `window` przy imporcie, więc ładujemy go dynamicznie w useEffect (nie przy renderze na serwerze).
// Kafelki: zasady OSM wymagają podpisu „© OpenStreetMap” (jest) i rozsądnego ruchu. Na produkcji z dużym
// ruchem warto przejść na własny serwer kafelków albo płatnego dostawcę (docs/WDROZENIE_VPS.md).
import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef, useState } from "react";
import {
  LOW_BATTERY,
  MAP_STATUS_LABEL,
  isOnline,
  mapStatus,
  type MapStatus,
  type OperatorAlert,
  type OperatorFacility,
} from "@/lib/operator";

const LUBLIN: [number, number] = [51.2465, 22.5684];

// Kolory z docs/DESIGN.md (tokeny w globals.css). Kolor zawsze razem z tekstem stanu.
const KOLOR: Record<MapStatus, string> = {
  alert: "var(--color-danger)",
  offline: "var(--color-muted)",
  bateria: "var(--color-warn)",
  ok: "var(--color-ok)",
};

// Pinezki z problemem nad pozostałymi, gdy się nakładają.
const zIndex = (s: MapStatus) => (s === "alert" ? 1000 : s === "ok" ? 0 : 500);

// Nazwy pochodzą z bazy, a Leaflet wstawia HTML: zawsze escapujemy.
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function pinezka(f: OperatorFacility, status: MapStatus): string {
  return `<div class="lubsport-pin" style="--pin:${KOLOR[status]}">
    <span class="lubsport-pin-dot" aria-hidden="true"></span>
    <span class="lubsport-pin-name">${esc(f.name)}</span>
  </div>`;
}

function dymek(f: OperatorFacility, status: MapStatus, nowMs: number): string {
  const zamki = f.locks
    .map((l) => {
      const online = isOnline(l, nowMs);
      const niska = l.battery < LOW_BATTERY;
      return `<li><span>${esc(l.name)}</span><span style="color:${niska ? KOLOR.bateria : "inherit"}">${l.battery}%</span><span style="color:${online ? KOLOR.ok : KOLOR.offline}">${online ? "online" : "offline"}</span></li>`;
    })
    .join("");
  return `<div class="lubsport-popup">
    <p class="lubsport-popup-title">${esc(f.name)}</p>
    <p class="lubsport-popup-sub">${esc(f.school)}${f.district ? ", " + esc(f.district) : ""}</p>
    <p class="lubsport-popup-status" style="color:${KOLOR[status]}">${MAP_STATUS_LABEL[status]}</p>
    <ul>${zamki}</ul>
  </div>`;
}

export default function OperatorMap({
  facilities,
  alerts,
  now,
}: {
  facilities: OperatorFacility[];
  alerts: OperatorAlert[];
  now: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const markersRef = useRef(new Map<string, { marker: Marker; ikona: string; tresc: string }>());
  const fitted = useRef(false);
  const [ready, setReady] = useState(false);
  const [blad, setBlad] = useState(false);

  // Mapa tworzona raz.
  useEffect(() => {
    let cancelled = false;
    const markers = markersRef.current;
    import("leaflet")
      .then((mod) => {
        if (cancelled || !el.current) return;
        const L = mod.default;
        const map = L.map(el.current, { scrollWheelZoom: false, zoomControl: true }).setView(LUBLIN, 12);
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
      markers.clear();
      fitted.current = false;
    };
  }, []);

  const naMapie = facilities.filter((f) => typeof f.lat === "number" && typeof f.lng === "number");
  const bezWspolrzednych = facilities.filter((f) => !naMapie.includes(f));

  // Pinezki aktualizowane przy każdym odczycie API (co 3 s). Istniejących nie tworzymy od nowa,
  // tylko podmieniamy ikonę i treść dymka, gdy się zmieniły: otwarty dymek zostaje otwarty.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    const zostaja = new Set<string>();
    for (const f of naMapie) {
      zostaja.add(f.id);
      const status = mapStatus(f, alerts, now);
      const ikona = pinezka(f, status);
      const tresc = dymek(f, status, now);
      const z = zIndex(status);
      const istniejacy = markersRef.current.get(f.id);
      if (istniejacy) {
        if (istniejacy.ikona !== ikona) {
          istniejacy.marker.setIcon(L.divIcon({ className: "", html: ikona, iconAnchor: [9, 9] }));
          istniejacy.marker.setZIndexOffset(z);
          istniejacy.marker.options.title = `${f.name}: ${MAP_STATUS_LABEL[status]}`;
        }
        if (istniejacy.tresc !== tresc) istniejacy.marker.setPopupContent(tresc);
        istniejacy.marker.setLatLng([f.lat!, f.lng!]);
        istniejacy.ikona = ikona;
        istniejacy.tresc = tresc;
        continue;
      }
      const marker = L.marker([f.lat!, f.lng!], {
        title: `${f.name}: ${MAP_STATUS_LABEL[status]}`,
        keyboard: true,
        icon: L.divIcon({ className: "", html: ikona, iconAnchor: [9, 9] }),
        zIndexOffset: z,
      })
        .bindPopup(tresc)
        .addTo(layer);
      markersRef.current.set(f.id, { marker, ikona, tresc });
    }
    for (const [id, m] of markersRef.current) {
      if (!zostaja.has(id)) {
        layer.removeLayer(m.marker);
        markersRef.current.delete(id);
      }
    }
    if (!fitted.current && naMapie.length > 1) {
      map.fitBounds(L.latLngBounds(naMapie.map((f) => [f.lat!, f.lng!] as [number, number])), { padding: [40, 40] });
      fitted.current = true;
    }
  });

  const liczby = naMapie.reduce<Record<MapStatus, number>>(
    (acc, f) => {
      acc[mapStatus(f, alerts, now)]++;
      return acc;
    },
    { alert: 0, offline: 0, bateria: 0, ok: 0 },
  );

  return (
    <section aria-labelledby="mapa-tytul" className="panel mb-6 overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3">
        <h2 id="mapa-tytul" className="text-base font-semibold">
          Mapa zamków
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft" aria-label="Legenda mapy">
          {(["alert", "offline", "bateria", "ok"] as MapStatus[]).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: KOLOR[s] }} aria-hidden />
              {MAP_STATUS_LABEL[s]}
              <span className="font-semibold tabular-nums text-ink">{liczby[s]}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="relative">
        <div ref={el} className="h-[340px] w-full bg-subtle lg:h-[380px]" role="application" aria-label="Mapa Lublina z obiektami i stanem zamków" />
        {!ready && !blad && (
          <p className="absolute inset-0 grid place-items-center text-sm text-muted" role="status">
            Wczytywanie mapy…
          </p>
        )}
        {blad && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted" role="status">
            Nie udało się wczytać mapy. Stan zamków jest na liście poniżej.
          </p>
        )}
      </div>
      {bezWspolrzednych.length > 0 && (
        <p className="border-t border-line px-4 py-2.5 text-sm text-muted">
          Bez położenia na mapie: {bezWspolrzednych.map((f) => f.name).join(", ")}. Uzupełnij lat i lng obiektu w bazie.
        </p>
      )}
    </section>
  );
}
