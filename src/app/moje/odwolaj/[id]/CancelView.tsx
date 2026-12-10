"use client";
// Odwołanie rezerwacji przez mieszkańca: ile wraca teraz, wykres zwrotu w ostatniej dobie, potwierdzenie.
// Zwrot liczy wyłącznie quoteRefund z src/lib/refund.ts (ten sam moduł co serwer i aplikacja), tu tylko go pokazujemy.
// Potwierdzenie: POST /api/me/reservations/:id/cancel (ciasteczko strony) → {refund, fee, feePercent}.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { facilityTheme, typeLabelFor } from "@/components/FacilityPlan";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon, type IconName } from "@/components/ui/Icon";
import type { MyReservation } from "@/lib/my-reservations";
import { quoteRefund, refundCurve, startOf } from "@/lib/refund";
import { parseDate } from "@/lib/slots";
import { useAccount } from "@/lib/use-account";

type Rezerwacja = MyReservation & { facility: MyReservation["facility"] & { type?: string } };
type Wynik = { refund: number; fee: number; feePercent: number; price: number };

const KRZYWA = refundCurve(); // [24 h i więcej, 23 h, …, 0 h]
const OS = ["24 h+", "18 h", "12 h", "6 h", "start"];

const godzina = (d: Date) => d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });

/** „dziś”, „jutro” albo „wtorek, 15 grudnia”. */
function dzien(d: Date, teraz: Date): string {
  const doba = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const roznica = Math.round((doba(d) - doba(teraz)) / 86_400_000);
  if (roznica === 0) return "dziś";
  if (roznica === 1) return "jutro";
  return d.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
}

