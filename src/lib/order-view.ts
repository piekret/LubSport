// Zamówienie z kilku terminów: odczyt z bazy (tylko serwer). Logika bez bazy jest w orders.ts.
import { db } from "@/lib/db";
import { hasTicket, orderStatus } from "@/lib/orders";

/** Id zamówienia z adresu: 10 znaków [a-z0-9] albo null. */
export function parseOrderId(raw: string): string | null {
  return /^[a-z0-9]{10}$/.test(raw) ? raw : null;
}

/** Nowe id zamówienia: krótkie, do adresu /zamowienie/:id. */
export function newOrderId(): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
}

export interface OrderItemView {
  id: number;
  date: string;
  from: string;
  to: string;
  price: number;
  status: string;
  pin: string | null;
}

export interface OrderView {
  id: string;
  status: ReturnType<typeof orderStatus>;
  expiresAt: string;
  userName: string;
  total: number;
  facility: { id: string; name: string; type: string; school: string; locks: { id: string; name: string }[] };
  items: OrderItemView[];
}

/**
 * Zamówienie w kształcie dla strony /zamowienie/:id. Bez `secret` obiektu.
 * PIN tylko dla opłaconych i zakończonych terminów; anulowany trafia na listę revoked, nie do mieszkańca.
 */
export async function getOrderView(id: string): Promise<OrderView | null> {
  const items = await db.reservation.findMany({
    where: { orderId: id },
    orderBy: [{ date: "asc" }, { from: "asc" }],
    include: {
      facility: {
        select: {
          id: true,
          name: true,
          type: true,
          school: true,
          locks: { select: { id: true, name: true }, orderBy: { id: "asc" } },
        },
      },
    },
  });
  if (items.length === 0) return null;

  const first = items[0];
  const expiresAt = new Date(Math.min(...items.map((r) => r.expiresAt.getTime())));
  return {
    id,
    status: orderStatus(items.map((r) => r.status)),
    expiresAt: expiresAt.toISOString(),
    userName: first.userName,
    total: items.reduce((sum, r) => sum + r.price, 0),
    facility: first.facility,
    items: items.map((r) => ({
      id: r.id,
      date: r.date,
      from: r.from,
      to: r.to,
      price: r.price,
      status: r.status,
      pin: hasTicket(r.status) ? r.pin : null,
    })),
  };
}
