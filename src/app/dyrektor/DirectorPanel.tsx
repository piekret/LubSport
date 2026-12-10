"use client";
// Panel placówki (S3). Tydzień obiektu jako plan lekcji; dyrektor zaznacza w nim godziny i blokuje je
// na wydarzenie szkolne albo klika wydarzenie, żeby je odblokować. Rezerwacje w zablokowanym czasie są odwoływane.
// Dane: GET /api/facilities, GET/POST /api/school-blocks, DELETE /api/school-blocks/:id, GET /api/facilities/:id/week.
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { toDate, toMin } from "@/lib/codes";
import {
  alreadyBlocked,
  busyInRange,
  daySummary,
  monthGrid,
  nextSaturday,
  pickHours,
  upcomingEvents,
  weekStartOf,
  type Block,
} from "@/lib/director";
import { plural } from "@/lib/operator";
import { addDays, type Slot } from "@/lib/slots";
import DirectorHeader from "./DirectorHeader";
import LockSync from "./LockSync";
import MonthCalendar from "./MonthCalendar";
import Timetable, { type Selection } from "./Timetable";

interface Facility {
  id: string;
  name: string;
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

// GET /api/school-blocks/cancelled
interface CancelledRow extends Cancelled {
  date: string;
  facilityName: string;
}

type Notice =
  | { kind: "blocked"; block: Block; cancelled: Cancelled[] }
  | { kind: "unblocked"; block: Block };

// Na demo S3 dzieje się na Orliku przy Husarskiej, tam gdzie Anna rezerwuje.
const DEMO_FACILITY = "orlik-husarska";
const REASONS = ["Dzień otwarty", "Zawody szkolne", "Remont", "Egzamin"];

const fmt = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(date + "T12:00").toLocaleDateString("pl-PL", opts);
const dayLong = (date: string) => {
  const s = fmt(date, { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function weekTitle(start: string): { range: string; year: string } {
  const end = addDays(start, 6);
  const sameMonth = start.slice(5, 7) === end.slice(5, 7);
  const range = sameMonth
    ? `${Number(start.slice(8))}–${fmt(end, { day: "numeric", month: "long" })}`
    : `${fmt(start, { day: "numeric", month: "long" })} – ${fmt(end, { day: "numeric", month: "long" })}`;
  return { range, year: end.slice(0, 4) };
}

export default function DirectorPanel() {
  const [now] = useState(() => new Date());
  const today = toDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [facilities, setFacilities] = useState<Facility[] | null>(null);
  const [facilityId, setFacilityId] = useState(DEMO_FACILITY);
  const [version, setVersion] = useState(0);
  const [weekStart, setWeekStart] = useState(() =>
    weekStartOf(toDate(nextSaturday(now))),
  );
  const [activeDay, setActiveDay] = useState(() => toDate(nextSaturday(now)));
  const [month, setMonth] = useState(() => {
    const d = nextSaturday(now);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selection, setSelection] = useState<Selection | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<number | null>(null);
  const [reason, setReason] = useState("Dzień otwarty");
  const [blocks, setBlocks] = useState<{ key: string; list: Block[] } | null>(
    null,
  );
  const [week, setWeek] = useState<{
    key: string;
    byDay: Record<string, Slot[]>;
  } | null>(null);
  const [monthBooked, setMonthBooked] = useState<{
    key: string;
    booked: Record<string, number>;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmUnblock, setConfirmUnblock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [cancelledList, setCancelledList] = useState<{ key: string; list: CancelledRow[] } | null>(null);
  // Podgląd z serwera: które rezerwacje odwoła zaznaczona blokada (z imionami, nie tylko godziny).
  const [preview, setPreview] = useState<{ key: string; list: Cancelled[] } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/facilities")
      .then((r) => r.json())
      .then((list: Facility[]) =>
        setFacilities(
          [...list].sort((a, b) => a.school.localeCompare(b.school, "pl")),
        ),
      )
      .catch(() =>
        setError("Nie udało się pobrać listy placówek. Odśwież stronę."),
      );
  }, []);

  const blocksKey = `${facilityId}|${version}`;
  useEffect(() => {
    let live = true;
    fetch("/api/school-blocks?facilityId=" + facilityId, { cache: "no-store" })
      // Bez sesji API zwraca {error}, a nie listę: wtedy pusta lista zamiast wysypania panelu.
      .then((r) => (r.ok ? (r.json() as Promise<Block[]>) : []))
      .then((list: Block[]) => live && setBlocks({ key: blocksKey, list }))
      .catch(() => live && setBlocks({ key: blocksKey, list: [] }));
    return () => {
      live = false;
    };
  }, [facilityId, blocksKey]);

  // Rezerwacje odwołane przez blokady tego obiektu (lista w panelu bocznym), od najnowszych.
  useEffect(() => {
    let live = true;
    fetch("/api/school-blocks/cancelled?facilityId=" + facilityId, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<CancelledRow[]>) : []))
      .then((list) => live && setCancelledList({ key: blocksKey, list }))
      .catch(() => live && setCancelledList({ key: blocksKey, list: [] }));
    return () => {
      live = false;
    };
  }, [facilityId, blocksKey]);

  const weekKey = `${facilityId}|${weekStart}|${version}`;
  useEffect(() => {
    let live = true;
    fetch(`/api/facilities/${facilityId}/week?start=${weekStart}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? (r.json() as Promise<Slot[]>) : []))
      .then((slots) => {
        const byDay: Record<string, Slot[]> = {};
        for (const s of slots) (byDay[s.date] ??= []).push(s);
        if (live) setWeek({ key: weekKey, byDay });
      })
      .catch(() => live && setWeek({ key: weekKey, byDay: {} }));
    return () => {
      live = false;
    };
  }, [facilityId, weekStart, weekKey]);

  // Kropki w małym kalendarzu: rezerwacje w widocznym miesiącu (tylko przyszłe tygodnie).
  const monthKey = `${facilityId}|${month.year}-${month.month}|${version}`;
  useEffect(() => {
    let live = true;
    const rows = monthGrid(month.year, month.month).filter(
      (w) => w[6] >= today,
    );
    Promise.all(
      rows.map((w) =>
        fetch(`/api/facilities/${facilityId}/week?start=${w[0]}`, {
          cache: "no-store",
        }).then((r) => (r.ok ? (r.json() as Promise<Slot[]>) : [])),
      ),
    )
      .then((all) => {
        const slots = all.flat();
        const booked: Record<string, number> = {};
        for (const d of new Set(slots.map((s) => s.date)))
          booked[d] = daySummary(slots, d).booked;
        if (live) setMonthBooked({ key: monthKey, booked });
      })
      .catch(() => live && setMonthBooked({ key: monthKey, booked: {} }));
    return () => {
      live = false;
    };
  }, [facilityId, month, monthKey, today]);

  // Podgląd odwołań dla zaznaczonych godzin (GET /api/school-blocks/preview). Niczego nie zapisuje.
  const previewKey = selection
    ? `${facilityId}|${selection.date}|${selection.from}|${selection.to}|${version}`
    : null;
  useEffect(() => {
    if (!previewKey || !selection) return;
    let live = true;
    const q = new URLSearchParams({ facilityId, date: selection.date, from: selection.from, to: selection.to });
    fetch("/api/school-blocks/preview?" + q, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ reservations: Cancelled[] }>) : null))
      .then((body) => live && body && setPreview({ key: previewKey, list: body.reservations }))
      .catch(() => {}); // bez podglądu zostaje komunikat liczony z planu tygodnia
    return () => {
      live = false;
    };
    // selection jest w previewKey; osobna zależność odpalałaby zapytanie przy każdym kliknięciu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, facilityId]);
  const previewList = preview && preview.key === previewKey ? preview.list : null;
  const cancelledRows = cancelledList?.key === blocksKey ? cancelledList.list : null;

  const facility = facilities?.find((f) => f.id === facilityId) ?? null;
  const list = blocks?.key === blocksKey ? blocks.list : null;
  const events = list ? upcomingEvents(list, today) : null;
  const byDay = week?.key === weekKey ? week.byDay : null;
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const title = weekTitle(weekStart);
  const selectedBlock = list?.find((b) => b.id === selectedBlockId) ?? null;

  const daySlots = selection && byDay ? (byDay[selection.date] ?? []) : null;
  const blocked = !!(
    selection &&
    daySlots &&
    alreadyBlocked(daySlots, selection.date, selection.from, selection.to)
  );
  const busy =
    selection && daySlots
      ? busyInRange(daySlots, selection.date, selection.from, selection.to)
      : null;
  const hoursCount = selection
    ? (toMin(selection.to) - toMin(selection.from)) / 60
    : 0;

  function clearAction() {
    setError(null);
    setNotice(null);
    setConfirmUnblock(false);
  }

  function showWeek(start: string, day?: string) {
    setWeekStart(start);
    setActiveDay(
      day ?? (start <= today && today <= addDays(start, 6) ? today : start),
    );
    const mid = new Date(addDays(start, 3) + "T12:00");
    setMonth({ year: mid.getFullYear(), month: mid.getMonth() });
  }

  function pickHour(date: string, hour: string) {
    clearAction();
    setSelectedBlockId(null);
    setActiveDay(date);
    const next =
      selection && selection.date === date
        ? pickHours(selection, hour)
        : pickHours(null, hour);
    setSelection({ date, ...next });
    // Na telefonie karta jest pod planem: po wybraniu końca pokaż ją.
    if (
      next.anchor === null &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      setTimeout(
        () =>
          cardRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          }),
        50,
      );
    }
  }

  function pickBlock(b: Block) {
    clearAction();
    setSelection(null);
    setSelectedBlockId(b.id);
    if (b.date) showWeek(weekStartOf(b.date), b.date);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setTimeout(
        () =>
          cardRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          }),
        50,
      );
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selection || blocked || busyAction) return;
    setBusyAction(true);
    setError(null);
    try {
      const res = await fetch("/api/school-blocks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          facilityId,
          date: selection.date,
          from: selection.from,
          to: selection.to,
          reason: reason.trim() || "Wydarzenie szkolne",
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error ?? "Nie udało się zapisać blokady. Spróbuj jeszcze raz.",
        );
        return;
      }
      setNotice({
        kind: "blocked",
        block: data.block,
        cancelled: data.cancelled,
      });
      setSelection(null);
      setSelectedBlockId(data.block.id);
      setVersion((v) => v + 1);
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
    } finally {
      setBusyAction(false);
    }
  }

  async function unblock(b: Block) {
    setBusyAction(true);
    setError(null);
    try {
      const res = await fetch("/api/school-blocks/" + b.id, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Nie udało się odblokować terminu.");
        return;
      }
      setNotice({ kind: "unblocked", block: b });
      setSelectedBlockId(null);
      setConfirmUnblock(false);
      setVersion((v) => v + 1);
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-corridor">
      <DirectorHeader />

      {/* Placówka */}
      <div className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-5 py-7 sm:px-8 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="text-[26px] leading-tight font-bold tracking-tight sm:text-[30px]">
              {facility?.school ?? " "}
            </h1>
            <p className="mt-1.5 text-[15px] text-muted">
              {facility ? (
                <>
                  <span className="font-medium text-ink">{facility.name}</span>.
                </>
              ) : (
                " "
              )}
            </p>
          </div>
          <label className="flex flex-col gap-1.5 md:w-64">
            <span className="text-[13px] text-muted">
              Placówka (wersja demonstracyjna)
            </span>
            <select
              className="field h-10"
              value={facilityId}
              onChange={(e) => {
                setFacilityId(e.target.value);
                setSelection(null);
                setSelectedBlockId(null);
                clearAction();
              }}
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
        <div className="mx-auto w-full max-w-[1240px] px-5 pb-6 sm:px-8">
          <LockSync facilityId={facilityId} />
        </div>
      </div>

      <main className="mx-auto grid w-full max-w-[1240px] flex-1 gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:py-10">
        {/* Plan tygodnia */}
        <section aria-labelledby="tydzien" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2
              id="tydzien"
              className="text-[30px] leading-none font-bold tracking-tight sm:text-[40px]"
            >
              {title.range}{" "}
              <span className="font-normal text-muted">{title.year}</span>
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-secondary h-10"
                onClick={() => showWeek(weekStartOf(today))}
                disabled={weekStart === weekStartOf(today)}
              >
                Ten tydzień
              </button>
              <div className="flex">
                <button
                  type="button"
                  className="btn btn-secondary size-10 rounded-r-none px-0"
                  onClick={() => showWeek(addDays(weekStart, -7))}
                  disabled={weekStart <= weekStartOf(today)}
                  aria-label="Poprzedni tydzień"
                >
                  <Icon name="chevronLeft" size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-secondary -ml-px size-10 rounded-l-none px-0"
                  onClick={() => showWeek(addDays(weekStart, 7))}
                  aria-label="Następny tydzień"
                >
                  <Icon name="chevronRight" size={18} />
                </button>
              </div>
            </div>
          </div>

          <div className="mt-5 mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-ink-soft">
            <span className="flex items-center gap-2">
              <span
                className="hatch size-4 rounded-[3px] border border-line-strong"
                aria-hidden
              />
              Zajęte
            </span>
            <span className="flex items-center gap-2">
              <span className="size-4 rounded-[3px] bg-board" aria-hidden />
              Wydarzenie szkoły
            </span>
            <span className="flex items-center gap-2">
              <span
                className="size-4 rounded-[3px] border border-warn/40 border-l-[3px] border-l-warn bg-warn-bg"
                aria-hidden
              />
              Rezerwacja mieszkańca
            </span>
            <span className="ml-auto hidden text-muted xl:inline">
              Kliknij godzinę początku, potem godzinę końca.
            </span>
          </div>

          <Timetable
            days={days}
            slotsByDay={byDay}
            blocks={list}
            today={today}
            nowMin={nowMin}
            selection={selection}
            selectedBlockId={selectedBlockId}
            activeDay={days.includes(activeDay) ? activeDay : days[0]}
            onActiveDay={setActiveDay}
            onPickHour={pickHour}
            onPickBlock={pickBlock}
          />
          <p className="mt-3 text-[13px] text-muted xl:hidden">
            Kliknij godzinę początku, potem godzinę końca.
          </p>
        </section>

        {/* Panel boczny */}
        <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
          <div
            ref={cardRef}
            className="scroll-mt-4 rounded-[var(--radius-panel)] border border-line bg-surface"
          >
            {error && (
              <p
                role="alert"
                className="flex items-start gap-2.5 border-b border-danger/20 bg-danger-bg px-5 py-3.5 text-sm text-danger"
              >
                <Icon name="alert" size={17} className="mt-0.5 shrink-0" />
                {error}
              </p>
            )}

            {notice ? (
              <div role="status" className="anim-rise p-5">
                <p className="flex items-center gap-2 text-[15px] font-semibold text-board">
                  <Icon
                    name={notice.kind === "blocked" ? "check" : "unlock"}
                    size={18}
                  />
                  {notice.kind === "blocked"
                    ? "Termin zablokowany"
                    : "Termin odblokowany"}
                </p>
                <p className="mt-3 text-[17px] font-semibold">
                  {dayLong(notice.block.date!)}
                </p>
                <p className="text-[15px] tabular-nums text-ink-soft">
                  {notice.block.from}–{notice.block.to}, {notice.block.reason}
                </p>
                {notice.kind === "unblocked" ? (
                  <p className="mt-3 text-sm text-muted">
                    Godziny wróciły do rezerwacji. Zamki dostaną nowy plan przy
                    najbliższej synchronizacji.
                  </p>
                ) : notice.cancelled.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">
                    Nikt nie miał rezerwacji w tym czasie.
                  </p>
                ) : (
                  <>
                    <p className="mt-3 text-sm text-muted">
                      Odwołano {notice.cancelled.length}{" "}
                      {plural(
                        notice.cancelled.length,
                        "rezerwację",
                        "rezerwacje",
                        "rezerwacji",
                      )}
                      . Mieszkańcy zobaczą to w aplikacji i dostaną zwrot, a ich
                      kody przestaną otwierać zamek.
                    </p>
                    <ul className="mt-3 divide-y divide-line border-y border-line">
                      {notice.cancelled.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-center gap-3 py-2.5 text-sm"
                        >
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {c.userName}
                          </span>
                          <span className="tabular-nums">
                            {c.from}–{c.to}
                          </span>
                          <span className="w-16 text-right text-muted tabular-nums">
                            {c.price} zł
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-quiet mt-4 -ml-3"
                  onClick={clearAction}
                >
                  Zablokuj kolejny termin
                </button>
              </div>
            ) : selectedBlock && selectedBlock.date ? (
              <div className="p-5">
                <p className="text-sm text-muted">Wydarzenie szkoły</p>
                <p className="mt-1 text-[22px] leading-tight font-bold">
                  {selectedBlock.reason}
                </p>
                <p className="mt-2 text-[15px]">
                  {dayLong(selectedBlock.date)}
                </p>
                <p className="text-[15px] tabular-nums text-ink-soft">
                  {selectedBlock.from}–{selectedBlock.to}
                </p>
                {selectedBlock.date < today ? (
                  <p className="mt-4 text-sm text-muted">
                    To wydarzenie już się odbyło.
                  </p>
                ) : confirmUnblock ? (
                  <div className="mt-5 rounded-[var(--radius-control)] border border-danger/25 bg-danger-bg/60 p-4">
                    <p className="text-sm text-ink-soft">
                      Godziny wrócą do rezerwacji. Rezerwacje odwołane przy
                      blokadzie nie wrócą.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        className="btn btn-danger h-10"
                        onClick={() => unblock(selectedBlock)}
                        disabled={busyAction}
                      >
                        {busyAction ? "Odblokowuję…" : "Tak, odblokuj"}
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet h-10"
                        onClick={() => setConfirmUnblock(false)}
                      >
                        Nie
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary h-11 flex-1"
                      onClick={() => setConfirmUnblock(true)}
                    >
                      <Icon name="unlock" size={16} />
                      Odblokuj termin
                    </button>
                    <button
                      type="button"
                      className="btn btn-quiet h-11"
                      onClick={() => setSelectedBlockId(null)}
                    >
                      Zamknij
                    </button>
                  </div>
                )}
              </div>
            ) : selection ? (
              <form onSubmit={submit} className="p-5">
                <p className="text-sm text-muted">Nowa blokada</p>
                <p className="mt-1 text-[17px] font-semibold">
                  {dayLong(selection.date)}
                </p>
                <p className="text-[34px] leading-tight font-bold tracking-tight tabular-nums">
                  {selection.from}–{selection.to}
                </p>
                <p className="text-sm text-muted">
                  {selection.anchor
                    ? "Kliknij w planie godzinę końca albo zablokuj tę jedną godzinę."
                    : `${hoursCount} ${plural(hoursCount, "godzina", "godziny", "godzin")}`}
                </p>

                <div aria-live="polite" className="mt-4 text-sm">
                  {blocked ? (
                    <p className="flex items-start gap-2 text-ink-soft">
                      <Icon
                        name="school"
                        size={16}
                        className="mt-0.5 shrink-0 text-board"
                      />
                      Ten czas jest już zajęty przez szkołę.
                    </p>
                  ) : previewList && previewList.length > 0 ? (
                    <div className="rounded-[var(--radius-control)] bg-warn-bg px-3 py-2.5 text-warn">
                      <p className="flex items-start gap-2 font-semibold">
                        <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                        Ta blokada odwoła {previewList.length}{" "}
                        {plural(previewList.length, "rezerwację", "rezerwacje", "rezerwacji")}:
                      </p>
                      <ul className="mt-1.5 ml-6 flex flex-col gap-0.5 text-ink-soft">
                        {previewList.map((r) => (
                          <li key={r.id} className="flex gap-3">
                            <span className="min-w-0 flex-1 truncate">{r.userName}</span>
                            <span className="tabular-nums">
                              {r.from}–{r.to}
                            </span>
                            <span className="w-14 text-right tabular-nums">{r.price} zł</span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 ml-6 text-ink-soft">Mieszkańcy dostaną zwrot, a ich kody przestaną działać.</p>
                    </div>
                  ) : previewList ? (
                    <p className="flex items-start gap-2 text-ok">
                      <Icon name="check" size={16} className="mt-0.5 shrink-0" />
                      Nikt nie ma rezerwacji w tym czasie.
                    </p>
                  ) : busy && busy.length > 0 ? (
                    <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-warn-bg px-3 py-2.5 text-warn">
                      <Icon
                        name="alert"
                        size={16}
                        className="mt-0.5 shrink-0"
                      />
                      <span>
                        Rezerwacje w godzinach{" "}
                        <span className="font-semibold tabular-nums">
                          {busy.map((b) => `${b.from}–${b.to}`).join(", ")}
                        </span>{" "}
                        zostaną odwołane, a mieszkańcy dostaną zwrot.
                      </span>
                    </p>
                  ) : busy ? (
                    <p className="flex items-start gap-2 text-ok">
                      <Icon
                        name="check"
                        size={16}
                        className="mt-0.5 shrink-0"
                      />
                      Nikt nie ma rezerwacji w tym czasie.
                    </p>
                  ) : null}
                </div>

                <label
                  htmlFor="powod"
                  className="mt-5 block text-sm font-medium"
                >
                  Powód
                </label>
                <input
                  id="powod"
                  className="field mt-1.5 h-11 w-full text-[15px]"
                  value={reason}
                  maxLength={60}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="np. Dzień otwarty"
                />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={reason === r}
                      onClick={() => setReason(r)}
                      className={
                        "min-h-9 rounded-full border px-3 text-[13px] transition-colors " +
                        (reason === r
                          ? "border-board bg-board text-white"
                          : "border-line bg-surface text-ink-soft hover:border-board-line hover:bg-board-bg")
                      }
                    >
                      {r}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  className="btn btn-board mt-6 h-12 w-full text-[15px]"
                  disabled={blocked || busyAction || !byDay}
                >
                  {busyAction
                    ? "Zapisuję…"
                    : (previewList ? previewList.length > 0 : busy && busy.length > 0)
                      ? "Zablokuj i odwołaj rezerwacje"
                      : "Zablokuj termin"}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet mt-2 w-full"
                  onClick={() => setSelection(null)}
                >
                  Wyczyść zaznaczenie
                </button>
              </form>
            ) : (
              <div className="p-5">
                <p className="text-[17px] font-semibold">
                  Zamknij obiekt na wydarzenie
                </p>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Zaznacz godziny w planie. Szkoła ma pierwszeństwo: rezerwacje
                  mieszkańców w tym czasie zostaną odwołane, a zamek nie wpuści
                  nikogo poza obsługą, także bez zasięgu.
                </p>
                <p className="mt-3 text-sm leading-6 text-muted">
                  Żeby odblokować termin, kliknij wydarzenie w planie.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-5">
            <MonthCalendar
              year={month.year}
              month={month.month}
              today={today}
              weekStart={weekStart}
              events={new Set((events ?? []).map((b) => b.date!))}
              booked={monthBooked?.key === monthKey ? monthBooked.booked : null}
              onMonth={(delta) =>
                setMonth((m) => {
                  const d = new Date(m.year, m.month + delta, 1);
                  return { year: d.getFullYear(), month: d.getMonth() };
                })
              }
              onSelect={(d) => showWeek(weekStartOf(d), d)}
            />
          </div>

          <div className="rounded-[var(--radius-panel)] border border-line bg-surface">
            <h2 className="px-5 pt-4 pb-2 text-[15px] font-semibold">
              Najbliższe wydarzenia
            </h2>
            {events === null ? (
              <div className="px-5 pb-4" aria-hidden>
                <div className="h-10 animate-pulse rounded bg-subtle" />
              </div>
            ) : events.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">
                Brak. Zaznacz godziny w planie, żeby dodać pierwsze.
              </p>
            ) : (
              <ul className="pb-2">
                {events.slice(0, 6).map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => pickBlock(b)}
                      aria-pressed={b.id === selectedBlockId}
                      className={
                        "flex w-full items-baseline gap-3 px-5 py-2.5 text-left text-sm transition-colors " +
                        (b.id === selectedBlockId
                          ? "bg-board-bg"
                          : "hover:bg-subtle")
                      }
                    >
                      <span className="w-14 shrink-0 font-semibold tabular-nums">
                        {fmt(b.date!, { day: "numeric", month: "2-digit" })}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {b.reason}
                      </span>
                      <span className="shrink-0 text-muted tabular-nums">
                        {b.from}–{b.to}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-[var(--radius-panel)] border border-line bg-surface">
            <h2 className="px-5 pt-4 pb-2 text-[15px] font-semibold">
              Odwołane rezerwacje
            </h2>
            {cancelledRows === null ? (
              <div className="px-5 pb-4" aria-hidden>
                <div className="h-10 animate-pulse rounded bg-subtle" />
              </div>
            ) : cancelledRows.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted">
                Żadna blokada nie odwołała jeszcze rezerwacji w tym obiekcie.
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {cancelledRows.slice(0, 8).map((c) => (
                  <li key={c.id} className="px-5 py-2.5 text-sm">
                    <div className="flex items-baseline gap-3">
                      <span className="w-14 shrink-0 font-semibold tabular-nums">
                        {fmt(c.date, { day: "numeric", month: "2-digit" })}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{c.userName}</span>
                      <span className="shrink-0 text-muted tabular-nums">
                        {c.from}–{c.to}
                      </span>
                    </div>
                    <p className="ml-[4.25rem] text-[13px] text-muted">Zwrot {c.price} zł</p>
                  </li>
                ))}
              </ul>
            )}
            {cancelledRows && cancelledRows.length > 8 && (
              <p className="px-5 py-3 text-[13px] text-muted">
                I {cancelledRows.length - 8} starszych.
              </p>
            )}
          </div>
        </aside>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-[1240px] px-5 py-5 text-[13px] text-muted sm:px-8">
          LubSport, system rezerwacji szkolnych obiektów sportowych. Zmiany
          planu trafiają do zamków przy najbliższej synchronizacji.
        </div>
      </footer>
    </div>
  );
}
