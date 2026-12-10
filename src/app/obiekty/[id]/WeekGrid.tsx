"use client";
// Siatka tygodnia obiektu: kolumny = dni (pon–nd), wiersze = godziny 06:00–22:00. Właściciel: B.
// Dane z GET /api/facilities/:id/week, nazwa i cena z GET /api/facilities.
// Klik w wolny slot → POST /api/reservations → strona płatności /platnosc/:id (od A).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { hasStarted } from "@/lib/slots";

// Kształt odpowiedzi GET /api/facilities/:id/week (endpoint od A).
type Slot = {
  date: string; // "YYYY-MM-DD"
  from: string; // "HH:MM"
  to: string; // "HH:MM"
  state: "szkola" | "wolny" | "zajety";
};

// Kształt jednego obiektu z GET /api/facilities (potrzebujemy tylko nazwy i ceny).
type Obiekt = {
  id: string;
  name: string;
  school: string;
  pricePerHour: number;
};

// Wygląd komórki dla każdego stanu. Kolor zawsze razem z ikoną i tekstem (docs/DESIGN.md).
const STANY: Record<Slot["state"], { tekst: string; ikona: IconName; klasy: string }> = {
  wolny: { tekst: "Wolny", ikona: "check", klasy: "bg-ok-bg text-ok" },
  zajety: { tekst: "Zajęty", ikona: "close", klasy: "bg-danger-bg text-danger" },
  szkola: { tekst: "Szkoła", ikona: "school", klasy: "bg-subtle text-muted" },
};

// Wolny slot, którego godzina już minęła: API zwraca go jako "wolny", ale nie da się go zarezerwować.
const MINAL = { tekst: "Minął", ikona: "clock" as IconName, klasy: "bg-subtle text-muted" };

const DNI = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];

// Godziny w wierszach siatki: 06:00, 07:00, … 21:00 (ostatni slot to 21:00–22:00).
const GODZINY: string[] = [];
for (let h = 6; h < 22; h++) GODZINY.push(String(h).padStart(2, "0") + ":00");

/** Data jako "YYYY-MM-DD" w czasie lokalnym (bez toISOString, które przesuwa do UTC). */
function naTekst(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dzien = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + dzien;
}

