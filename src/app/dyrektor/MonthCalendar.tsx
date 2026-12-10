"use client";
// Mały kalendarz miesiąca: skok do dowolnego tygodnia. Pokazuje wydarzenia szkoły i dni z rezerwacjami.
import { Icon } from "@/components/ui/Icon";
import { monthGrid } from "@/lib/director";

const WEEKDAYS = ["Pn", "Wt", "Śr", "Cz", "Pt", "Sb", "Nd"];
const WEEKDAYS_LONG = [
  "poniedziałek",
  "wtorek",
  "środa",
  "czwartek",
  "piątek",
  "sobota",
  "niedziela",
];

function monthTitle(year: number, month: number): string {
  const s = new Date(year, month, 1).toLocaleDateString("pl-PL", {
    month: "long",
    year: "numeric",
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function MonthCalendar({
  year,
  month,
  today,
  weekStart,
  events,
  booked,
  onMonth,
  onSelect,
}: {
  year: number;
  month: number;
  today: string;
  /** Poniedziałek tygodnia widocznego w planie: ten wiersz jest podświetlony. */
  weekStart: string;
  events: Set<string>;
  booked: Record<string, number> | null;
  onMonth: (delta: number) => void;
  onSelect: (date: string) => void;
}) {
  const weeks = monthGrid(year, month);
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const isCurrentMonth = today.startsWith(prefix);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold" aria-live="polite">
          {monthTitle(year, month)}
        </h2>
        <div className="flex">
          <button
            type="button"
            className="btn btn-quiet size-9 px-0"
            onClick={() => onMonth(-1)}
            disabled={isCurrentMonth}
            aria-label="Poprzedni miesiąc"
          >
            <Icon name="chevronLeft" size={18} />
          </button>
          <button
            type="button"
            className="btn btn-quiet size-9 px-0"
            onClick={() => onMonth(1)}
            aria-label="Następny miesiąc"
          >
            <Icon name="chevronRight" size={18} />
          </button>
        </div>
      </div>

      <table className="mt-3 w-full table-fixed border-collapse text-center">
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th
                key={d}
                scope="col"
                abbr={WEEKDAYS_LONG[i]}
                className="pb-1.5 text-[12px] font-normal text-muted"
              >
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => {
            const shown = week[0] === weekStart;
            return (
              <tr key={week[0]}>
                {week.map((date, i) => {
                  const inMonth = date.startsWith(prefix);
                  const past = date < today;
                  const event = events.has(date);
                  const hours = booked?.[date] ?? 0;
                  const label = [
                    new Date(date + "T12:00").toLocaleDateString("pl-PL", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    }),
                    event ? "wydarzenie szkolne" : null,
                    hours > 0 && !past ? `rezerwacje: ${hours} h` : null,
                  ]
                    .filter(Boolean)
                    .join(", ");
                  return (
                    <td key={date} className="p-0">
                      <button
                        type="button"
                        disabled={past && date < weekStart}
                        onClick={() => onSelect(date)}
                        aria-label={label}
                        aria-current={date === today ? "date" : undefined}
                        className={
                          "relative flex h-10 w-full flex-col items-center justify-center text-[14px] tabular-nums transition-colors " +
                          (shown ? "bg-board-bg " : "hover:bg-subtle ") +
                          (shown && i === 0 ? "rounded-l-[6px] " : "") +
                          (shown && i === 6 ? "rounded-r-[6px] " : "") +
                          (!inMonth || past ? "text-line-strong" : "text-ink")
                        }
                      >
                        <span
                          className={
                            date === today
                              ? "grid size-7 place-items-center rounded-full bg-board font-semibold text-white"
                              : ""
                          }
                        >
                          {Number(date.slice(8))}
                        </span>
                        {(event || (hours > 0 && !past)) && (
                          <span
                            className="absolute bottom-0.5 flex gap-0.5"
                            aria-hidden
                          >
                            {event && (
                              <span className="size-1.5 rounded-[1px] bg-board" />
                            )}
                            {hours > 0 && !past && (
                              <span className="size-1.5 rounded-full bg-warn" />
                            )}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
