// Bilet z kodem wejścia. Właściciel: B.
// Tylko wyświetla gotowe dane (nic nie pobiera), żeby A mógł go użyć na stronie płatności:
//   <Bilet pin={r.pin} facilityName={r.facility.name} date={r.date} from={r.from} to={r.to}
//          locks={r.facility.locks.map((l) => l.name)} finished={r.status === "ZAKONCZONA"} />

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

  return (
    <section className="panel anim-rise overflow-hidden" aria-label="Bilet">
      <div className="p-5 text-center">
        <p
          className={
            "flex items-center justify-center gap-2 text-sm font-semibold " + (finished ? "text-muted" : "text-ok")
          }
        >
          <Icon name={finished ? "clock" : "check"} aria-hidden="true" />
          {finished ? "Rezerwacja zakończona" : "Opłacono. Twój kod wejścia"}
        </p>

        <p
          className={"mt-3 font-mono text-5xl font-semibold tracking-[0.12em] " + (finished ? "text-muted line-through" : "")}
          aria-label={"Kod wejścia: " + pin.split("").join(" ")}
        >
          {grupy[0]}
          <span className="inline-block w-[0.4em]" aria-hidden="true" />
          {grupy[1]}
        </p>
      </div>

      {/* Szczegóły jak na bilecie: oddzielone przerywaną linią. */}
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t border-dashed border-line-strong p-5 text-sm">
        <dt className="text-muted">Obiekt</dt>
        <dd className="font-semibold">{facilityName}</dd>
        <dt className="text-muted">Dzień</dt>
        <dd>{dataSlownie(date)}</dd>
        <dt className="text-muted">Godziny</dt>
        <dd>
          {from}–{to}
        </dd>
        <dt className="text-muted">Otwiera</dt>
        <dd>
          <ul className="flex flex-col gap-0.5">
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
        <p className="border-t border-line bg-subtle px-5 py-3 text-xs text-muted">
          Wpisz kod na klawiaturze zamka. Działa tylko w tym terminie, także gdy zamek nie ma zasięgu.
        </p>
      )}
    </section>
  );
}
