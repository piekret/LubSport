"use client";
// Panel dyrektora (S3): blokada obiektu na wydarzenie szkolne.
// Przed zapisem pokazuje, które godziny są już zarezerwowane; po zapisie listę odwołanych rezerwacji.
// Dane: GET /api/facilities, GET /api/school-blocks?facilityId=, GET /api/facilities/:id/week, POST /api/school-blocks.
import { useEffect, useState } from "react";
import ResidentHeader from "@/components/ResidentHeader";
import { FacilityPlan, facilityTheme } from "@/components/FacilityPlan";
import { Icon } from "@/components/ui/Icon";
import { toDate } from "@/lib/codes";
import { alreadyBlocked, busyInRange, nextSaturday, upcomingEvents, weeklyPlan, type Block } from "@/lib/director";
import { plural } from "@/lib/operator";
import type { Slot } from "@/lib/slots";

interface Facility {
  id: string;
  name: string;
  type: string;
  school: string;
}

interface Cancelled {
  id: number;
  userName: string;
  date: string;
  from: string;
  to: string;
  price: number;
}

interface Done {
  block: Block;
  cancelled: Cancelled[];
}

// Na demo S3 dzieje się na Orliku przy Husarskiej, tam gdzie Anna rezerwuje.
const DEMO_FACILITY = "orlik-husarska";
const REASONS = ["Dzień otwarty", "Zawody szkolne", "Remont", "Egzamin"];
const DAYS = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];

function dayLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DAYS[dt.getDay()]}, ${dt.toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}`;
}

export default function DirectorPanel() {
  const [facilities, setFacilities] = useState<Facility[] | null>(null);
  const [facilityId, setFacilityId] = useState(DEMO_FACILITY);
  const [blocks, setBlocks] = useState<{ facilityId: string; list: Block[] } | null>(null);
  const [blocksVersion, setBlocksVersion] = useState(0);
  const [today] = useState(() => toDate(new Date()));
  const [date, setDate] = useState(() => toDate(nextSaturday(new Date())));
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("14:00");
  const [reason, setReason] = useState("Dzień otwarty");
  const [day, setDay] = useState<{ key: string; slots: Slot[] } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    fetch("/api/facilities")
      .then((r) => r.json())
      .then((list: Facility[]) => setFacilities([...list].sort((a, b) => a.school.localeCompare(b.school, "pl"))))
      .catch(() => setError("Nie udało się pobrać listy szkół. Odśwież stronę."));
  }, []);

  useEffect(() => {
    let live = true;
    fetch("/api/school-blocks?facilityId=" + facilityId, { cache: "no-store" })
      .then((r) => r.json())
      .then((list: Block[]) => live && setBlocks({ facilityId, list }))
      .catch(() => live && setBlocks({ facilityId, list: [] }));
    return () => {
      live = false;
    };
  }, [facilityId, blocksVersion]);

  // Zajętość wybranego dnia, do podglądu „kogo odwołamy”. Klucz pilnuje, żeby nie pokazać starego dnia.
  const dayKey = `${facilityId}|${date}|${blocksVersion}`;
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let live = true;
    fetch(`/api/facilities/${facilityId}/week?start=${date}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((slots: Slot[]) => live && setDay({ key: dayKey, slots }))
      .catch(() => live && setDay({ key: dayKey, slots: [] }));
    return () => {
      live = false;
    };
  }, [facilityId, date, dayKey]);

  const facility = facilities?.find((f) => f.id === facilityId) ?? null;
  const typ = facilityTheme(facility?.type ?? "orlik");
  const list = blocks?.facilityId === facilityId ? blocks.list : null;
  const events = list ? upcomingEvents(list, today) : null;
  const plan = list ? weeklyPlan(list) : null;

  const problem = !date
    ? "Wybierz datę."
    : date < today
      ? "Ta data już minęła."
      : !from || !to || from >= to
        ? "Koniec musi być później niż początek."
        : null;
  const ready = !problem && day?.key === dayKey;
  const blocked = ready && alreadyBlocked(day.slots, date, from, to);
  const busy = ready ? busyInRange(day.slots, date, from, to) : null;

  function chooseFacility(id: string) {
    setFacilityId(id);
    setDone(null);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problem || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/school-blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ facilityId, date, from, to, reason: reason.trim() || "Wydarzenie szkolne" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Nie udało się zapisać blokady. Spróbuj jeszcze raz.");
        return;
      }
      setDone(data as Done);
      setBlocksVersion((v) => v + 1);
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <ResidentHeader home="/dyrektor" />

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-[28px] leading-tight font-bold tracking-tight">Plan szkoły</h1>
            <p className="mt-1 text-muted">
              Zablokuj obiekt na wydarzenie szkolne. Szkoła ma pierwszeństwo: rezerwacje w tym czasie zostaną odwołane.
            </p>
          </div>
          <label className="flex flex-col gap-1 sm:w-72">
            <span className="text-sm font-medium">Szkoła</span>
            <select
              className="field h-10"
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

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          {/* Formularz blokady */}
          <section className="panel overflow-hidden" aria-labelledby="nowa-blokada">
            <div className="flex items-center gap-4 border-b border-line px-5 py-4">
              <FacilityPlan type={facility?.type ?? "orlik"} className={"h-12 w-24 shrink-0 rounded-md " + typ.bg} />
              <div className="min-w-0">
                <h2 id="nowa-blokada" className="text-lg font-semibold">
                  Zablokuj termin
                </h2>
                <p className="truncate text-sm text-muted">{facility ? facility.name : " "}</p>
              </div>
            </div>

            <form onSubmit={submit} className="flex flex-col gap-5 px-5 py-5">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1.4fr_1fr_1fr]">
                <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
                  <span className="text-sm font-medium">Dzień</span>
                  <input
                    type="date"
                    className="field h-11"
                    min={today}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setDone(null);
                    }}
                    required
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">Od</span>
                  <input
                    type="time"
                    step={900}
                    className="field h-11 font-mono"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setDone(null);
                    }}
                    required
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm font-medium">Do</span>
                  <input
                    type="time"
                    step={900}
                    className="field h-11 font-mono"
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                      setDone(null);
                    }}
                    required
                  />
                </label>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="powod" className="text-sm font-medium">
                  Powód
                </label>
                <input
                  id="powod"
                  className="field h-11"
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
                        "min-h-9 rounded-full border px-3 text-sm transition-colors " +
                        (reason === r
                          ? "border-ink bg-ink text-white"
                          : "border-line bg-surface hover:border-line-strong hover:bg-subtle")
                      }
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Podgląd skutków */}
              <div aria-live="polite">
                {problem ? (
                  <p className="flex items-start gap-2 text-sm text-danger">
                    <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                    {problem}
                  </p>
                ) : blocked ? (
                  <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-subtle px-3 py-2.5 text-sm text-ink-soft">
                    <Icon name="school" size={16} className="mt-0.5 shrink-0" />
                    Ten czas jest już zablokowany przez szkołę.
                  </p>
                ) : busy === null ? (
                  <p className="text-sm text-muted">Sprawdzam rezerwacje w tym czasie…</p>
                ) : busy.length === 0 ? (
                  <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-ok-bg px-3 py-2.5 text-sm text-ok">
                    <Icon name="check" size={16} className="mt-0.5 shrink-0" />
                    W tym czasie nikt nie ma rezerwacji.
                  </p>
                ) : (
                  <div className="rounded-[var(--radius-control)] border border-warn/30 bg-warn-bg px-3 py-2.5 text-sm">
                    <p className="flex items-start gap-2 font-semibold text-warn">
                      <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                      Zarezerwowane: <span className="font-mono">{busy.map((b) => `${b.from}–${b.to}`).join(", ")}</span>
                    </p>
                    <p className="mt-1 pl-6 text-ink-soft">
                      Te rezerwacje zostaną odwołane. Mieszkańcy zobaczą to w aplikacji, a ich kody przestaną otwierać
                      kłódkę po najbliższej synchronizacji.
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <p role="alert" className="flex items-start gap-2 text-sm text-danger">
                  <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                  {error}
                </p>
              )}

              <div>
                <button type="submit" className="btn btn-primary h-11 px-5" disabled={!!problem || blocked || sending || !facilities}>
                  {sending
                    ? "Zapisuję…"
                    : busy && busy.length > 0
                      ? "Zablokuj i odwołaj rezerwacje"
                      : "Zablokuj termin"}
                </button>
              </div>
            </form>

            {done && (
              <div role="status" className="anim-rise border-t border-line bg-subtle px-5 py-5">
                <p className="flex items-center gap-2 font-semibold">
                  <Icon name="check" size={18} className="text-ok" />
                  Zablokowano: {dayLabel(done.block.date ?? date)},{" "}
                  <span className="font-mono">
                    {done.block.from}–{done.block.to}
                  </span>
                </p>
                {done.cancelled.length === 0 ? (
                  <p className="mt-1 pl-7 text-sm text-muted">Żadna rezerwacja nie kolidowała.</p>
                ) : (
                  <>
                    <p className="mt-1 pl-7 text-sm text-muted">
                      Odwołano {done.cancelled.length}{" "}
                      {plural(done.cancelled.length, "rezerwację", "rezerwacje", "rezerwacji")}. Opłacone wracają do
                      mieszkańców jako zwrot.
                    </p>
                    <ul className="mt-3 divide-y divide-line rounded-[var(--radius-control)] border border-line bg-surface">
                      {done.cancelled.map((c) => (
                        <li key={c.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                          <Icon name="user" size={15} className="shrink-0 text-muted" />
                          <span className="min-w-0 flex-1 truncate font-medium">{c.userName}</span>
                          <span className="font-mono">
                            {c.from}–{c.to}
                          </span>
                          <span className="w-16 text-right text-muted">{c.price} zł</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Plan obiektu */}
          <div className="flex flex-col gap-6">
            <section className="panel" aria-labelledby="wydarzenia">
              <h2 id="wydarzenia" className="flex items-center gap-2 border-b border-line px-5 py-4 font-semibold">
                <Icon name="calendar" size={18} className="text-muted" />
                Wydarzenia szkolne
              </h2>
              {events === null ? (
                <div className="space-y-2 px-5 py-4" aria-hidden>
                  <div className="h-10 animate-pulse rounded bg-subtle" />
                  <div className="h-10 animate-pulse rounded bg-subtle" />
                </div>
              ) : events.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">Brak zaplanowanych wydarzeń.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {events.map((b) => (
                    <li
                      key={b.id}
                      className={"px-5 py-3 " + (done?.block.id === b.id ? "anim-arrive" : "")}
                    >
                      <p className="text-sm font-medium first-letter:uppercase">{dayLabel(b.date!)}</p>
                      <p className="mt-0.5 flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-mono">
                          {b.from}–{b.to}
                        </span>
                        <span className="truncate text-muted">{b.reason}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel" aria-labelledby="plan-tygodnia">
              <h2 id="plan-tygodnia" className="flex items-center gap-2 border-b border-line px-5 py-4 font-semibold">
                <Icon name="school" size={18} className="text-muted" />
                Stały plan tygodnia
              </h2>
              {plan === null ? (
                <div className="px-5 py-4" aria-hidden>
                  <div className="h-10 animate-pulse rounded bg-subtle" />
                </div>
              ) : plan.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">Obiekt nie ma stałych zajęć szkolnych.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {plan.map((p) => (
                    <li key={p.days + p.from + p.reason} className="grid grid-cols-[4.5rem_1fr_auto] gap-3 px-5 py-3 text-sm">
                      <span className="font-medium">{p.days}</span>
                      <span className="font-mono">
                        {p.from}–{p.to}
                      </span>
                      <span className="text-muted">{p.reason}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="border-t border-line px-5 py-3 text-[13px] text-muted">
                W tych godzinach kłódka odrzuca kody mieszkańców i klubów, nawet bez zasięgu.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