/** „za 38 min”, „za 5 h 12 min”. */
function za(at: Date, teraz: Date): string {
  const min = Math.max(1, Math.ceil((at.getTime() - teraz.getTime()) / 60_000));
  if (min < 60) return `za ${min} min`;
  return `za ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

export default function CancelView({ id }: { id: string }) {
  const { status } = useAccount();
  const [rez, setRez] = useState<Rezerwacja | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [teraz, setTeraz] = useState<Date | null>(null);
  const [pytam, setPytam] = useState(false); // drugi krok: „Na pewno?”
  const [trwa, setTrwa] = useState(false);
  const [wynik, setWynik] = useState<Wynik | null>(null);

  const wczytaj = useCallback(async () => {
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { reservations: Rezerwacja[] };
      const r = body.reservations.find((x) => String(x.id) === id) ?? null;
      setRez(r);
      setBlad(r ? null : "Nie ma takiej rezerwacji na Twoim koncie.");
    } catch {
      setBlad("Nie udało się wczytać rezerwacji. Odśwież stronę za chwilę.");
    }
  }, [id]);

  useEffect(() => {
    if (status !== "authenticated") return;
    const t = setTimeout(wczytaj, 0);
    return () => clearTimeout(t);
  }, [status, wczytaj]);

  // Zegar co sekundę: kwota i „za ile spadnie” zmieniają się na żywo, jak w aplikacji.
  useEffect(() => {
    const start = setTimeout(() => setTeraz(new Date()), 0);
    const t = setInterval(() => setTeraz(new Date()), 1000);
    return () => {
      clearTimeout(start);
      clearInterval(t);
    };
  }, []);

  async function odwolaj() {
    if (!rez) return;
    setTrwa(true);
    setBlad(null);
    try {
      const res = await fetch(`/api/me/reservations/${rez.id}/cancel`, { method: "POST" });
      const body = (await res.json().catch(() => null)) as (Wynik & { error?: string }) | null;
      if (!res.ok || !body) {
        setBlad(body?.error ?? "Nie udało się odwołać rezerwacji. Spróbuj jeszcze raz.");
        setPytam(false);
        await wczytaj();
      } else {
        setWynik(body);
      }
    } catch {
      setBlad("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
    }
    setTrwa(false);
  }

  if (status === "unauthenticated") {
    return (
      <Shell tytul="Odwołanie">
        <section className="panel p-5">
          <p className="text-sm text-ink-soft">Zaloguj się, żeby odwołać rezerwację.</p>
          <Link href={`/konto/logowanie?next=${encodeURIComponent(`/moje/odwolaj/${id}`)}`} className="btn btn-primary mt-4">
            Zaloguj się
          </Link>
        </section>
      </Shell>
    );
  }

  if (wynik) {
    return (
      <Shell tytul="Odwołano">
        <section className="panel flex flex-col items-center gap-1 p-6 text-center" role="status">
          <span className="mb-2 grid size-14 place-items-center rounded-full bg-ok text-white">
            <Icon name="check" size={28} />
          </span>
          <p className="text-sm text-muted">Zwrot</p>
          <p className="text-[44px] leading-none font-bold tracking-tight text-ok tabular-nums">{wynik.refund} zł</p>
          <p className="mt-2 text-sm text-ink-soft">
            {wynik.feePercent === 0
              ? "Pełny zwrot, bez opłaty."
              : `Opłata za późne odwołanie: ${wynik.fee} zł (${wynik.feePercent}%).`}
            <br />
            Płatność testowa: pieniądze naprawdę nie wracają.
          </p>
        </section>
        <Uwaga ikona="lock">Kod do kłódki przestał działać. Zamek dowie się o tym przy najbliższej synchronizacji.</Uwaga>
        <Link href="/moje" className="btn btn-primary h-11">
          Wróć do rezerwacji
        </Link>
      </Shell>
    );
  }

  if (!rez || !teraz) {
    return (
      <Shell tytul="Odwołanie">
        {blad ? (
          <p role="alert" className="panel flex items-center gap-2 border-danger p-4 text-sm text-danger">
            <Icon name="alert" />
            {blad}
          </p>
        ) : (
          <p className="text-sm text-muted" role="status">
            Wczytywanie rezerwacji…
          </p>
        )}
      </Shell>
    );
  }

  const q = quoteRefund(rez.price, startOf(rez.date, rez.from), teraz);
  // Typ nad nazwą tylko, gdy nazwa go nie zawiera („Orlik 2”, „Basen” już mówią, czym są).
  const typ = rez.facility.type ? facilityTheme(rez.facility.type) : null;
  const etykieta = rez.facility.type ? typeLabelFor(rez.facility.name, rez.facility.type) : null;
  const terazIdx = q.ok ? (q.hoursLeft === null ? 0 : KRZYWA.length - 1 - q.hoursLeft) : -1;
  const doOdwolania = rez.status === "OPLACONA" && q.ok;

  return (
    <Shell tytul="Odwołanie">
      <section className="panel p-5">
        {typ && etykieta && <p className={"text-sm font-semibold " + typ.text}>{etykieta}</p>}
        <h2 className="text-xl font-bold tracking-tight">{rez.facility.name}</h2>
        <p className="mt-0.5 text-sm text-ink-soft first-letter:uppercase">
          {dzien(parseDate(rez.date), teraz)}, {rez.from}–{rez.to}, zapłacone {rez.price} zł
        </p>
      </section>

      {!doOdwolania ? (
        <Uwaga ikona="alert">
          {rez.status !== "OPLACONA"
            ? "Tej rezerwacji nie można już odwołać."
            : `${q.ok ? "" : q.message}. Tej rezerwacji nie da się już odwołać.`}
        </Uwaga>
      ) : (
        q.ok && (
          <>
            <section className="panel flex items-end gap-4 p-5" aria-live="polite">
              <div className="flex-1">
                <p className="text-sm text-muted">Odzyskasz teraz</p>
                <p
                  className={
                    "text-[40px] leading-none font-bold tracking-tight tabular-nums " +
                    (q.refundPercent === 100 ? "text-ok" : "text-ink")
                  }
                >
                  {q.refund} zł
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-2xl font-semibold">{q.refundPercent}%</p>
                <p className="text-sm text-muted">{q.fee > 0 ? `opłata ${q.fee} zł` : "bez opłaty"}</p>
              </div>
            </section>

            <section className="panel p-5" aria-labelledby="wykres-tytul">
              <h2 id="wykres-tytul" className="text-sm font-semibold">
                Ile wraca, gdy odwołasz
              </h2>
              <div
                className="mt-6 flex h-32 items-end gap-[3px]"
                role="img"
                aria-label={`Teraz zwrot ${q.refundPercent} procent. Do 24 godzin przed startem pełny zwrot, potem coraz mniej, w ostatniej godzinie 20 procent.`}
              >
                {KRZYWA.map((p, i) => (
                  <div key={p.hoursLeft} className="relative flex h-full flex-1 items-end justify-center">
                    {i === terazIdx && (
                      <span className="absolute -top-5 text-xs font-semibold whitespace-nowrap">teraz</span>
                    )}
                    <div
                      className={
                        "w-full rounded-t-[3px] " + (i < terazIdx ? "bg-line" : i === terazIdx ? "bg-ink" : "bg-turf/40")
                      }
                      style={{ height: `${p.refundPercent}%` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-muted" aria-hidden>
                {OS.map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </div>
              {q.nextDropAt && q.nextRefundPercent !== null && (
                <p className="mt-3 text-sm text-ink-soft">
                  {q.hoursLeft === null ? (
                    <>
                      Pełny zwrot jeszcze do{" "}
                      <span className="font-semibold text-ink">
                        {dzien(q.nextDropAt, teraz)}, {godzina(q.nextDropAt)}
                      </span>
                      .
                    </>
                  ) : (
                    <>
                      Zwrot spadnie do{" "}
                      <span className="font-semibold text-ink">
                        {q.nextRefundPercent}% {za(q.nextDropAt, teraz)}
                      </span>
                      .
                    </>
                  )}
                </p>
              )}
            </section>

            <ul className="flex flex-col gap-2 px-1 text-sm text-ink-soft">
              <Zasada ikona="check">Do 24 h przed startem: pełny zwrot.</Zasada>
              <Zasada ikona="clock">Potem z każdą godziną wraca mniej, a pod koniec coraz szybciej.</Zasada>
              <Zasada ikona="alert">W ostatniej godzinie: 20%. Po starcie nie da się odwołać.</Zasada>
            </ul>

            {rez.pin && (
              <Uwaga ikona="key">
                Kod {rez.pin.slice(0, 3)} {rez.pin.slice(3)} przestanie działać. Zamek odrzuci go po najbliższej
                synchronizacji.
              </Uwaga>
            )}
            {blad && (
              <p role="alert" className="flex items-start gap-2 text-sm text-danger">
                <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                {blad}
              </p>
            )}

            {pytam ? (
              <section className="panel border-danger p-5" role="alertdialog" aria-labelledby="pytanie">
                <p id="pytanie" className="font-semibold">
                  Odwołać rezerwację?
                </p>
                <p className="mt-1 text-sm text-ink-soft">
                  Zwrot: {q.refund} zł z {q.price} zł. Tego nie da się cofnąć.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-danger h-11" onClick={odwolaj} disabled={trwa} autoFocus>
                    {trwa ? "Odwołuję…" : "Tak, odwołaj"}
                  </button>
                  <button type="button" className="btn btn-secondary h-11" onClick={() => setPytam(false)} disabled={trwa}>
                    Nie
                  </button>
                </div>
              </section>
            ) : (
              <div className="flex flex-col gap-2">
                <button type="button" className="btn btn-danger h-11" onClick={() => setPytam(true)}>
                  <Icon name="close" size={16} />
                  Odwołaj i odzyskaj {q.refund} zł
                </button>
                <Link href="/moje" className="btn btn-quiet h-11">
                  Zostawiam rezerwację
                </Link>
              </div>
            )}
          </>
        )
      )}
    </Shell>
  );
}

function Shell({ tytul, children }: { tytul: string; children: React.ReactNode }) {
  return (
    <>
      <ResidentHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-8">
        <Link href="/moje" className="flex items-center gap-1.5 self-start text-sm text-ink-soft hover:text-ink">
          <Icon name="arrowLeft" size={16} />
          Moje rezerwacje
        </Link>
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">{tytul}</h1>
        {children}
      </main>
    </>
  );
}

function Uwaga({ ikona, children }: { ikona: IconName; children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-warn-bg px-4 py-3 text-sm text-ink-soft">
      <Icon name={ikona} size={16} className="mt-0.5 shrink-0 text-warn" />
      <span>{children}</span>
    </p>
  );
}

function Zasada({ ikona, children }: { ikona: IconName; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon name={ikona} size={16} className="mt-0.5 shrink-0 text-muted" />
      {children}
    </li>
  );
}
