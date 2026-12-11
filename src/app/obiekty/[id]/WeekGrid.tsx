"use client";
// Terminy obiektu i koszyk: /obiekty/[id]. Właściciel: B (koszyk i wygląd: C).
// Dane: GET /api/facilities/:id/week (sloty po 1 h) i GET /api/facilities (nazwa, typ, cena).
// Klik w wolne pole dodaje godzinę do koszyka; można wybrać kilka, także w różnych dniach i tygodniach.
// „Przejdź do płatności” → POST /api/orders (jedno zamówienie, jedna płatność) → /zamowienie/:id.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  FacilityPlan,
  facilityTheme,
  typeLabelFor,
} from "@/components/FacilityPlan";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon, type IconName } from "@/components/ui/Icon";
import { plural } from "@/lib/operator";
import { MAX_ORDER_SLOTS, hoursOf, mergeSlots } from "@/lib/orders";
import { BOOKING_HORIZON_DAYS, beyondHorizon, hasStarted, type DatedRange } from "@/lib/slots";
import { useAccount } from "@/lib/use-account";
import { useCart } from "@/lib/use-browser-state";

// Kształt odpowiedzi GET /api/facilities/:id/week (endpoint od A).
type Slot = DatedRange & { state: "szkola" | "wolny" | "zajety" };

// Kształt jednego obiektu z GET /api/facilities.
type Obiekt = {
  id: string;
  name: string;
  type: string;
  school: string;
  pricePerHour: number;
};

// Stan komórki na ekranie: to, co przyszło z API, plus „minął” i „wybrany” (w koszyku).
type Stan = "wolny" | "wybrany" | "zajety" | "szkola" | "minal" | "zadaleko";

// Wygląd stanów. Kolor zawsze razem z ikoną i tekstem (docs/DESIGN.md).
const STANY: Record<Stan, { tekst: string; ikona: IconName; klasy: string }> = {
  wolny: {
    tekst: "Wolny",
    ikona: "plus",
    klasy: "bg-surface text-ok ring-1 ring-inset ring-line-strong/70",
  },
  wybrany: { tekst: "Wybrany", ikona: "check", klasy: "bg-ink text-white" },
  zajety: {
    tekst: "Zarezerwowany",
    ikona: "close",
    klasy: "bg-line/60 text-ink-soft",
  },
  szkola: {
    tekst: "Zajęte",
    ikona: "school",
    klasy: "hatch text-ink-soft ring-1 ring-inset ring-line",
  },
  minal: { tekst: "Minął", ikona: "clock", klasy: "text-muted" },
  zadaleko: { tekst: "Za daleko", ikona: "clock", klasy: "text-muted" },
};

const DNI = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];
const DNI_KROTKO = ["Pn", "Wt", "Śr", "Cz", "Pt", "Sb", "Nd"];

// Godziny w wierszach siatki: 06:00, 07:00, … 21:00 (ostatni slot to 21:00–22:00).
const GODZINY: string[] = [];
for (let h = 6; h < 22; h++) GODZINY.push(String(h).padStart(2, "0") + ":00");

/** Data jako "YYYY-MM-DD" w czasie lokalnym (bez toISOString, które przesuwa do UTC). */
function naTekst(d: Date): string {
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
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
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // getDay(): 0 = niedziela, 1 = poniedziałek…
  return naTekst(d);
}

/** "2026-12-14" → "14.12" */
function krotkaData(s: string): string {
  const [, m, d] = s.split("-");
  return d + "." + m;
}

/** "2026-12-16" → "śr 16.12" (do koszyka). */
function dzienIData(s: string): string {
  return DNI[(zTekstu(s).getDay() + 6) % 7].toLowerCase() + " " + krotkaData(s);
}