/** "YYYY-MM-DD" → Date o północy czasu lokalnego. */
function zTekstu(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** Data przesunięta o n dni, jako "YYYY-MM-DD". */
function dodajDni(s: string, n: number): string {
  const d = zTekstu(s);
  d.setDate(d.getDate() + n);
  return naTekst(d);
}

/** Poniedziałek tygodnia, w którym jest dzisiejszy dzień. */
function poniedzialekTegoTygodnia(): string {
  const d = new Date();
  const ileOdPoniedzialku = (d.getDay() + 6) % 7; // getDay(): 0 = niedziela, 1 = poniedziałek…
  d.setDate(d.getDate() - ileOdPoniedzialku);
  return naTekst(d);
}

/** "2026-12-14" → "14.12" */
function krotkaData(s: string): string {
  const [, m, d] = s.split("-");
  return d + "." + m;
}

export default function WeekGrid({ id }: { id: string }) {
  const router = useRouter();
  const [start, setStart] = useState(poniedzialekTegoTygodnia);
  const [obiekt, setObiekt] = useState<Obiekt | null>(null);
  // Zapamiętujemy, dla którego tygodnia przyszły sloty. Dzięki temu wiemy, kiedy trwa wczytywanie.
  const [tydzien, setTydzien] = useState<{ start: string; sloty: Slot[]; teraz: Date } | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  // Zwiększenie licznika pobiera tydzień od nowa (np. po 409, żeby zajęty slot zrobił się czerwony).
  const [odswiezenie, setOdswiezenie] = useState(0);
  const [rezerwowany, setRezerwowany] = useState<string | null>(null); // klucz slotu w trakcie POST
  const [komunikat, setKomunikat] = useState<{ tekst: string; zalogujSie?: boolean } | null>(null);

  // Nazwa i cena obiektu: z listy obiektów (endpoint tygodnia ich nie zwraca).
  useEffect(() => {
    fetch("/api/facilities")
      .then((res) => res.json())
      .then((lista: Obiekt[]) => {
        const znaleziony = lista.find((o) => o.id === id);
        if (znaleziony) setObiekt(znaleziony);
        else setBlad("Nie ma takiego obiektu.");
      })
      .catch(() => setBlad("Nie udało się wczytać obiektu. Odśwież stronę za chwilę."));
  }, [id]);

  // Sloty wybranego tygodnia. Pobieramy je od nowa przy każdej zmianie tygodnia.
  useEffect(() => {
    let aktualne = true; // gdy ktoś szybko przełącza tygodnie, ignorujemy spóźnione odpowiedzi
    fetch("/api/facilities/" + id + "/week?start=" + start)
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((sloty: Slot[]) => {
        // Chwilę pobrania zapisujemy razem ze slotami: według niej oznaczamy sloty, które już minęły.
        if (aktualne) setTydzien({ start, sloty, teraz: new Date() });
      })
      .catch(() => {
        if (aktualne) setBlad("Nie udało się wczytać terminów. Odśwież stronę za chwilę.");
      });
    return () => {
      aktualne = false;
    };
  }, [id, start, odswiezenie]);

  // Rezerwacja jednego wolnego slotu (1 godzina). Serwer i tak sprawdza kolizje ponownie.
  async function zarezerwuj(slot: Slot) {
    const userName = localStorage.getItem("imie");
    if (!userName) {
      setKomunikat({ tekst: "Najpierw wybierz, kim jesteś, na stronie startowej.", zalogujSie: true });
      return;
    }
    setKomunikat(null);
    setRezerwowany(slot.date + " " + slot.from);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facilityId: id, date: slot.date, from: slot.from, to: slot.to, userName }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 201) {
        router.push("/platnosc/" + body.id);
        return; // przycisk zostaje zablokowany aż do przejścia na stronę płatności
      }
      if (res.status === 409) {
        // Serwer podaje powód (rezerwacja, szkoła albo klub); domyślnie komunikat z planu.
        setKomunikat({ tekst: body.error ?? "Ktoś właśnie zajął ten termin" });
        setOdswiezenie((n) => n + 1);
      } else {
        setKomunikat({ tekst: body.error ?? "Nie udało się zarezerwować. Spróbuj jeszcze raz." });
      }
    } catch {
      setKomunikat({ tekst: "Brak połączenia z serwerem. Spróbuj jeszcze raz." });
    }
    setRezerwowany(null);
  }

  const wczytywanie = tydzien?.start !== start;
  const dni = [0, 1, 2, 3, 4, 5, 6].map((n) => dodajDni(start, n));

  // Szybkie wyszukiwanie slotu po dacie i godzinie, np. "2026-12-15 19:00".
  const poKluczu = new Map<string, Slot>();
  if (tydzien && !wczytywanie) {
    for (const s of tydzien.sloty) poKluczu.set(s.date + " " + s.from, s);
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-6">
      <Link href="/obiekty" className="btn btn-quiet -ml-3">
        ← Wszystkie obiekty
      </Link>

      <h1 className="mt-2 text-2xl font-bold">{obiekt ? obiekt.name : "Obiekt"}</h1>
      {obiekt && (
        <p className="text-muted">
          {obiekt.school} · {obiekt.pricePerHour} zł / godz.
        </p>
      )}

      {blad && <p className="panel mt-4 p-4 text-danger">{blad}</p>}

      {/* Nawigacja między tygodniami */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-secondary" onClick={() => setStart(dodajDni(start, -7))}>
          ← Poprzedni
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => setStart(poniedzialekTegoTygodnia())}>
          Ten tydzień
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setStart(dodajDni(start, 7))}>
          Następny →
        </button>
        <span className="font-semibold">
          {krotkaData(dni[0])} – {krotkaData(dni[6])}
        </span>
        {wczytywanie && !blad && <span className="text-sm text-muted">Wczytywanie…</span>}
      </div>

      {/* Legenda */}
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {[STANY.wolny, STANY.zajety, STANY.szkola, MINAL].map((s) => (
          <span key={s.tekst} className={"badge " + s.klasy}>
            <Icon name={s.ikona} size={14} aria-hidden="true" />
            {s.tekst}
          </span>
        ))}
      </div>

      <p className="mt-3 text-sm text-ink-soft">Kliknij zielone pole, żeby zarezerwować godzinę.</p>

      {komunikat && (
        <div role="alert" className="panel anim-rise mt-3 flex flex-wrap items-center gap-2 border-danger p-3 text-danger">
          <Icon name="alert" aria-hidden="true" />
          <span>{komunikat.tekst}</span>
          {komunikat.zalogujSie && (
            <Link href="/" className="btn btn-secondary ml-auto">
              Wybierz rolę
            </Link>
          )}
        </div>
      )}

      {/* Siatka: kolumny = dni, wiersze = godziny. Na telefonie przewija się w bok. */}
      <div className="panel mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="bg-subtle">
              <th className="p-2 text-left font-semibold">Godz.</th>
              {dni.map((d, i) => (
                <th key={d} className="p-2 text-center font-semibold">
                  {DNI[i]}
                  <span className="block font-normal text-muted">{krotkaData(d)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GODZINY.map((g) => (
              <tr key={g} className="border-t border-line">
                <th className="p-2 text-left font-normal text-muted">{g}</th>
                {dni.map((d, i) => {
                  const slot = poKluczu.get(d + " " + g);
                  if (!slot) return <td key={d} className="p-1" />;
                  const minal = slot.state === "wolny" && tydzien !== null && hasStarted(slot, tydzien.teraz);
                  const wyglad = minal ? MINAL : STANY[slot.state];
                  const zawartosc = (
                    <>
                      <Icon name={wyglad.ikona} size={14} aria-hidden="true" />
                      <span className="hidden sm:inline">{wyglad.tekst}</span>
                      <span className="sr-only sm:hidden">{wyglad.tekst}</span>
                    </>
                  );
                  const klasy = "flex w-full items-center justify-center gap-1 rounded py-1.5 " + wyglad.klasy;

                  // Tylko wolny, przyszły slot jest przyciskiem. Pozostałe to zwykłe komórki.
                  if (slot.state !== "wolny" || minal) {
                    return (
                      <td key={d} className="p-1">
                        <div className={klasy} title={wyglad.tekst + ", " + slot.from + "–" + slot.to}>
                          {zawartosc}
                        </div>
                      </td>
                    );
                  }
                  const klucz = slot.date + " " + slot.from;
                  return (
                    <td key={d} className="p-1">
                      <button
                        type="button"
                        className={
                          klasy +
                          " cursor-pointer hover:ring-2 hover:ring-ok disabled:cursor-wait disabled:opacity-60"
                        }
                        disabled={rezerwowany !== null}
                        onClick={() => zarezerwuj(slot)}
                        title={"Zarezerwuj " + slot.from + "–" + slot.to}
                        aria-label={
                          "Zarezerwuj: " + DNI[i] + " " + krotkaData(d) + ", " + slot.from + "–" + slot.to +
                          (obiekt ? ", " + obiekt.pricePerHour + " zł" : "")
                        }
                      >
                        {rezerwowany === klucz ? (
                          <span className="text-xs sm:text-sm">Rezerwuję…</span>
                        ) : (
                          zawartosc
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
