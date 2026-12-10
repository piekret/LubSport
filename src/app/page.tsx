"use client";

import { useRouter } from "next/navigation";

// Udawane logowanie: zamiast prawdziwego OAuth zapisujemy rolę w localStorage.
// Klucze w localStorage:
//   "rola" -> "mieszkaniec" | "trener" | "dyrektor" | "operator"
//   "imie" -> nazwa wyświetlana (np. "Anna"), potrzebna przy rezerwacji jako userName
const ROLE = [
  { rola: "mieszkaniec", imie: "Anna", etykieta: "Mieszkaniec Anna", opis: "Rezerwuje obiekt i dostaje PIN", adres: "/obiekty" },
  { rola: "trener", imie: "KS Siatkarz", etykieta: "Trener KS Siatkarz", opis: "Stały kod klubu na semestr", adres: "/trener" },
  { rola: "dyrektor", imie: "Dyrektor", etykieta: "Dyrektor szkoły", opis: "Blokuje obiekt na wydarzenia szkolne", adres: "/dyrektor" },
  { rola: "operator", imie: "Operator MOSiR", etykieta: "Operator MOSiR", opis: "Zamki, alerty i kody serwisowe", adres: "/operator" },
];

export default function Logowanie() {
  const router = useRouter();

  function zaloguj(rola: string, imie: string, adres: string) {
    localStorage.setItem("rola", rola);
    localStorage.setItem("imie", imie);
    router.push(adres);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4 sm:p-6">
      <div>
        <h1 className="text-3xl font-bold">LubSport</h1>
        <p className="mt-1 text-muted">Szkolne obiekty sportowe po lekcjach. MOSiR Lublin.</p>
      </div>

      <section className="panel p-4">
        <h2 className="mb-3 text-base font-semibold">Zaloguj jako…</h2>

        <div className="flex flex-col gap-2">
          {ROLE.map((r) => (
            <button
              key={r.rola}
              type="button"
              onClick={() => zaloguj(r.rola, r.imie, r.adres)}
              className="rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 py-3 text-left hover:bg-subtle"
            >
              <span className="block font-semibold">{r.etykieta}</span>
              <span className="block text-sm text-muted">{r.opis}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
