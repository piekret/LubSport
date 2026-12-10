"use client";
// Tydzień obiektu jako plan lekcji: godziny w dół, dni w poprzek.
// Lekcje są zakreskowane, wydarzenia szkolne zamalowane, rezerwacje mieszkańców obrysowane.
// Godziny zaznacza się kliknięciem (początek, potem koniec); wydarzenie klika się, żeby je odblokować.
import { dayRuns, type Block, type Run } from "@/lib/director";
import { toMin } from "@/lib/codes";
import type { Slot } from "@/lib/slots";

const FIRST_HOUR = 6;
const HOURS = 16; // 06:00–22:00
const ROW = 44; // px, wysokość godziny
const WEEKDAYS = ["Pn", "Wt", "Śr", "Cz", "Pt", "Sb", "Nd"];

export interface Selection {
  date: string;
  from: string;
  to: string;
  anchor: string | null;
}

function dayName(date: string) {
  return new Date(date + "T12:00").toLocaleDateString("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function RunBox({
  run,
  selected,
  onPickBlock,
}: {
  run: Run;
  selected: boolean;
  onPickBlock: (b: Block) => void;
}) {
  const place = {
    gridRow: `${run.start + 1} / span ${run.length}`,
    gridColumn: 1,
  };
  const time = (
    <span className="block truncate text-[12px] leading-4 whitespace-nowrap tabular-nums opacity-80">
      {run.from}–{run.to}
    </span>
  );
  if (run.kind === "wydarzenie" && run.block) {
    const b = run.block;
    return (
      <button
        type="button"
        style={place}
        onClick={() => onPickBlock(b)}
        aria-pressed={selected}
        aria-label={`Wydarzenie: ${run.label}, ${run.from}–${run.to}. Pokaż szczegóły i odblokuj`}
        className={
          "relative z-10 m-[3px] overflow-hidden rounded-[5px] bg-board px-2 py-1.5 text-left text-white transition-shadow " +
          (selected
            ? "ring-2 ring-warn ring-offset-2 ring-offset-surface"
            : "hover:bg-board-strong")
        }
      >
        <span className="block truncate text-[13px] leading-4 font-semibold">
          {run.label}
        </span>
        {run.length > 1 && time}
      </button>
    );
  }
  if (run.kind === "lekcje") {
    return (
      <div
        style={place}
        aria-hidden
        className="hatch pointer-events-none relative z-10 m-[3px] overflow-hidden rounded-[5px] border border-line px-2 py-1.5 text-ink-soft"
      >
        <span className="inline-block truncate rounded-[3px] bg-surface/90 px-1 text-[13px] leading-4 font-medium">
          {run.label}
        </span>
      </div>
    );
  }
  return (
    <div
      style={place}
      aria-hidden
      className="pointer-events-none relative z-10 m-[3px] overflow-hidden rounded-[5px] border border-warn/40 border-l-[3px] border-l-warn bg-warn-bg px-2 py-1.5 text-warn"
    >
      <span className="block truncate text-[13px] leading-4 font-semibold">
        {run.label}
      </span>
      {run.length > 1 && time}
    </div>
  );
}

