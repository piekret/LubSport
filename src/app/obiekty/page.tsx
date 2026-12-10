"use client";
// Lista obiektów: /obiekty. Właściciel: B (wygląd: C).

import Link from "next/link";
import { useEffect, useState } from "react";
import { FACILITY_TYPES, FacilityPlan, facilityTheme, typeLabelFor, type FacilityType } from "@/components/FacilityPlan";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon } from "@/components/ui/Icon";

// Kształt odpowiedzi GET /api/facilities (endpoint od A, bez `secret`).
type Obiekt = {
  id: string;
  name: string;
  type: string; // "orlik" | "sala" | "basen"
  school: string;
  pricePerHour: number;
  locks: { id: string; name: string }[];
};

type Filtr = "wszystkie" | FacilityType;

export default function ListaObiektow() {
  const [obiekty, setObiekty] = useState<Obiekt[]>([]);
  const [ladowanie, setLadowanie] = useState(true);
  const [blad, setBlad] = useState(false);
  const [filtr, setFiltr] = useState<Filtr>("wszystkie");

  // Po wejściu na stronę pobieramy listę obiektów z API.
  useEffect(() => {
    fetch("/api/facilities")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((dane: Obiekt[]) => setObiekty(dane))
      .catch(() => setBlad(true))
      .finally(() => setLadowanie(false));
  }, []);

  // Filtry tylko dla typów, które naprawdę są na liście.
  const typy = (Object.keys(FACILITY_TYPES) as FacilityType[]).filter((t) => obiekty.some((o) => o.type === t));
  const widoczne = filtr === "wszystkie" ? obiekty : obiekty.filter((o) => o.type === filtr);

  return (
    <>
      <ResidentHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Obiekty po lekcjach</h1>
        <p className="mt-1 text-ink-soft">Wybierz obiekt, żeby zobaczyć wolne godziny w tym tygodniu.</p>

        {typy.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Rodzaj obiektu">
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

        {ladowanie && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="panel h-64 animate-pulse bg-subtle" />
            ))}
          </div>
        )}

        {blad && (
          <p role="alert" className="panel mt-6 flex items-center gap-2 border-danger p-4 text-danger">
            <Icon name="alert" />
            Nie udało się wczytać obiektów. Odśwież stronę za chwilę.
          </p>
        )}

        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {widoczne.map((o) => {
            const typ = facilityTheme(o.type);
            return (
              <li key={o.id}>
                <Link
                  href={"/obiekty/" + o.id}
                  className="panel group flex h-full flex-col overflow-hidden transition-colors hover:border-line-strong"
                >
                  <FacilityPlan type={o.type} className={"block h-28 w-full border-b border-line " + typ.bg} />
                  <div className="flex flex-1 flex-col p-4">
                    {typeLabelFor(o.name, o.type) && (
                      <p className={"text-sm font-semibold " + typ.text}>{typeLabelFor(o.name, o.type)}</p>
                    )}
                    <h2 className="text-lg leading-snug font-semibold">{o.name}</h2>
                    <p className="text-sm text-muted">{o.school}</p>
                    <div className="mt-auto flex items-end justify-between pt-4">
                      <p>
                        <span className="text-xl font-bold">{o.pricePerHour} zł</span>
                        <span className="text-sm text-muted"> za godzinę</span>
                      </p>
                      <span className="flex items-center gap-1 text-sm font-semibold text-ink-soft group-hover:text-ink">
                        Terminy
                        <Icon name="arrowRight" size={16} className="transition-transform duration-150 group-hover:translate-x-0.5" />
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
