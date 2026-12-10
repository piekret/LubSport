"use client";
// Godziny wybranego dnia: stan każdej godziny i zaznaczanie zakresu blokady (klik początku, klik końca).
import { Icon } from "@/components/ui/Icon";
import type { Slot } from "@/lib/slots";

export default function DayHours({
  slots,
  range,
  schoolLabel,
  isPastHour,
  onPick,
}: {
  slots: Slot[] | null;
  range: { from: string; to: string } | null;
  /** Co zajmuje godzinę szkoły: „Lekcje”, „Dzień otwarty”… */
  schoolLabel: (slot: Slot) => string;
  isPastHour: (hour: string) => boolean;
  onPick: (hour: string) => void;
}) {
  if (!slots) {
    return (
      <div className="space-y-1.5" aria-hidden>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-11 animate-pulse rounded-[var(--radius-control)] bg-subtle" />
        ))}
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-control)] border border-line">
      {slots.map((s) => {
        const chosen = !!range && s.from >= range.from && s.to <= range.to;
        const past = isPastHour(s.from);
        const state =
          s.state === "zajety"
            ? { text: "Rezerwacja", icon: "user" as const, className: "text-warn" }
            : s.state === "szkola"
              ? { text: schoolLabel(s), icon: "school" as const, className: "text-civic" }
              : { text: "Wolne", icon: null, className: "text-muted" };
        return (
          <li key={s.from}>
            <button
              type="button"
              disabled={past}
              aria-pressed={chosen}
              onClick={() => onPick(s.from)}
              className={
                "flex h-11 w-full items-center gap-4 border-l-4 pr-4 pl-3 text-left text-sm transition-colors " +
                (chosen
                  ? "border-l-civic bg-civic-bg"
                  : past
                    ? "border-l-transparent bg-subtle text-line-strong"
                    : "border-l-transparent hover:bg-subtle")
              }
            >
              <span className={"w-28 font-mono " + (past ? "" : "text-ink")}>
                {s.from}–{s.to}
              </span>
              {!past && (
                <span className={"flex min-w-0 flex-1 items-center gap-2 " + state.className}>
                  {state.icon && <Icon name={state.icon} size={15} className="shrink-0" />}
                  <span className="truncate">{state.text}</span>
                </span>
              )}
              {chosen && <Icon name="check" size={16} className="ml-auto shrink-0 text-civic" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
