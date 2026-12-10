"use client";
// Obiekty: /obiekty. Mapa z cenami (FacilitiesMap), a pod nią lista dla tych, którzy wolą listę. Właściciel: B (wygląd: C).

import Link from "next/link";
import FacilitiesMap from "./FacilitiesMap";
import { useEffect, useState } from "react";
import {
  FACILITY_TYPES,
  FacilityPlan,
  facilityTheme,
  typeLabelFor,
  type FacilityType,
} from "@/components/FacilityPlan";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon } from "@/components/ui/Icon";
import { nextFree, whenLabel } from "@/lib/resident";
import type { Slot } from "@/lib/slots";

// Kształt odpowiedzi GET /api/facilities (endpoint od A, bez `secret`).
type Obiekt = {
  id: string;
  name: string;
  type: string; // "orlik" | "sala" | "basen"
  school: string;
  pricePerHour: number;
  lat: number | null;
  lng: number | null;
  locks: { id: string; name: string }[];
};

type Filtr = "wszystkie" | FacilityType;

export default function ListaObiektow() {
  const [obiekty, setObiekty] = useState<Obiekt[]>([]);
  const [ladowanie, setLadowanie] = useState(true);
  const [blad, setBlad] = useState(false);
  const [filtr, setFiltr] = useState<Filtr>("wszystkie");
  // Najbliższy wolny termin każdego obiektu (z siatki tygodnia od dziś). `teraz` ustawiamy dopiero w przeglądarce.
  const [wolne, setWolne] = useState<{
    teraz: Date;
    poObiekcie: Record<string, Slot | null>;
  } | null>(null);

  // Po wejściu na stronę pobieramy listę obiektów z API.
  useEffect(() => {
    fetch("/api/facilities")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((dane: Obiekt[]) => {
        setObiekty(dane);
        return Promise.all(
          dane.map((o) =>
            fetch("/api/facilities/" + o.id + "/week", { cache: "no-store" })
              .then((r) => (r.ok ? (r.json() as Promise<Slot[]>) : []))
              .catch(() => [] as Slot[]),
          ),
        ).then((tygodnie) => {
          const teraz = new Date();
          const poObiekcie: Record<string, Slot | null> = {};
          dane.forEach(
            (o, i) => (poObiekcie[o.id] = nextFree(tygodnie[i], teraz)),
          );
          setWolne({ teraz, poObiekcie });
        });
      })
      .catch(() => setBlad(true))
      .finally(() => setLadowanie(false));
  }, []);

  // Filtry tylko dla typów, które naprawdę są na liście.
  const typy = (Object.keys(FACILITY_TYPES) as FacilityType[]).filter((t) =>
    obiekty.some((o) => o.type === t),
  );
  const widoczne =
    filtr === "wszystkie" ? obiekty : obiekty.filter((o) => o.type === filtr);
  // Pinezka biała, gdy obiekt nie ma w tym tygodniu wolnego terminu (null = brak).
  const wolneNaMapie = wolne
    ? Object.fromEntries(Object.entries(wolne.poObiekcie).map(([id, s]) => [id, s !== null]))
    : null;

  return (
    <>
      <ResidentHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight sm:text-[40px]">
          Obiekty po lekcjach
        </h1>
        <p className="mt-2 max-w-xl text-[17px] text-ink-soft">
          Szkolne boiska, sale i basen, kiedy uczniowie już wyszli. Wybierz
          obiekt na mapie albo z listy, zarezerwuj godziny i wejdź kodem.
        </p>

        {typy.length > 1 && (
          <div
            className="mt-6 flex flex-wrap gap-2"
            role="group"
            aria-label="Rodzaj obiektu"
          >
            {(["wszystkie", ...typy] as Filtr[]).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={filtr === t}
                onClick={() => setFiltr(t)}
                className={
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors " +
                  (filtr === t
                    ? "border-ink bg-ink text-white"
                    : "border-line-strong bg-surface text-ink-soft hover:bg-subtle")
                }
              >
                {t === "wszystkie" ? "Wszystkie" : FACILITY_TYPES[t].plural}
              </button>
            ))}
          </div>
        )}

        {!blad && <FacilitiesMap obiekty={widoczne} wolne={wolneNaMapie} />}

        {ladowanie && (
          <div className="mt-6 grid gap-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="panel h-36 animate-pulse bg-subtle" />
            ))}
          </div>
        )}

        {blad && (
          <p
            role="alert"
            className="panel mt-6 flex items-center gap-2 border-danger p-4 text-danger"
          >
            <Icon name="alert" />
            Nie udało się wczytać obiektów. Odśwież stronę za chwilę.
          </p>
        )}

        <ul className="mt-6 grid gap-3">
          {widoczne.map((o) => {
            const typ = facilityTheme(o.type);
            const etykieta = typeLabelFor(o.name, o.type);
            const wolny = wolne?.poObiekcie[o.id];
            return (
              <li key={o.id}>
                <Link
                  href={"/obiekty/" + o.id}
                  className="group grid overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface transition-colors hover:border-line-strong md:grid-cols-[15rem_minmax(0,1fr)]"
                >
                  <FacilityPlan
                    type={o.type}
                    className={
                      "block h-28 w-full border-b border-line md:h-full md:border-r md:border-b-0 " +
                      typ.bg
                    }
                  />
                  <div className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:p-6">
                    <div className="min-w-0">
                      {etykieta && (
                        <p className={"text-sm font-semibold " + typ.text}>
                          {etykieta}
                        </p>
                      )}
                      <h2 className="text-[22px] leading-tight font-bold tracking-tight">
                        {o.name}
                      </h2>
                      <p className="mt-1 text-[15px] text-muted">{o.school}</p>
                      <p className="mt-3 text-[15px]">
                        <span className="text-muted">
                          Najbliższy wolny termin:{" "}
                        </span>
                        {wolne === null ? (
                          <span className="inline-block h-4 w-24 animate-pulse rounded bg-subtle align-middle" />
                        ) : wolny ? (
                          <span className="font-semibold">
                            {whenLabel(wolny, wolne.teraz)}
                          </span>
                        ) : (
                          <span className="text-ink-soft">
                            brak w tym tygodniu
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-6 sm:flex-col sm:items-end sm:justify-center sm:gap-3">
                      <p className="whitespace-nowrap">
                        <span className="text-[24px] font-bold tabular-nums">
                          {o.pricePerHour} zł
                        </span>
                        <span className="text-sm text-muted"> / godz.</span>
                      </p>
                      <span className="btn btn-primary h-11 px-5 text-[15px] group-hover:bg-ink-soft">
                        Wybierz godziny
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
