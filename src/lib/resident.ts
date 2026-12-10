// Pomocnicze funkcje ekranów mieszkańca (bez UI). Właściciel: C.
// Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { toDate, toMin } from "./codes";
import type { Slot } from "./slots";

/** Pierwsza wolna godzina, która jeszcze się nie zaczęła; null, gdy w podanych dniach nic nie ma. */
export function nextFree(slots: Slot[], now: Date): Slot | null {
  const today = toDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return (
    slots
      .filter(
        (s) =>
          s.state === "wolny" &&
          (s.date > today || (s.date === today && toMin(s.from) > nowMin)),
      )
      .sort(
        (a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from),
      )[0] ?? null
  );
}

/** „dziś, 17:00”, „jutro, 15:00”, „sobota 12.12, 09:00”. */
export function whenLabel(
  slot: Pick<Slot, "date" | "from">,
  now: Date,
): string {
  const today = toDate(now);
  const tomorrow = toDate(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  );
  if (slot.date === today) return `dziś, ${slot.from}`;
  if (slot.date === tomorrow) return `jutro, ${slot.from}`;
  const d = new Date(slot.date + "T12:00");
  const day = d.toLocaleDateString("pl-PL", { weekday: "long" });
  return `${day} ${d.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" })}, ${slot.from}`;
}