/** Zakres tygodnia słownie: "14–20 grudnia" albo "28 grudnia – 3 stycznia". */
function zakresTygodnia(od: string, doDnia: string): string {
  const a = zTekstu(od);
  const b = zTekstu(doDnia);
  const miesiac = (d: Date) =>
    d
      .toLocaleDateString("pl-PL", { day: "numeric", month: "long" })
      .split(" ")[1];
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()}–${b.getDate()} ${miesiac(b)}`
    : `${a.getDate()} ${miesiac(a)} – ${b.getDate()} ${miesiac(b)}`;
}

const klucz = (s: DatedRange) => s.date + " " + s.from;

export default function WeekGrid({ id }: { id: string }) {
  const router = useRouter();
  // Plan B w przeglądarce: konto z sesji strony. Serwer i tak bierze e-mail konta z ciasteczka.
  const imie = useAccount().user?.name ?? null;
  const [koszyk, ustawKoszyk] = useCart(id);
  const [start, setStart] = useState(poniedzialekTegoTygodnia);
  const [obiekt, setObiekt] = useState<Obiekt | null>(null);
  // Zapamiętujemy, dla którego tygodnia przyszły sloty. Dzięki temu wiemy, kiedy trwa wczytywanie.
  const [tydzien, setTydzien] = useState<{
    start: string;
    sloty: Slot[];
    teraz: Date;
  } | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  // Zwiększenie licznika pobiera tydzień od nowa (np. po 409, żeby zajęty slot zrobił się czerwony).
  const [odswiezenie, setOdswiezenie] = useState(0);
  const [wybranyDzien, setWybranyDzien] = useState<string | null>(null); // widok dnia na telefonie
  const [wysylanie, setWysylanie] = useState(false);
  const [komunikat, setKomunikat] = useState<{
    tekst: string;
    zalogujSie?: boolean;
  } | null>(null);

  // Next trzyma ukryte strony w pamięci (np. po „Wstecz” z płatności). Przy ukryciu zdejmujemy
  // blokadę przycisku, inaczej po powrocie zostaje „Rezerwuję…” i nic nie da się kliknąć.
  useEffect(() => () => setWysylanie(false), []);

  // Co 15 s pobieramy tydzień od nowa, żeby zwolnione terminy (porzucone, wygasłe) robiły się wolne
  // bez odświeżania strony. Gdy karta jest w tle, nie odpytujemy serwera.
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) setOdswiezenie((n) => n + 1);
    }, 15_000);
    return () => clearInterval(t);
  }, []);

  // Nazwa, typ i cena obiektu: z listy obiektów (endpoint tygodnia ich nie zwraca).
  useEffect(() => {
    fetch("/api/facilities")
      .then((res) => res.json())
      .then((lista: Obiekt[]) => {
        const znaleziony = lista.find((o) => o.id === id);
        if (znaleziony) setObiekt(znaleziony);
        else setBlad("Nie ma takiego obiektu.");
      })
      .catch(() =>
        setBlad("Nie udało się wczytać obiektu. Odśwież stronę za chwilę."),
      );
  }, [id]);

  // Sloty wybranego tygodnia. Pobieramy je od nowa przy każdej zmianie tygodnia.
  useEffect(() => {
    let aktualne = true; // gdy ktoś szybko przełącza tygodnie, ignorujemy spóźnione odpowiedzi
    fetch("/api/facilities/" + id + "/week?start=" + start, {
      cache: "no-store",
    })
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((sloty: Slot[]) => {
        // Chwilę pobrania zapisujemy razem ze slotami: według niej oznaczamy sloty, które już minęły.
        if (aktualne) setTydzien({ start, sloty, teraz: new Date() });
      })
      .catch(() => {
        if (aktualne)
          setBlad("Nie udało się wczytać terminów. Odśwież stronę za chwilę.");
      });
    return () => {
      aktualne = false;
    };
  }, [id, start, odswiezenie]);

  const wczytywanie = tydzien?.start !== start;
  const dni = [0, 1, 2, 3, 4, 5, 6].map((n) => dodajDni(start, n));
  const dzis = naTekst(new Date());
  const dzien =
    wybranyDzien && dni.includes(wybranyDzien)
      ? wybranyDzien
      : dni.includes(dzis)
        ? dzis
        : dni[0];

  // Szybkie wyszukiwanie slotu po dacie i godzinie, np. "2026-12-15 19:00".
  const poKluczu = new Map<string, Slot>();
  if (tydzien && !wczytywanie)
    for (const s of tydzien.sloty) poKluczu.set(klucz(s), s);
  const wKoszyku = new Set(koszyk.map(klucz));

  function stanSlotu(slot: Slot): Stan {
    if (slot.state !== "wolny") return slot.state;
    if (tydzien && hasStarted(slot, tydzien.teraz)) return "minal";
    if (tydzien && beyondHorizon(slot, tydzien.teraz)) return "zadaleko";
    return wKoszyku.has(klucz(slot)) ? "wybrany" : "wolny";
  }

  // Terminy z koszyka, które w świeżo wczytanym tygodniu nie są już wolne (ktoś je zajął).
  const niedostepne = new Set(
    koszyk
      .filter((k) => {
        const s = poKluczu.get(klucz(k));
        return (
          s &&
          (s.state !== "wolny" ||
            (tydzien && (hasStarted(s, tydzien.teraz) || beyondHorizon(s, tydzien.teraz))))
        );
      })
      .map(klucz),
  );

  function przelacz(slot: Slot) {
    setKomunikat(null);
    if (wKoszyku.has(klucz(slot))) {
      ustawKoszyk(koszyk.filter((k) => klucz(k) !== klucz(slot)));
    } else if (koszyk.length >= MAX_ORDER_SLOTS) {
      setKomunikat({
        tekst: `W jednym zamówieniu można wybrać najwyżej ${MAX_ORDER_SLOTS} godzin.`,
      });
    } else {
      ustawKoszyk([
        ...koszyk,
        { date: slot.date, from: slot.from, to: slot.to },
      ]);
    }
  }

  function usunBlok(blok: DatedRange) {
    ustawKoszyk(
      koszyk.filter(
        (k) =>
          !(k.date === blok.date && k.from >= blok.from && k.to <= blok.to),
      ),
    );
  }

  // Jedno zamówienie na wszystkie terminy z koszyka. Serwer i tak sprawdza kolizje ponownie.
  async function zamow() {
    if (!imie) {
      setKomunikat({
        tekst: "Najpierw zaloguj się na stronie startowej.",
        zalogujSie: true,
      });
      return;
    }
    setKomunikat(null);
    setWysylanie(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facilityId: id, userName: imie, slots: koszyk }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 201) {
        ustawKoszyk([]);
        router.push("/zamowienie/" + body.id);
        return; // przycisk zostaje zablokowany aż do przejścia na stronę płatności
      }
      setKomunikat({
        tekst:
          body.error ?? "Nie udało się złożyć zamówienia. Spróbuj jeszcze raz.",
      });
      if (res.status === 409) setOdswiezenie((n) => n + 1);
    } catch {
      setKomunikat({
        tekst: "Brak połączenia z serwerem. Spróbuj jeszcze raz.",
      });
    }
    setWysylanie(false);
  }

  const typ = facilityTheme(obiekt?.type ?? "sala");
  const bloki = mergeSlots(koszyk);
  const cena = obiekt?.pricePerHour ?? 0;
  const suma = bloki.reduce((s, b) => s + hoursOf(b) * cena, 0);
  const moznaZamowic =
    koszyk.length > 0 && niedostepne.size === 0 && !wysylanie;

  return (
    <>
      <ResidentHeader />
      <main
        className={
          "mx-auto w-full max-w-6xl flex-1 px-4 pt-6 sm:px-6 " +
          (koszyk.length ? "pb-28 lg:pb-10" : "pb-10")
        }
      >
        <Link href="/obiekty" className="btn btn-quiet -ml-3 text-ink-soft">
          <Icon name="arrowLeft" size={16} />
          Wszystkie obiekty
        </Link>

        {/* Nagłówek obiektu */}
        <div className="mt-3 flex items-start gap-5">
          <div className="min-w-0 flex-1">
            {obiekt && typeLabelFor(obiekt.name, obiekt.type) && (
              <p className={"text-sm font-semibold " + typ.text}>
                {typeLabelFor(obiekt.name, obiekt.type)}
              </p>
            )}
            <h1 className="text-3xl leading-tight font-bold tracking-tight">
              {obiekt ? obiekt.name : "Obiekt"}
            </h1>
            {obiekt && (
              <p className="mt-1 text-ink-soft">
                {obiekt.school},{" "}
                <span className="font-semibold text-ink">
                  {obiekt.pricePerHour} zł
                </span>{" "}
                za godzinę
              </p>
            )}
          </div>
          {obiekt && (
            <FacilityPlan
              type={obiekt.type}
              className={
                "hidden h-20 w-40 shrink-0 rounded-[var(--radius-panel)] border border-line sm:block " +
                typ.bg
              }
            />
          )}
        </div>

        {blad && (
          <p
            role="alert"
            className="panel mt-4 flex items-center gap-2 border-danger p-4 text-danger"
          >
            <Icon name="alert" />
            {blad}
          </p>
        )}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-labelledby="terminy">
            <h2 id="terminy" className="sr-only">
              Terminy
            </h2>

            {/* Nawigacja między tygodniami */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-[var(--radius-control)] border border-line-strong bg-surface">
                <button
                  type="button"
                  className="grid size-9 place-items-center text-ink-soft hover:text-ink"
                  onClick={() => setStart(dodajDni(start, -7))}
                  aria-label="Poprzedni tydzień"
                >
                  <Icon name="chevronLeft" size={18} />
                </button>
                <span className="min-w-[11rem] border-x border-line px-3 text-center text-sm font-semibold">
                  {zakresTygodnia(dni[0], dni[6])}
                </span>
                <button
                  type="button"
                  className="grid size-9 place-items-center text-ink-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:text-ink-soft"
                  onClick={() => setStart(dodajDni(start, 7))}
                  disabled={dodajDni(start, 7) > dodajDni(naTekst(new Date()), BOOKING_HORIZON_DAYS)}
                  title={`Rezerwacje najwyżej ${BOOKING_HORIZON_DAYS} dni do przodu`}
                  aria-label="Następny tydzień"
                >
                  <Icon name="chevronRight" size={18} />
                </button>
              </div>
              {start !== poniedzialekTegoTygodnia() && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => setStart(poniedzialekTegoTygodnia())}
                >
                  Ten tydzień
                </button>
              )}
              {wczytywanie && !blad && (
                <span className="text-sm text-muted" role="status">
                  Wczytywanie…
                </span>
              )}
            </div>

            {/* Legenda */}
            <ul
              className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-soft"
              aria-label="Legenda"
            >
              {(["wolny", "wybrany", "zajety", "szkola"] as Stan[]).map((s) => (
                <li key={s} className="flex items-center gap-1.5">
                  <span
                    className={
                      "grid size-5 place-items-center rounded " + STANY[s].klasy
                    }
                  >
                    <Icon name={STANY[s].ikona} size={12} />
                  </span>
                  {STANY[s].tekst}
                </li>
              ))}
            </ul>

            {komunikat && (
              <div
                role="alert"
                className="panel anim-rise mt-4 flex flex-wrap items-center gap-2 border-danger p-3 text-danger"
              >
                <Icon name="alert" />
                <span>{komunikat.tekst}</span>
                {komunikat.zalogujSie && (
                  <Link
                    href={`/konto/logowanie?next=${encodeURIComponent(`/obiekty/${id}`)}`}
                    className="btn btn-secondary ml-auto"
                  >
                    Zaloguj się
                  </Link>
                )}
              </div>
            )}

            {/* Telefon: wybór dnia i lista godzin z dużymi polami */}
            <div className="mt-4 sm:hidden">
              <div
                className="grid grid-cols-7 gap-1"
                role="tablist"
                aria-label="Dzień tygodnia"
              >
                {dni.map((d, i) => {
                  const wolne = GODZINY.filter((g) => {
                    const s = poKluczu.get(d + " " + g);
                    return s && stanSlotu(s) === "wolny";
                  }).length;
                  const wybrane = koszyk.filter((k) => k.date === d).length;
                  const aktywny = d === dzien;
                  return (
                    <button
                      key={d}
                      type="button"
                      role="tab"
                      aria-selected={aktywny}
                      onClick={() => setWybranyDzien(d)}
                      className={
                        "flex flex-col items-center rounded-[var(--radius-control)] border py-2 text-xs " +
                        (aktywny
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-surface text-ink-soft")
                      }
                    >
                      <span>{DNI_KROTKO[i]}</span>
                      <span className="text-base font-semibold">
                        {zTekstu(d).getDate()}
                      </span>
                      <span
                        className={
                          "mt-0.5 size-1.5 rounded-full " +
                          (wybrane
                            ? aktywny
                              ? "bg-white"
                              : "bg-ink"
                            : wolne
                              ? "bg-ok"
                              : "bg-transparent")
                        }
                        aria-hidden
                      />
                      <span className="sr-only">
                        {wybrane
                          ? `, wybrano ${wybrane}`
                          : wolne
                            ? `, ${wolne} wolnych`
                            : ", brak wolnych"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <ul
                className="panel mt-3 divide-y divide-line"
                role="tabpanel"
                aria-label={dzienIData(dzien)}
              >
                {GODZINY.map((g) => {
                  const slot = poKluczu.get(dzien + " " + g);
                  if (!slot) return null;
                  const stan = stanSlotu(slot);
                  const w = STANY[stan];
                  const klikalny = stan === "wolny" || stan === "wybrany";
                  const tresc = (
                    <>
                      <span
                        className={
                          "text-[15px] font-medium tabular-nums " +
                          (stan === "minal" || stan === "zadaleko" ? "text-muted" : "")
                        }
                      >
                        {slot.from}–{slot.to}
                      </span>
                      <span
                        className={
                          "ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium " +
                          w.klasy
                        }
                      >
                        <Icon name={w.ikona} size={14} />
                        {stan === "wolny" ? `${cena} zł` : w.tekst}
                      </span>
                    </>
                  );
                  return (
                    <li key={g}>
                      {klikalny ? (
                        <button
                          type="button"
                          aria-pressed={stan === "wybrany"}
                          onClick={() => przelacz(slot)}
                          className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-subtle"
                        >
                          {tresc}
                        </button>
                      ) : (
                        <div className="flex min-h-12 items-center gap-3 px-4 py-2">
                          {tresc}
                        </div>
                      )}
                    </li>
                  );
                })}
                {wczytywanie && (
                  <li className="h-48 animate-pulse bg-subtle" aria-hidden />
                )}
              </ul>
            </div>

            {/* Tablet i komputer: tabela tygodnia */}
            <div className="panel mt-4 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-subtle">
                    <th className="w-16 p-2 text-left font-semibold text-muted">
                      <span className="sr-only">Godzina</span>
                    </th>
                    {dni.map((d, i) => (
                      <th
                        key={d}
                        className={
                          "p-2 text-center font-semibold " +
                          (d === dzis ? "text-ink" : "text-ink-soft")
                        }
                      >
                        {DNI[i]}
                        <span
                          className={
                            "mx-auto mt-0.5 block w-fit rounded-full px-1.5 font-normal " +
                            (d === dzis ? "bg-ink text-white" : "text-muted")
                          }
                        >
                          {krotkaData(d)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className={wczytywanie ? "opacity-50" : ""}>
                  {GODZINY.map((g) => (
                    <tr
                      key={g}
                      className="border-t border-line/80 first:border-t-0"
                    >
                      <th className="px-2 py-1 text-left text-[13px] font-medium text-ink-soft tabular-nums">
                        {g}
                      </th>
                      {dni.map((d, i) => {
                        const slot = poKluczu.get(d + " " + g);
                        if (!slot) return <td key={d} className="p-0.5" />;
                        const stan = stanSlotu(slot);
                        const w = STANY[stan];
                        const klasy =
                          "flex h-9 w-full items-center justify-center gap-1 rounded-[5px] text-xs font-medium transition-colors duration-100 " +
                          w.klasy;
                        const zawartosc = (
                          <>
                            <Icon name={w.ikona} size={13} />
                            <span className="hidden md:inline">
                              {stan === "minal" || stan === "wolny"
                                ? ""
                                : w.tekst}
                            </span>
                          </>
                        );
                        if (stan !== "wolny" && stan !== "wybrany") {
                          return (
                            <td key={d} className="p-0.5">
                              <div
                                className={klasy}
                                title={
                                  w.tekst + ", " + slot.from + "–" + slot.to
                                }
                              >
                                {zawartosc}
                                <span className="sr-only md:hidden">
                                  {w.tekst}
                                </span>
                              </div>
                            </td>
                          );
                        }
                        return (
                          <td key={d} className="p-0.5">
                            <button
                              type="button"
                              aria-pressed={stan === "wybrany"}
                              className={
                                klasy +
                                (stan === "wolny"
                                  ? " hover:bg-ok-bg hover:ring-2 hover:ring-ok"
                                  : " hover:bg-ink-soft")
                              }
                              onClick={() => przelacz(slot)}
                              aria-label={
                                (stan === "wybrany"
                                  ? "Usuń z koszyka: "
                                  : "Dodaj do koszyka: ") +
                                DNI[i] +
                                " " +
                                krotkaData(d) +
                                ", " +
                                slot.from +
                                "–" +
                                slot.to +
                                (obiekt
                                  ? ", " + obiekt.pricePerHour + " zł"
                                  : "")
                              }
                            >
                              {zawartosc}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Koszyk: obok siatki na komputerze, pod listą godzin na telefonie */}
          <aside
            id="koszyk"
            aria-labelledby="koszyk-tytul"
            className="panel scroll-mt-20 lg:sticky lg:top-6"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 id="koszyk-tytul" className="font-semibold">
                Twoje terminy
              </h2>
              {koszyk.length > 0 && (
                <button
                  type="button"
                  className="text-sm text-muted hover:text-ink"
                  onClick={() => ustawKoszyk([])}
                >
                  Wyczyść
                </button>
              )}
            </div>

            {bloki.length === 0 ? (
              <div className="px-4 py-6 text-sm text-muted">
                <Icon
                  name="calendar"
                  size={22}
                  className="mb-2 text-line-strong"
                />
                <p>
                  Kliknij wolne godziny, żeby je dodać. Możesz wybrać kilka,
                  także w różnych dniach i tygodniach.
                </p>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {bloki.map((b) => {
                    const zajety = koszyk.some(
                      (k) =>
                        niedostepne.has(klucz(k)) &&
                        k.date === b.date &&
                        k.from >= b.from &&
                        k.to <= b.to,
                    );
                    return (
                      <li
                        key={klucz(b)}
                        className="anim-arrive flex items-center gap-3 px-4 py-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-muted">
                            {dzienIData(b.date)}
                          </p>
                          <p className="font-semibold tabular-nums">
                            {b.from}–{b.to}
                          </p>
                          {zajety && (
                            <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-danger">
                              <Icon name="alert" size={13} />
                              Termin nie jest już wolny
                            </p>
                          )}
                        </div>
                        <span className="text-sm font-semibold">
                          {hoursOf(b) * cena} zł
                        </span>
                        <button
                          type="button"
                          className="grid size-9 place-items-center rounded-[var(--radius-control)] text-muted hover:bg-subtle hover:text-danger"
                          onClick={() => usunBlok(b)}
                          aria-label={`Usuń ${dzienIData(b.date)}, ${b.from}–${b.to}`}
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="border-t border-line px-4 py-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-muted">
                      Razem, {koszyk.length}{" "}
                      {plural(koszyk.length, "godzina", "godziny", "godzin")}
                    </span>
                    <span className="text-2xl font-bold">{suma} zł</span>
                  </div>
                  {bloki.length < koszyk.length && (
                    <p className="mt-2 text-xs text-muted">
                      Sąsiednie godziny łączymy: jeden kod wejścia na cały blok.
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary mt-4 h-11 w-full"
                    disabled={!moznaZamowic}
                    onClick={zamow}
                  >
                    {wysylanie ? "Rezerwuję…" : "Przejdź do płatności"}
                    {!wysylanie && <Icon name="arrowRight" size={16} />}
                  </button>
                  {niedostepne.size > 0 && (
                    <p className="mt-2 text-xs text-danger">
                      Usuń terminy, które nie są już wolne.
                    </p>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      </main>

      {/* Telefon: pasek z sumą na dole ekranu, gdy coś jest w koszyku */}
      {koszyk.length > 0 && (
        <div className="anim-rise fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-1px_0_rgba(0,0,0,0.02)] lg:hidden">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <a href="#koszyk" className="min-w-0 flex-1">
              <span className="block text-sm text-muted">
                {koszyk.length}{" "}
                {plural(koszyk.length, "godzina", "godziny", "godzin")}
              </span>
              <span className="block text-lg font-bold">{suma} zł</span>
            </a>
            <button
              type="button"
              className="btn btn-primary h-11 px-5"
              disabled={!moznaZamowic}
              onClick={zamow}
            >
              {wysylanie ? "Rezerwuję…" : "Do płatności"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
