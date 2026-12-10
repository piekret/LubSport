// Treść maili do mieszkańca: czyste funkcje (bez wysyłki i bazy), żeby dało się je testować. Właściciel: A.
// Wysyła je trasa przez sendMail z mail.ts. Importy względne, bo Vitest nie rozwiązuje aliasu `@/`.
import { escapeHtml, layout, type Mail } from "./mail";
import { parseDate, type DatedRange } from "./slots";

export type MailContent = Omit<Mail, "to" | "html"> & { html: string };

/** "2026-12-15" → "wtorek, 15 grudnia" */
const day = (date: string) =>
  parseDate(date).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });

/** "338848" → "338 848", jak na bilecie. */
const spaced = (pin: string) => `${pin.slice(0, 3)} ${pin.slice(3)}`;

const when = (r: DatedRange) => `${day(r.date)}, ${r.from}–${r.to}`;

const FOOTER_TEXT = "LubSport · obiekty sportowe szkół w Lublinie";

/** Po opłaceniu zamówienia: każdy termin z własnym PIN-em, godziny i zamki, które kod otwiera. */
export function paidOrderMail(p: {
  facilityName: string;
  locks: string[];
  items: (DatedRange & { pin: string })[];
}): MailContent {
  const many = p.items.length > 1;
  const subject = `Opłacono: ${p.facilityName}, ${many ? "kody wejścia" : `kod ${spaced(p.items[0].pin)}`}`;

  const text = [
    "Cześć!",
    "",
    `Zamówienie na ${p.facilityName} jest opłacone. ${many ? "Kody wejścia:" : "Kod wejścia:"}`,
    "",
    ...p.items.map((r) => `${when(r)}: ${spaced(r.pin)}`),
    "",
    `Kod otwiera: ${p.locks.join(", ")}.`,
    "Wpisz go na klawiaturze zamka i zatwierdź OK. Działa tylko w swoim terminie, także gdy zamek nie ma zasięgu.",
    "",
    FOOTER_TEXT,
  ].join("\n");

  const rows = p.items
    .map(
      (r) => `<tr>
    <td style="padding:8px 0;font-size:14px;color:#5b6168">${escapeHtml(when(r))}</td>
    <td style="padding:8px 0 8px 16px;font-size:24px;font-weight:700;letter-spacing:3px;font-family:ui-monospace,Menlo,monospace;text-align:right">${spaced(r.pin)}</td>
  </tr>`,
    )
    .join("\n  ");
  const html = layout(`<p style="font-size:15px;margin:0 0 12px">Zamówienie na <strong>${escapeHtml(p.facilityName)}</strong> jest opłacone.</p>
  <table style="width:100%;border-collapse:collapse;margin:0 0 16px">
  ${rows}
  </table>
  <p style="font-size:14px;margin:0 0 8px">Kod otwiera: ${p.locks.map(escapeHtml).join(", ")}.</p>
  <p style="font-size:13px;color:#5b6168;margin:0">Wpisz go na klawiaturze zamka i zatwierdź OK. Działa tylko w swoim terminie, także gdy zamek nie ma zasięgu.</p>`);

  return { subject, text, html };
}

/** S3: szkoła zajęła termin, rezerwacja odwołana, kod unieważniony. */
export function cancelledBySchoolMail(p: {
  facilityName: string;
  reason: string;
  /** `refund`: ile zł wraca za termin (szkoła zwraca całą cenę). */
  items: (DatedRange & { refund: number })[];
}): MailContent {
  const many = p.items.length > 1;
  const total = p.items.reduce((sum, r) => sum + r.refund, 0);
  const line = (r: DatedRange & { refund: number }) => `${when(r)} (zwrot ${r.refund} zł)`;
  const money = `Zwracamy całe ${total} zł.`;
  const subject = many
    ? "Szkoła zajęła terminy, rezerwacje odwołane"
    : "Szkoła zajęła termin, rezerwacja odwołana";

  const text = [
    "Cześć!",
    "",
    `Szkoła potrzebuje obiektu ${p.facilityName} (${p.reason}), więc ${many ? "odwołaliśmy Twoje rezerwacje" : "odwołaliśmy Twoją rezerwację"}:`,
    "",
    ...p.items.map(line),
    "",
    `${money} Kod wejścia jest unieważniony. Możesz wybrać inny termin w aplikacji.`,
    "",
    FOOTER_TEXT,
  ].join("\n");

  const html = layout(`<p style="font-size:15px;margin:0 0 12px">Szkoła potrzebuje obiektu <strong>${escapeHtml(p.facilityName)}</strong> (${escapeHtml(p.reason)}), więc ${many ? "odwołaliśmy Twoje rezerwacje" : "odwołaliśmy Twoją rezerwację"}:</p>
  <ul style="font-size:14px;margin:0 0 16px;padding-left:20px">${p.items.map((r) => `<li>${escapeHtml(line(r))}</li>`).join("")}</ul>
  <p style="font-size:15px;font-weight:700;margin:0 0 8px">${money}</p>
  <p style="font-size:14px;margin:0 0 8px">Kod wejścia jest unieważniony.</p>
  <p style="font-size:13px;color:#5b6168;margin:0">Możesz wybrać inny termin w aplikacji.</p>`);

  return { subject, text, html };
}

/** Mieszkaniec sam odwołał rezerwację: potwierdzenie z kwotą zwrotu (src/lib/refund.ts). */
export function cancelledByResidentMail(p: {
  facilityName: string;
  item: DatedRange;
  price: number;
  refund: number;
}): MailContent {
  const fee = p.price - p.refund;
  const money =
    fee === 0 ? `Zwracamy całe ${p.refund} zł.` : `Zwracamy ${p.refund} zł z ${p.price} zł (opłata za późne odwołanie: ${fee} zł).`;
  const subject = `Odwołano: ${p.facilityName}, ${when(p.item)}`;

  const text = [
    "Cześć!",
    "",
    `Odwołałeś rezerwację: ${p.facilityName}, ${when(p.item)}.`,
    money,
    "",
    "Kod wejścia jest unieważniony. Zamek odrzuci go po najbliższej synchronizacji.",
    "",
    FOOTER_TEXT,
  ].join("\n");

  const html = layout(`<p style="font-size:15px;margin:0 0 12px">Odwołałeś rezerwację: <strong>${escapeHtml(p.facilityName)}</strong>, ${escapeHtml(when(p.item))}.</p>
  <p style="font-size:15px;margin:0 0 16px">${escapeHtml(money)}</p>
  <p style="font-size:13px;color:#5b6168;margin:0">Kod wejścia jest unieważniony. Zamek odrzuci go po najbliższej synchronizacji.</p>`);

  return { subject, text, html };
}
