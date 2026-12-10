// Maile do mieszkańców po zdarzeniach w systemie. Tylko serwer. Właściciel: A.
// Woływać w `after()` z next/server: mail wychodzi po wysłaniu odpowiedzi i nigdy nie psuje płatności ani blokady.
// Każdy błąd (baza, Resend, sieć) jest łapany i trafia do logu.
import { db } from "./db";
import { sendMail } from "./mail";
import { cancelledByResidentMail, cancelledBySchoolMail, paidOrderMail } from "./mail-content";
import { RES } from "./status";

/** Po opłaceniu zamówienia: mail z PIN-ami, godzinami i zamkami. Tylko gdy rezerwacje mają konto. */
export async function notifyPaidOrder(orderId: string): Promise<void> {
  try {
    const items = await db.reservation.findMany({
      where: { orderId, status: RES.OPLACONA, accountId: { not: null } },
      orderBy: [{ date: "asc" }, { from: "asc" }],
      include: {
        account: { select: { email: true } },
        facility: { select: { name: true, locks: { select: { name: true }, orderBy: { id: "asc" } } } },
      },
    });
    const first = items[0];
    if (!first?.account) return;

    await sendMail({
      to: first.account.email,
      ...paidOrderMail({
        facilityName: first.facility.name,
        locks: first.facility.locks.map((l) => l.name),
        items: items.filter((r) => r.pin).map((r) => ({ date: r.date, from: r.from, to: r.to, pin: r.pin! })),
      }),
    });
  } catch (e) {
    console.error(`[mail] Nie wysłano maila po płatności zamówienia ${orderId}:`, e);
  }
}

/** S3: blokada szkoły odwołała opłacone rezerwacje. Jeden mail na konto. */
export async function notifyCancelledBySchool(p: {
  facilityName: string;
  reason: string;
  recipients: { accountId: number; items: { date: string; from: string; to: string; refund: number }[] }[];
}): Promise<void> {
  if (p.recipients.length === 0) return;
  try {
    const accounts = await db.account.findMany({
      where: { id: { in: p.recipients.map((r) => r.accountId) } },
      select: { id: true, email: true },
    });
    const emailOf = new Map(accounts.map((a) => [a.id, a.email]));

    // Każdy mail osobno: błąd jednego adresu nie zatrzymuje pozostałych.
    const results = await Promise.allSettled(
      p.recipients.map((r) => {
        const to = emailOf.get(r.accountId);
        if (!to) return Promise.resolve();
        return sendMail({ to, ...cancelledBySchoolMail({ facilityName: p.facilityName, reason: p.reason, items: r.items }) });
      }),
    );
    for (const r of results) {
      if (r.status === "rejected") console.error("[mail] Nie wysłano maila o odwołaniu rezerwacji:", r.reason);
    }
  } catch (e) {
    console.error("[mail] Nie wysłano maili o odwołaniu rezerwacji:", e);
  }
}

/** Mieszkaniec odwołał rezerwację: potwierdzenie z kwotą zwrotu. */
export async function notifyCancelledByResident(reservationId: number): Promise<void> {
  try {
    const r = await db.reservation.findUnique({
      where: { id: reservationId },
      include: { account: { select: { email: true } }, facility: { select: { name: true } } },
    });
    if (!r?.account || r.refund == null) return;
    await sendMail({
      to: r.account.email,
      ...cancelledByResidentMail({
        facilityName: r.facility.name,
        item: { date: r.date, from: r.from, to: r.to },
        price: r.price,
        refund: r.refund,
      }),
    });
  } catch (e) {
    console.error(`[mail] Nie wysłano potwierdzenia odwołania rezerwacji ${reservationId}:`, e);
  }
}