export default function Timetable({
  days,
  slotsByDay,
  blocks,
  today,
  nowMin,
  selection,
  selectedBlockId,
  activeDay,
  onActiveDay,
  onPickHour,
  onPickBlock,
}: {
  days: string[];
  slotsByDay: Record<string, Slot[]> | null;
  blocks: Block[] | null;
  today: string;
  nowMin: number;
  selection: Selection | null;
  selectedBlockId: number | null;
  activeDay: string;
  onActiveDay: (date: string) => void;
  onPickHour: (date: string, hour: string) => void;
  onPickBlock: (b: Block) => void;
}) {
  const hours = Array.from(
    { length: HOURS },
    (_, i) => `${String(FIRST_HOUR + i).padStart(2, "0")}:00`,
  );
  const nowTop = ((nowMin - FIRST_HOUR * 60) / 60) * ROW;

  return (
    <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
      {/* Telefon: jeden dzień naraz */}
      <div
        role="tablist"
        aria-label="Dzień tygodnia"
        className="grid grid-cols-7 border-b border-line md:hidden"
      >
        {days.map((d, i) => {
          const active = d === activeDay;
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onActiveDay(d)}
              className={
                "flex flex-col items-center gap-0.5 border-b-[3px] py-2.5 " +
                (active
                  ? "border-board text-board"
                  : "border-transparent text-muted")
              }
            >
              <span className="text-[12px]">{WEEKDAYS[i]}</span>
              <span
                className={
                  "text-[17px] font-semibold tabular-nums " +
                  (d === today ? "text-board" : active ? "" : "text-ink")
                }
              >
                {Number(d.slice(8))}
              </span>
            </button>
          );
        })}
      </div>

      {/* Komputer: nagłówek dni */}
      <div className="hidden grid-cols-[3.75rem_repeat(7,minmax(0,1fr))] border-b border-line md:grid">
        <div />
        {days.map((d, i) => (
          <div key={d} className="border-l border-line-strong/60 px-2.5 py-3">
            <span className="block text-[13px] text-muted">{WEEKDAYS[i]}</span>
            <span
              className={
                "mt-0.5 inline-flex items-baseline gap-1.5 text-[20px] leading-6 font-semibold tabular-nums " +
                (d === today
                  ? "text-board"
                  : d < today
                    ? "text-line-strong"
                    : "")
              }
            >
              {Number(d.slice(8))}
              {d === today && (
                <span className="text-[12px] font-semibold">dziś</span>
              )}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[3.75rem_minmax(0,1fr)] md:grid-cols-[3.75rem_repeat(7,minmax(0,1fr))]">
        {/* Godziny */}
        <div
          className="grid"
          style={{ gridTemplateRows: `repeat(${HOURS}, ${ROW}px)` }}
          aria-hidden
        >
          {hours.map((h) => (
            <div
              key={h}
              className="border-t border-line-strong/60 pt-1 pr-2 text-right text-[12px] font-medium text-ink-soft tabular-nums first:border-t-0"
            >
              {h}
            </div>
          ))}
        </div>

        {days.map((d) => {
          const slots = slotsByDay?.[d] ?? null;
          const runs = slots && blocks ? dayRuns(slots, blocks, d) : [];
          const sel = selection && selection.date === d ? selection : null;
          const selStart = sel ? (toMin(sel.from) - FIRST_HOUR * 60) / 60 : 0;
          const selLen = sel ? (toMin(sel.to) - toMin(sel.from)) / 60 : 0;
          return (
            <div
              key={d}
              role="group"
              aria-label={dayName(d)}
              className={
                "relative border-l border-line-strong/60 " +
                (d === activeDay ? "grid" : "hidden md:grid") +
                (d === today ? " bg-board-bg/35" : "")
              }
              style={{ gridTemplateRows: `repeat(${HOURS}, ${ROW}px)` }}
            >
              {hours.map((h, i) => {
                const slot = slots?.[i];
                const past =
                  d < today || (d === today && toMin(h) + 60 <= nowMin);
                const state =
                  slot?.state === "zajety"
                    ? "rezerwacja"
                    : slot?.state === "szkola"
                      ? "zajęte"
                      : "wolne";
                return (
                  <button
                    key={h}
                    type="button"
                    disabled={past || !slot}
                    onClick={() => onPickHour(d, h)}
                    style={{ gridRow: i + 1, gridColumn: 1 }}
                    aria-label={`${dayName(d)}, ${h}, ${past ? "minęło" : state}`}
                    className={
                      "group relative border-t border-line-strong/60 text-left transition-colors first:border-t-0 " +
                      (past
                        ? "bg-subtle"
                        : (i % 2 ? "bg-subtle/40 " : "") +
                          "hover:bg-board-bg hover:shadow-[inset_0_0_0_2px_var(--color-board)] focus-visible:z-30 focus-visible:bg-board-bg")
                    }
                  >
                    {!past && (
                      <span className="pointer-events-none absolute inset-y-0 left-2 hidden items-center gap-1 text-[12px] font-semibold text-board tabular-nums group-hover:flex group-focus-visible:flex">
                        + {h}
                      </span>
                    )}
                  </button>
                );
              })}

              {runs.map((r) => (
                <RunBox
                  key={r.kind + r.start}
                  run={r}
                  selected={!!r.block && r.block.id === selectedBlockId}
                  onPickBlock={onPickBlock}
                />
              ))}

              {sel && (
                <div
                  aria-hidden
                  style={{
                    gridRow: `${selStart + 1} / span ${selLen}`,
                    gridColumn: 1,
                  }}
                  className={
                    "anim-rise pointer-events-none relative z-20 m-[2px] flex items-end justify-end rounded-[6px] border-2 border-board bg-board-bg/80 p-1.5 " +
                    (sel.anchor ? "border-dashed" : "")
                  }
                >
                  <span className="rounded-[3px] bg-board px-1.5 py-0.5 text-[12px] font-semibold whitespace-nowrap text-white tabular-nums">
                    {sel.from}–{sel.to}
                  </span>
                </div>
              )}

              {d === today && nowTop > 0 && nowTop < HOURS * ROW && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-20"
                  style={{ top: nowTop }}
                >
                  <div className="relative h-0.5 bg-warn">
                    <span className="absolute -top-[3px] -left-[4px] size-2 rounded-full bg-warn" />
                  </div>
                </div>
              )}

              {!slots && (
                <div
                  className="absolute inset-0 z-30 animate-pulse bg-subtle/60"
                  aria-hidden
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
