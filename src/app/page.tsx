"use client";
// Ekran startowy „Zaloguj jako…”. Właściciel: B (wygląd: C).

import { useRouter } from "next/navigation";
import { FacilityPlan } from "@/components/FacilityPlan";
import { Icon, type IconName } from "@/components/ui/Icon";

// Udawane logowanie: zamiast prawdziwego OAuth zapisujemy rolę w localStorage.
// Klucze w localStorage:
//   "rola" -> "mieszkaniec" | "trener" | "dyrektor" | "operator"
//   "imie" -> nazwa wyświetlana (np. "Anna"), potrzebna przy rezerwacji jako userName
const ROLE: { rola: string; imie: string; etykieta: string; opis: string; adres: string; ikona: IconName }[] = [
  { rola: "mieszkaniec", imie: "Anna", etykieta: "Mieszkaniec Anna", opis: "Rezerwuje obiekt i dostaje PIN", adres: "/obiekty", ikona: "user" },
  { rola: "trener", imie: "KS Siatkarz", etykieta: "Trener KS Siatkarz", opis: "Stały kod klubu na semestr", adres: "/trener", ikona: "whistle" },
  { rola: "dyrektor", imie: "Dyrektor", etykieta: "Dyrektor szkoły", opis: "Blokuje obiekt na wydarzenia szkolne", adres: "/dyrektor", ikona: "school" },
  { rola: "operator", imie: "Operator MOSiR", etykieta: "Operator MOSiR", opis: "Zamki, alerty i kody serwisowe", adres: "/operator", ikona: "headset" },
];

// Jak to działa: trzy kroki po kolei (to naprawdę sekwencja, stąd numery).
const KROKI = [
  { tytul: "Wybierasz godzinę", opis: "Wolne terminy orlików, sal i basenu po lekcjach." },
  { tytul: "Płacisz w telefonie", opis: "Kod wejścia powstaje dopiero po opłaceniu." },
  { tytul: "Wchodzisz kodem", opis: "Zamek sprawdza PIN sam, nawet bez zasięgu." },
];

export default function Logowanie() {
  const router = useRouter();

  function zaloguj(rola: string, imie: string, adres: string) {
    localStorage.setItem("rola", rola);
    localStorage.setItem("imie", imie);
    router.push(adres);
  }

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-16">
      <section>
        <p className="text-[17px] font-bold tracking-tight">LubSport</p>
        <h1 className="mt-6 text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
          Szkolne boiska po dzwonku.
        </h1>
        <p className="mt-4 max-w-md text-lg text-ink-soft">
          Orliki, sale i baseny lubelskich szkół stoją wieczorami puste. Zarezerwuj godzinę i wejdź bez kluczy.
        </p>

        <div className="mt-8 overflow-hidden rounded-[var(--radius-panel)] border border-turf/25 bg-turf-bg">
          <FacilityPlan type="orlik" className="block h-36 w-full sm:h-44" />
        </div>

        <ol className="mt-8 grid gap-5 sm:grid-cols-3">
          {KROKI.map((k, i) => (
            <li key={k.tytul} className="border-t-2 border-ink pt-3">
              <span className="font-mono text-sm text-muted">{i + 1}</span>
              <p className="mt-1 font-semibold">{k.tytul}</p>
              <p className="mt-1 text-sm text-muted">{k.opis}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel p-2 sm:p-3" aria-labelledby="zaloguj">
        <h2 id="zaloguj" className="px-3 pt-3 pb-2 text-base font-semibold">
          Zaloguj jako…
        </h2>
        <p className="px-3 pb-3 text-sm text-muted">Wersja demo: wybierz rolę, bez hasła.</p>
        <ul className="flex flex-col">
          {ROLE.map((r) => (
            <li key={r.rola}>
              <button
                type="button"
                onClick={() => zaloguj(r.rola, r.imie, r.adres)}
                className="group flex w-full items-center gap-4 rounded-[var(--radius-control)] px-3 py-3.5 text-left transition-colors hover:bg-subtle"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft">
                  <Icon name={r.ikona} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.etykieta}</span>
                  <span className="block text-sm text-muted">{r.opis}</span>
                </span>
                <Icon
                  name="arrowRight"
                  size={18}
                  className="text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
