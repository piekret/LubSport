"use client";
// Panel placówki (S3): dyrektor blokuje obiekt na wydarzenie szkolne albo zdejmuje blokadę.
// Dzień z kalendarza, godziny z listy, powód. Przed zapisem widać, czyje rezerwacje zostaną odwołane.
// Dane: GET /api/facilities, GET/POST /api/school-blocks, DELETE /api/school-blocks/:id, GET /api/facilities/:id/week.
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { toDate, toMin, weekday } from "@/lib/codes";
import {
  alreadyBlocked,
  busyInRange,
  daySummary,
  monthGrid,
  nextSaturday,
  pickHours,
  upcomingEvents,
  weeklyPlan,
  type Block,
} from "@/lib/director";
import { plural } from "@/lib/operator";
import { overlaps, type Slot } from "@/lib/slots";
import DayHours from "./DayHours";
import DirectorHeader from "./DirectorHeader";
import MonthCalendar from "./MonthCalendar";

interface Facility {
  id: string;
  name: string;
  type: string;
  school: string;
  locks: { id: string; name: string }[];
}

interface Cancelled {
  id: number;
  userName: string;
  from: string;
  to: string;
  price: number;
}

type Notice =
  | { kind: "blocked"; block: Block; cancelled: Cancelled[] }
  | { kind: "unblocked"; block: Block };

// Na demo S3 dzieje się na Orliku przy Husarskiej, tam gdzie Anna rezerwuje.
const DEMO_FACILITY = "orlik-husarska";
const REASONS = ["Dzień otwarty", "Zawody szkolne", "Remont", "Egzamin"];

function longDate(date: string): string {
  return new Date(date + "T12:00").toLocaleDateString("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-civic text-sm font-semibold text-white">
        {n}
      </span>
      <div>
        <h3 className="text-[17px] leading-7 font-semibold">{title}</h3>
        {children && <p className="mt-0.5 text-sm text-muted">{children}</p>}
      </div>
    </div>
  );
}

function ErrorNote({ text }: { text: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-3 rounded-[var(--radius-panel)] border border-danger/30 bg-danger-bg px-5 py-4 text-danger"
    >
      <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
      {text}
    </p>
  );
}

