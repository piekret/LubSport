"use client";
// Bilet z kodem wejścia. Właściciel: B (wygląd: C).
// Tylko wyświetla gotowe dane (nic nie pobiera). Używają go strona płatności (A) i zamówienia (C):
//   <Bilet pin={r.pin} facilityName={r.facility.name} date={r.date} from={r.from} to={r.to}
//          locks={r.facility.locks.map((l) => l.name)} finished={r.status === "ZAKONCZONA"} />

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { parseDate } from "@/lib/slots";

type BiletProps = {
  pin: string; // 6 cyfr
  facilityName: string;
  date: string; // "YYYY-MM-DD"
  from: string; // "HH:MM"
  to: string; // "HH:MM"
  locks: string[]; // nazwy zamków na ścieżce, np. ["Brama", "Zaplecze sanitarne"]
  finished?: boolean; // termin już minął (status ZAKONCZONA)
};

/** "2026-12-15" → "wtorek, 15 grudnia" */
function dataSlownie(date: string): string {
  return parseDate(date).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
}

export default function Bilet({ pin, facilityName, date, from, to, locks, finished = false }: BiletProps) {
  // PIN w dwóch grupach po 3 cyfry ("246 810"): łatwiej przepisać go z telefonu na klawiaturę zamka.
  const grupy = [pin.slice(0, 3), pin.slice(3)];
  const [kopia, setKopia] = useState<"ok" | "blad" | null>(null);

  // Napis „Skopiowano” wraca do „Skopiuj kod” po 2 s.
  useEffect(() => {
    if (!kopia) return;
    const t = setTimeout(() => setKopia(null), 2000);
    return () => clearTimeout(t);
  }, [kopia]);

  async function skopiuj() {
    try {
      await navigator.clipboard.writeText(pin);
      setKopia("ok");
    } catch {
      // Na telefonie przez LAN (http, nie https) navigator.clipboard nie istnieje: stara metoda przez pole tekstowe.
      const pole = document.createElement("textarea");
      pole.value = pin;
      pole.setAttribute("readonly", "");
      pole.style.position = "fixed";
      pole.style.opacity = "0";
      document.body.appendChild(pole);
      pole.select();
      const udalo = document.execCommand("copy");
      pole.remove();
      setKopia(udalo ? "ok" : "blad");
    }
  }

  return (
    <section className="panel anim-rise overflow-hidden" aria-label={"Bilet: " + dataSlownie(date) + ", " + from + "–" + to}>
      {/* Część z terminem */}
      <div className="flex items-start justify-between gap-4 px-5 pt-5">
        <div>
          <p className="text-sm text-muted first-letter:uppercase">{dataSlownie(date)}</p>
          <p className="font-mono text-xl font-semibold">
            {from}–{to}
          </p>
        </div>
        <span className={"badge " + (finished ? "badge-neutral" : "badge-ok")}>
          <Icon name={finished ? "clock" : "check"} size={13} />
          {finished ? "Zakończona" : "Opłacono"}
        </span>
      </div>

      {/* Kod wejścia */}
      <div className="px-5 pt-4 pb-5">
        <p className="text-sm font-medium text-ink-soft">Kod wejścia</p>
        <p
          className={
            "mt-1 font-mono text-[44px] leading-none font-semibold tracking-[0.1em] " +
            (finished ? "text-muted line-through" : "")
          }
          aria-label={"Kod wejścia: " + pin.split("").join(" ")}
        >
          {grupy[0]}
          <span className="inline-block w-[0.35em]" aria-hidden="true" />
          {grupy[1]}
        </p>
        {!finished && (
          <button type="button" className="btn btn-secondary mt-4" onClick={skopiuj}>
            {kopia === "ok" && <Icon name="check" aria-hidden="true" className="text-ok" />}
            {kopia === "ok" ? "Skopiowano" : kopia === "blad" ? "Nie udało się skopiować" : "Skopiuj kod"}
          </button>
        )}
        <span className="sr-only" role="status">
          {kopia === "ok" ? "Kod skopiowany do schowka" : ""}
        </span>
      </div>

      {/* Perforacja: przerywana linia z wycięciami po bokach, jak na papierowym bilecie */}
      <div className="relative" aria-hidden="true">
        <div className="mx-4 border-t-2 border-dashed border-line" />
        <span className="absolute top-1/2 -left-2.5 size-5 -translate-y-1/2 rounded-full border border-line bg-canvas" />
        <span className="absolute top-1/2 -right-2.5 size-5 -translate-y-1/2 rounded-full border border-line bg-canvas" />
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 px-5 pt-4 pb-5 text-sm">
        <dt className="text-muted">Obiekt</dt>
        <dd className="font-semibold">{facilityName}</dd>
        <dt className="text-muted">Otwiera</dt>
        <dd>
          <ul className="flex flex-wrap gap-x-3 gap-y-0.5">
            {locks.map((nazwa) => (
              <li key={nazwa} className="flex items-center gap-1.5">
                <Icon name="lock" size={14} aria-hidden="true" className="text-muted" />
                {nazwa}
              </li>
            ))}
          </ul>
        </dd>
      </dl>

      {!finished && (
        <p className="flex gap-2 border-t border-line bg-subtle px-5 py-3 text-xs text-ink-soft">
          <Icon name="key" size={15} className="mt-px shrink-0 text-muted" />
          Wpisz kod na klawiaturze zamka i zatwierdź OK. Działa tylko w tym terminie, także gdy zamek nie ma zasięgu.
        </p>
      )}
    </section>
  );
}
