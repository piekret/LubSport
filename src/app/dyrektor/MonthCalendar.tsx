"use client";
// Kalendarz miesiąca do wyboru dnia blokady. Pokazuje wydarzenia szkoły i dni z rezerwacjami mieszkańców.
import { Icon } from "@/components/ui/Icon";
import { monthGrid } from "@/lib/director";

const WEEKDAYS = ["Pn", "Wt", "Śr", "Cz", "Pt", "Sb", "Nd"];
const WEEKDAYS_LONG = ["poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota", "niedziela"];

function monthTitle(year: number, month: number): string {
  const s = new Date(year, month, 1).toLocaleDateString("pl-PL", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function MonthCalendar({
  year,
  month,
  today,
  selected,
  events,
  booked,
  onMonth,
  onSelect,
}: {
  year: number;
  month: number;
  today: string;
  selected: string;
  events: Map<string, string>;
  /** Godziny zarezerwowane przez mieszkańców w danym dniu; null, dopóki dane się ładują. */
  booked: Record<string, number> | null;
  onMonth: (delta: number) => void;
  onSelect: (date: string) => void;
}) {
  const weeks = monthGrid(year, month);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const isCurrentMonth = today.startsWith(monthPrefix);

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold" aria-live="polite">
          {monthTitle(year, month)}
        </h3>
        <div className="flex gap-1">
          <button
            type="button"
            className="btn btn-secondary size-10 px-0"
            onClick={() => onMonth(-1)}
            disabled={isCurrentMonth}
            aria-label="Poprzedni miesiąc"
          >
            <Icon name="chevronLeft" size={18} />
          </button>
          <button type="button" className="btn btn-secondary size-10 px-0" onClick={() => onMonth(1)} aria-label="Następny miesiąc">
            <Icon name="chevronRight" size={18} />
          </button>
        </div>
      </div>

      <table className="mt-5 w-full table-fixed border-separate border-spacing-1">
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th key={d} scope="col" abbr={WEEKDAYS_LONG[i]} className="pb-2 text-center text-[13px] font-medium text-muted">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((date) => {
                const inMonth = date.startsWith(monthPrefix);
                const past = date < today;
                const event = events.get(date);
                const hours = booked?.[date] ?? 0;
                const isSelected = date === selected;
                const day = Number(date.slice(8));
                if (!inMonth) {
                  return (
                    <td key={date} className="h-14 text-center align-top text-sm text-line-strong sm:h-[4.5rem]">
                      <span className="inline-block pt-2">{day}</span>
                    </td>
                  );
                }
                const label = [
                  new Date(date + "T12:00").toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" }),
                  event ? `wydarzenie szkolne: ${event}` : null,
                  hours > 0 ? `zarezerwowane godziny: ${hours}` : null,
                  date === today ? "dziś" : null,
                ]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <td key={date} className="h-14 p-0 sm:h-[4.5rem]">
                    <button
                      type="button"
                      disabled={past}
                      aria-pressed={isSelected}
                      aria-label={label}
                      onClick={() => onSelect(date)}
                      className={
                        "flex size-full flex-col items-start justify-between rounded-[var(--radius-control)] border p-1.5 text-left transition-colors sm:p-2 " +
                        (isSelected
                          ? "border-civic bg-civic text-white"
                          : past
                            ? "border-transparent text-line-strong"
                            : "border-line bg-surface hover:border-civic-line hover:bg-civic-bg") +
                        (date === today && !isSelected ? " ring-2 ring-civic-line ring-inset" : "")
                      }
                    >
                      <span className="text-sm font-semibold sm:text-[15px]">{day}</span>
                      <span className="flex w-full items-center gap-1">
                        {event && (
                          <span
                            className={"size-2 shrink-0 rounded-[2px] " + (isSelected ? "bg-white" : "bg-civic")}
                            aria-hidden
                          />
                        )}
                        {hours > 0 && !past && (
                          <span
                            className={
                              "flex items-center gap-1 text-[11px] font-semibold " + (isSelected ? "text-white" : "text-warn")
                            }
                            aria-hidden
                          >
                            <span className={"size-2 rounded-full " + (isSelected ? "bg-white" : "bg-warn")} />
                            <span className="hidden sm:inline">{hours} h</span>
                          </span>
                        )}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
        <li className="flex items-center gap-2">
          <span className="size-2.5 rounded-[2px] bg-civic" aria-hidden />
          Wydarzenie szkolne
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-warn" aria-hidden />
          Rezerwacje mieszkańców
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-[3px] ring-2 ring-civic-line ring-inset" aria-hidden />
          Dziś
        </li>
      </ul>
    </div>
  );
}