function BlockedNotice({ block, cancelled }: { block: Block; cancelled: Cancelled[] }) {
  return (
    <div role="status" className="anim-rise rounded-[var(--radius-panel)] border border-civic-line bg-civic-bg px-6 py-5">
      <p className="flex items-start gap-3 text-[17px] font-semibold text-civic">
        <Icon name="check" size={20} className="mt-0.5 shrink-0" />
        Zablokowano: {longDate(block.date!)}, {block.from}–{block.to}
      </p>
      <p className="mt-1 pl-8 text-ink-soft">
        {cancelled.length === 0
          ? "Żadna rezerwacja nie kolidowała z wydarzeniem."
          : `Odwołano ${cancelled.length} ${plural(cancelled.length, "rezerwację", "rezerwacje", "rezerwacji")}. Mieszkańcy zobaczą to w aplikacji, opłacone wracają jako zwrot, a ich kody przestaną otwierać zamek po najbliższej synchronizacji.`}
      </p>
      {cancelled.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-[var(--radius-control)] border border-line bg-surface sm:ml-8">
          {cancelled.map((c) => (
            <li key={c.id} className="flex items-center gap-4 px-4 py-3 text-sm">
              <Icon name="user" size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate font-medium">{c.userName}</span>
              <span className="font-mono">
                {c.from}–{c.to}
              </span>
              <span className="w-24 text-right text-muted">zwrot {c.price} zł</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function UnblockedNotice({ block }: { block: Block }) {
  return (
    <div role="status" className="anim-rise rounded-[var(--radius-panel)] border border-civic-line bg-civic-bg px-6 py-5">
      <p className="flex items-start gap-3 text-[17px] font-semibold text-civic">
        <Icon name="unlock" size={20} className="mt-0.5 shrink-0" />
        Odblokowano: {longDate(block.date!)}, {block.from}–{block.to}
      </p>
      <p className="mt-1 pl-8 text-ink-soft">
        Termin jest znów dostępny do rezerwacji. Zamki dostaną nowy plan przy najbliższej synchronizacji.
      </p>
    </div>
  );
}

export default function DirectorPanel() {
  const [now] = useState(() => new Date());
  const today = toDate(now);
  const [facilities, setFacilities] = useState<Facility[] | null>(null);
  const [facilityId, setFacilityId] = useState(DEMO_FACILITY);
  const [blocks, setBlocks] = useState<{ key: string; list: Block[] } | null>(null);
  const [version, setVersion] = useState(0);
  const [month, setMonth] = useState(() => {
    const d = nextSaturday(now);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [date, setDate] = useState(() => toDate(nextSaturday(now)));
  const [range, setRange] = useState<{ from: string; to: string; anchor: string | null } | null>({
    from: "09:00",
    to: "14:00",
    anchor: null,
  });
  const [reason, setReason] = useState("Dzień otwarty");
  const [monthSlots, setMonthSlots] = useState<{ key: string; booked: Record<string, number> } | null>(null);
  const [daySlots, setDaySlots] = useState<{ key: string; slots: Slot[] } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ where: "top" | "form" | "events"; text: string } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/facilities")
      .then((r) => r.json())
      .then((list: Facility[]) => setFacilities([...list].sort((a, b) => a.school.localeCompare(b.school, "pl"))))
      .catch(() => setError({ where: "top", text: "Nie udało się pobrać listy placówek. Odśwież stronę." }));
  }, []);

  const blocksKey = `${facilityId}|${version}`;
  useEffect(() => {
    let live = true;
    fetch("/api/school-blocks?facilityId=" + facilityId, { cache: "no-store" })
      .then((r) => r.json())
      .then((list: Block[]) => live && setBlocks({ key: blocksKey, list }))
      .catch(() => live && setBlocks({ key: blocksKey, list: [] }));
    return () => {
      live = false;
    };
  }, [facilityId, blocksKey]);

  // Rezerwacje w widocznym miesiącu: jedno zapytanie o tydzień na każdy wiersz kalendarza (tylko przyszłe).
  const monthKey = `${facilityId}|${month.year}-${month.month}|${version}`;
  useEffect(() => {
    let live = true;
    const weeks = monthGrid(month.year, month.month).filter((w) => w[6] >= today);
    Promise.all(
      weeks.map((w) =>
        fetch(`/api/facilities/${facilityId}/week?start=${w[0]}`, { cache: "no-store" }).then((r) =>
          r.ok ? (r.json() as Promise<Slot[]>) : [],
        ),
      ),
    )
      .then((all) => {
        const slots = all.flat();
        const booked: Record<string, number> = {};
        for (const d of new Set(slots.map((s) => s.date))) booked[d] = daySummary(slots, d).booked;
        if (live) setMonthSlots({ key: monthKey, booked });
      })
      .catch(() => live && setMonthSlots({ key: monthKey, booked: {} }));
    return () => {
      live = false;
    };
  }, [facilityId, month, monthKey, today]);

  const dayKey = `${facilityId}|${date}|${version}`;
  useEffect(() => {
    let live = true;
    fetch(`/api/facilities/${facilityId}/week?start=${date}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((slots: Slot[]) => live && setDaySlots({ key: dayKey, slots: slots.filter((s) => s.date === date) }))
      .catch(() => live && setDaySlots({ key: dayKey, slots: [] }));
    return () => {
      live = false;
    };
  }, [facilityId, date, dayKey]);

  const facility = facilities?.find((f) => f.id === facilityId) ?? null;
  const list = blocks?.key === blocksKey ? blocks.list : null;
  const events = list ? upcomingEvents(list, today) : null;
  const plan = list ? weeklyPlan(list) : null;
  const eventsByDate = new Map((events ?? []).map((b) => [b.date!, b.reason]));
  const slots = daySlots?.key === dayKey ? daySlots.slots : null;
  const booked = monthSlots?.key === monthKey ? monthSlots.booked : null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isPastHour = (hour: string) => date === today && toMin(hour) + 60 <= nowMin;
  const schoolLabel = (s: Slot) => {
    const all = list ?? [];
    const event = all.find((b) => b.date === date && overlaps(b.from, b.to, s.from, s.to));
    const weekly = all.find((b) => b.weekday === weekday(new Date(date + "T12:00")) && overlaps(b.from, b.to, s.from, s.to));
    return (event ?? weekly)?.reason ?? "Szkoła";
  };

  const chosen = range && range.anchor === null ? range : null;
  const blocked = !!(chosen && slots && alreadyBlocked(slots, date, chosen.from, chosen.to));
  const busy = chosen && slots ? busyInRange(slots, date, chosen.from, chosen.to) : null;
  const hoursCount = range ? (toMin(range.to) - toMin(range.from)) / 60 : 0;

  function reset() {
    setError(null);
    setConfirmId(null);
  }

  function chooseFacility(id: string) {
    setFacilityId(id);
    setNotice(null);
    reset();
  }

  function chooseDate(d: string) {
    setDate(d);
    setRange(null);
    setNotice(null);
    reset();
  }

  function changeMonth(delta: number) {
    setMonth((m) => {
      const d = new Date(m.year, m.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function showInCalendar(d: string) {
    const [y, m] = d.split("-").map(Number);
    setMonth({ year: y, month: m - 1 });
    chooseDate(d);
    document.getElementById("zablokuj")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = range && range.anchor !== null ? { ...range, anchor: null } : range;
    if (!r || blocked || sending) return;
    setRange(r);
    setSending(true);
    reset();
    try {
      const res = await fetch("/api/school-blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ facilityId, date, from: r.from, to: r.to, reason: reason.trim() || "Wydarzenie szkolne" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError({ where: "form", text: data?.error ?? "Nie udało się zapisać blokady. Spróbuj jeszcze raz." });
        return;
      }
      setNotice({ kind: "blocked", block: data.block, cancelled: data.cancelled });
      setVersion((v) => v + 1);
    } catch {
      setError({ where: "form", text: "Brak połączenia z serwerem. Spróbuj jeszcze raz." });
    } finally {
      setSending(false);
    }
  }

  async function unblock(b: Block) {
    setRemoving(b.id);
    setError(null);
    try {
      const res = await fetch("/api/school-blocks/" + b.id, { method: "DELETE" });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError({ where: "events", text: data?.error ?? "Nie udało się odblokować terminu." });
        return;
      }
      setNotice({ kind: "unblocked", block: b });
      setConfirmId(null);
      setVersion((v) => v + 1);
    } catch {
      setError({ where: "events", text: "Brak połączenia z serwerem. Spróbuj jeszcze raz." });
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <DirectorHeader />

      {/* Placówka */}
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-9 sm:px-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-[30px] leading-tight font-bold tracking-tight sm:text-[34px]">
              {facility?.school ?? " "}
            </h1>
            <dl className="mt-4 grid gap-x-10 gap-y-2 text-[15px] sm:grid-cols-[auto_auto]">
              <div className="flex gap-2">
                <dt className="text-muted">Obiekt:</dt>
                <dd className="font-medium">{facility?.name ?? "…"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-muted">Zamki:</dt>
                <dd className="font-medium">{facility ? facility.locks.map((l) => l.name).join(", ") : "…"}</dd>
              </div>
            </dl>
          </div>
          <label className="flex flex-col gap-1.5 md:w-72">
            <span className="text-sm font-medium">Placówka (wersja demonstracyjna)</span>
            <select
              className="field h-11"
              value={facilityId}
              onChange={(e) => chooseFacility(e.target.value)}
              disabled={!facilities}
            >
              {(facilities ?? []).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.school}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-5 py-10 sm:px-8">
        {error?.where === "top" && <ErrorNote text={error.text} />}

        {/* Nowa blokada */}
        <section id="zablokuj" aria-labelledby="zablokuj-tytul" className="scroll-mt-6">
          <h2 id="zablokuj-tytul" className="text-2xl font-bold tracking-tight">
            Zablokuj termin
          </h2>
          <p className="mt-2 max-w-2xl text-muted">
            Szkoła ma pierwszeństwo. Rezerwacje mieszkańców w wybranym czasie zostaną odwołane, a zamek nie wpuści nikogo
            poza obsługą.
          </p>

          <form onSubmit={submit} className="panel mt-6">
            <div className="grid gap-10 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12">
              <div className="space-y-5">
                <Step n={1} title="Wybierz dzień" />
                <MonthCalendar
                  year={month.year}
                  month={month.month}
                  today={today}
                  selected={date}
                  events={eventsByDate}
                  booked={booked}
                  onMonth={changeMonth}
                  onSelect={chooseDate}
                />
              </div>

              <div className="space-y-5">
                <Step n={2} title="Zaznacz godziny">
                  Kliknij godzinę początku, potem godzinę końca.
                </Step>
                <p className="text-[15px] font-semibold first-letter:uppercase">{longDate(date)}</p>
                <DayHours
                  slots={slots}
                  range={range}
                  schoolLabel={schoolLabel}
                  isPastHour={isPastHour}
                  onPick={(h) => {
                    setRange((r) => pickHours(r, h));
                    setNotice(null);
                    reset();
                  }}
                />
              </div>
            </div>

            <div className="border-t border-line bg-subtle/60 p-6 sm:p-8">
              <Step n={3} title="Podaj powód i zatwierdź" />
              <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
                <div className="space-y-3">
                  <label htmlFor="powod" className="block text-sm font-medium">
                    Powód blokady
                  </label>
                  <input
                    id="powod"
                    className="field h-11 w-full text-[15px]"
                    value={reason}
                    maxLength={60}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="np. Dzień otwarty"
                  />
                  <div className="flex flex-wrap gap-2">
                    {REASONS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={reason === r}
                        onClick={() => setReason(r)}
                        className={
                          "min-h-10 rounded-full border px-4 text-sm transition-colors " +
                          (reason === r
                            ? "border-civic bg-civic text-white"
                            : "border-line bg-surface hover:border-civic-line hover:bg-civic-bg")
                        }
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-4">
                  <div aria-live="polite" className="text-[15px]">
                    {!range ? (
                      <p className="text-muted">Zaznacz godziny w kroku 2.</p>
                    ) : range.anchor !== null ? (
                      <p className="text-muted">
                        Początek: <span className="font-mono text-ink">{range.from}</span>. Kliknij godzinę końca albo
                        zatwierdź jedną godzinę.
                      </p>
                    ) : (
                      <p>
                        <span className="text-muted">Wybrano:</span>{" "}
                        <span className="font-semibold">
                          {new Date(date + "T12:00").toLocaleDateString("pl-PL", { day: "numeric", month: "long" })},{" "}
                          <span className="font-mono">
                            {range.from}–{range.to}
                          </span>
                        </span>{" "}
                        <span className="text-muted">
                          ({hoursCount} {plural(hoursCount, "godzina", "godziny", "godzin")})
                        </span>
                      </p>
                    )}
                    {chosen && blocked && (
                      <p className="mt-3 flex items-start gap-2 text-ink-soft">
                        <Icon name="school" size={17} className="mt-0.5 shrink-0 text-civic" />
                        Ten czas jest już zablokowany przez szkołę.
                      </p>
                    )}
                    {chosen && !blocked && busy && busy.length > 0 && (
                      <p className="mt-3 flex items-start gap-2 rounded-[var(--radius-control)] border border-warn/30 bg-warn-bg px-3 py-2.5 text-warn">
                        <Icon name="alert" size={17} className="mt-0.5 shrink-0" />
                        <span>
                          Zostaną odwołane rezerwacje:{" "}
                          <span className="font-mono font-semibold">{busy.map((b) => `${b.from}–${b.to}`).join(", ")}</span>
                        </span>
                      </p>
                    )}
                    {chosen && !blocked && busy && busy.length === 0 && (
                      <p className="mt-3 flex items-start gap-2 text-ok">
                        <Icon name="check" size={17} className="mt-0.5 shrink-0" />W tym czasie nikt nie ma rezerwacji.
                      </p>
                    )}
                  </div>
                  <div>
                    <button
                      type="submit"
                      className="btn btn-civic h-12 px-6 text-[15px]"
                      disabled={!range || blocked || sending || !facilities}
                    >
                      {sending ? "Zapisuję…" : busy && busy.length > 0 ? "Zablokuj i odwołaj rezerwacje" : "Zablokuj termin"}
                    </button>
                  </div>
                </div>
              </div>
              {(error?.where === "form" || notice?.kind === "blocked") && (
                <div className="mt-8">
                  {error?.where === "form" ? (
                    <ErrorNote text={error.text} />
                  ) : (
                    notice?.kind === "blocked" && <BlockedNotice block={notice.block} cancelled={notice.cancelled} />
                  )}
                </div>
              )}
            </div>
          </form>
        </section>

        {/* Wydarzenia */}
        <section aria-labelledby="wydarzenia">
          <h2 id="wydarzenia" className="text-2xl font-bold tracking-tight">
            Zaplanowane wydarzenia
          </h2>
          <p className="mt-2 text-muted">Odblokowany termin wraca do rezerwacji. Odwołane wcześniej rezerwacje nie wracają.</p>
          {error?.where === "events" && (
            <div className="mt-6">
              <ErrorNote text={error.text} />
            </div>
          )}
          {notice?.kind === "unblocked" && (
            <div className="mt-6">
              <UnblockedNotice block={notice.block} />
            </div>
          )}

          <div className="panel mt-6 overflow-hidden">
            {events === null ? (
              <div className="space-y-3 p-6" aria-hidden>
                <div className="h-12 animate-pulse rounded bg-subtle" />
                <div className="h-12 animate-pulse rounded bg-subtle" />
              </div>
            ) : events.length === 0 ? (
              <p className="flex items-center gap-3 px-6 py-8 text-muted">
                <Icon name="calendar" size={20} />
                Brak zaplanowanych wydarzeń. Dodaj pierwsze w formularzu powyżej.
              </p>
            ) : (
              <table className="w-full text-left text-[15px]">
                <thead className="hidden border-b border-line bg-subtle text-sm text-muted sm:table-header-group">
                  <tr>
                    <th scope="col" className="px-6 py-3 font-medium">
                      Data
                    </th>
                    <th scope="col" className="px-6 py-3 font-medium">
                      Godziny
                    </th>
                    <th scope="col" className="px-6 py-3 font-medium">
                      Powód
                    </th>
                    <th scope="col" className="px-6 py-3">
                      <span className="sr-only">Działania</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {events.map((b) => (
                    <tr
                      key={b.id}
                      className={
                        "flex flex-col gap-1 px-5 py-4 sm:table-row sm:p-0 " +
                        (notice?.kind === "blocked" && notice.block.id === b.id ? "anim-arrive" : "")
                      }
                    >
                      <td className="sm:px-6 sm:py-4">
                        <button
                          type="button"
                          onClick={() => showInCalendar(b.date!)}
                          className="text-left font-medium first-letter:uppercase hover:text-civic hover:underline"
                        >
                          {longDate(b.date!)}
                        </button>
                      </td>
                      <td className="font-mono sm:px-6 sm:py-4">
                        {b.from}–{b.to}
                      </td>
                      <td className="text-muted sm:px-6 sm:py-4 sm:text-ink">{b.reason}</td>
                      <td className="pt-2 sm:px-6 sm:py-3 sm:text-right">
                        {confirmId === b.id ? (
                          <span className="inline-flex flex-wrap items-center gap-2 sm:justify-end">
                            <span className="text-sm text-muted">Odblokować?</span>
                            <button
                              type="button"
                              className="btn btn-danger h-10"
                              onClick={() => unblock(b)}
                              disabled={removing === b.id}
                            >
                              {removing === b.id ? "Odblokowuję…" : "Tak, odblokuj"}
                            </button>
                            <button type="button" className="btn btn-quiet h-10" onClick={() => setConfirmId(null)}>
                              Nie
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary h-10"
                            onClick={() => {
                              setConfirmId(b.id);
                              setError(null);
                              setNotice(null);
                            }}
                          >
                            <Icon name="unlock" size={16} />
                            Odblokuj
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Stały plan */}
        <section aria-labelledby="plan">
          <h2 id="plan" className="text-2xl font-bold tracking-tight">
            Stały plan zajęć
          </h2>
          <p className="mt-2 max-w-2xl text-muted">
            W tych godzinach zamek odrzuca kody mieszkańców i klubów, także bez zasięgu. Zmiany planu lekcji wprowadza
            administrator systemu.
          </p>
          <div className="panel mt-6 overflow-hidden">
            {plan === null ? (
              <div className="p-6" aria-hidden>
                <div className="h-12 animate-pulse rounded bg-subtle" />
              </div>
            ) : plan.length === 0 ? (
              <p className="px-6 py-8 text-muted">Obiekt nie ma stałych zajęć szkolnych.</p>
            ) : (
              <ul className="divide-y divide-line">
                {plan.map((p) => (
                  <li
                    key={p.days + p.from + p.reason}
                    className="grid grid-cols-[5rem_1fr] gap-x-6 gap-y-1 px-6 py-4 text-[15px] sm:grid-cols-[8rem_10rem_1fr]"
                  >
                    <span className="font-semibold">{p.days}</span>
                    <span className="font-mono">
                      {p.from}–{p.to}
                    </span>
                    <span className="col-start-2 text-muted sm:col-start-auto sm:text-ink">{p.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-5 py-6 text-sm text-muted sm:px-8">
          LubSport, system rezerwacji szkolnych obiektów sportowych. Zmiany w planie trafiają do zamków przy najbliższej
          synchronizacji.
        </div>
      </footer>
    </div>
  );
}
