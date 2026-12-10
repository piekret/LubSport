import { beforeEach, describe, expect, it, vi } from "vitest";

// Baza i wysyłka podmienione: sprawdzamy, że błąd maila nigdy nie wychodzi poza notify (płatność i blokada idą dalej).
const findMany = vi.fn();
const findAccounts = vi.fn();
const sendMail = vi.fn();
vi.mock("./db", () => ({
  db: {
    reservation: { findMany: (...a: unknown[]) => findMany(...a) },
    account: { findMany: (...a: unknown[]) => findAccounts(...a) },
  },
}));
vi.mock("./mail", async (orig) => ({ ...(await orig<typeof import("./mail")>()), sendMail: (...a: unknown[]) => sendMail(...a) }));

const { notifyCancelledBySchool, notifyPaidOrder } = await import("./notify");

const paid = (id: number, from: string, to: string) => ({
  id,
  date: "2026-12-15",
  from,
  to,
  pin: "123456",
  account: { email: "anna@lubsport.test" },
  facility: { name: "Orlik", locks: [{ name: "Brama" }] },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("notifyPaidOrder", () => {
  it("wysyła jeden mail na adres konta", async () => {
    findMany.mockResolvedValue([paid(1, "19:00", "20:00"), paid(2, "20:00", "21:00")]);
    await notifyPaidOrder("abc");
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: "anna@lubsport.test", subject: "Opłacono: Orlik, kody wejścia" });
  });

  it("bez rezerwacji z kontem nic nie wysyła", async () => {
    findMany.mockResolvedValue([]);
    await notifyPaidOrder("abc");
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("błąd Resend jest łapany i logowany", async () => {
    findMany.mockResolvedValue([paid(1, "19:00", "20:00")]);
    sendMail.mockRejectedValue(new Error("Resend 500"));
    await expect(notifyPaidOrder("abc")).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
  });

  it("błąd bazy też jest łapany", async () => {
    findMany.mockRejectedValue(new Error("SQLITE_BUSY"));
    await expect(notifyPaidOrder("abc")).resolves.toBeUndefined();
  });
});

describe("notifyCancelledBySchool", () => {
  const items = [{ date: "2026-12-15", from: "19:00", to: "20:00", refund: 80 }];

  it("błąd jednego maila nie zatrzymuje pozostałych", async () => {
    findAccounts.mockResolvedValue([
      { id: 1, email: "a@lubsport.test" },
      { id: 2, email: "b@lubsport.test" },
    ]);
    sendMail.mockRejectedValueOnce(new Error("Resend 500")).mockResolvedValueOnce(undefined);
    await expect(
      notifyCancelledBySchool({ facilityName: "Orlik", reason: "Mecz", recipients: [{ accountId: 1, items }, { accountId: 2, items }] }),
    ).resolves.toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail.mock.calls[1][0]).toMatchObject({ to: "b@lubsport.test", subject: "Szkoła zajęła termin, rezerwacja odwołana" });
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it("bez odbiorców nie pyta bazy", async () => {
    await notifyCancelledBySchool({ facilityName: "Orlik", reason: "Mecz", recipients: [] });
    expect(findAccounts).not.toHaveBeenCalled();
  });
});
