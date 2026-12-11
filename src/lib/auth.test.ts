import { beforeEach, describe, expect, it, vi } from "vitest";

// Baza i maile podmienione: testujemy samą decyzję requireRole na podstawie tokenu i konta.
const findSession = vi.fn();
const deleteSession = vi.fn<(...a: unknown[]) => Promise<object>>(async () => ({}));
vi.mock("./db", () => ({
  db: { session: { findUnique: (...a: unknown[]) => findSession(...a), delete: (...a: unknown[]) => deleteSession(...a) } },
}));
vi.mock("./mail", () => ({ sendVerifyCode: vi.fn() }));

const { SESSION_TTL_MS, accountFromRequest, requireRole, sessionExpired, sha256 } = await import("./auth");
const { ROLE, checkRole } = await import("./roles");

const account = (role: string, verified = true) => ({
  id: 7,
  email: "operator@lubsport.test",
  role,
  clubName: null,
  verifiedAt: verified ? new Date() : null,
});

const fresh = () => ({ id: "h", createdAt: new Date(), expiresAt: new Date(Date.now() + SESSION_TTL_MS) });

const request = (token?: string) =>
  new Request("http://localhost/api/operator/overview", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

describe("checkRole", () => {
  it("401 bez konta, 403 przy innej roli, ok przy właściwej", () => {
    expect(checkRole(null, ROLE.OPERATOR)).toMatchObject({ ok: false, status: 401 });
    expect(checkRole({ role: ROLE.MIESZKANIEC }, ROLE.OPERATOR)).toMatchObject({ ok: false, status: 403 });
    expect(checkRole({ role: ROLE.OPERATOR }, ROLE.OPERATOR)).toEqual({ ok: true });
  });
});

describe("requireRole", () => {
  beforeEach(() => findSession.mockReset());

  it("bez nagłówka Authorization zwraca 401 i nie pyta bazy", async () => {
    const res = await requireRole(request(), ROLE.OPERATOR);
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(401);
    expect(findSession).not.toHaveBeenCalled();
  });

  it("nieznany token to 401", async () => {
    findSession.mockResolvedValue(null);
    const res = (await requireRole(request("zly"), ROLE.OPERATOR)) as Response;
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Zaloguj się" });
  });

  it("szuka sesji po skrócie tokenu, nie po samym tokenie", async () => {
    findSession.mockResolvedValue(null);
    await requireRole(request("abc"), ROLE.OPERATOR);
    expect(findSession).toHaveBeenCalledWith(expect.objectContaining({ where: { id: sha256("abc") } }));
  });

  it("niepotwierdzone konto to 401", async () => {
    findSession.mockResolvedValue({ ...fresh(), account: account(ROLE.OPERATOR, false) });
    expect(((await requireRole(request("t"), ROLE.OPERATOR)) as Response).status).toBe(401);
  });

  it("mieszkaniec w panelu operatora dostaje 403", async () => {
    findSession.mockResolvedValue({ ...fresh(), account: account(ROLE.MIESZKANIEC) });
    expect(((await requireRole(request("t"), ROLE.OPERATOR)) as Response).status).toBe(403);
  });

  it("dyrektor nie wejdzie do panelu operatora i odwrotnie", async () => {
    findSession.mockResolvedValue({ ...fresh(), account: account(ROLE.DYREKTOR) });
    expect(((await requireRole(request("t"), ROLE.OPERATOR)) as Response).status).toBe(403);
    findSession.mockResolvedValue({ ...fresh(), account: account(ROLE.OPERATOR) });
    expect(((await requireRole(request("t"), ROLE.DYREKTOR)) as Response).status).toBe(403);
  });

  it("właściwa rola zwraca konto", async () => {
    findSession.mockResolvedValue({ ...fresh(), account: account(ROLE.OPERATOR) });
    const res = await requireRole(request("t"), ROLE.OPERATOR);
    expect(res).not.toBeInstanceOf(Response);
    expect(res).toMatchObject({ id: 7, role: ROLE.OPERATOR });
  });
});

describe("wygasanie sesji aplikacji (30 dni)", () => {
  beforeEach(() => {
    findSession.mockReset();
    deleteSession.mockClear();
  });

  it("wygasła sesja → 401 i usunięcie tokenu z bazy", async () => {
    findSession.mockResolvedValue({ id: "h", createdAt: new Date(0), expiresAt: new Date(Date.now() - 1000), account: account(ROLE.OPERATOR) });
    const res = (await requireRole(request("t"), ROLE.OPERATOR)) as Response;
    expect(res.status).toBe(401);
    expect(deleteSession).toHaveBeenCalledWith({ where: { id: "h" } });
  });

  it("ważna sesja zwraca konto", async () => {
    findSession.mockResolvedValue({ ...fresh(), account: account(ROLE.MIESZKANIEC) });
    expect(await accountFromRequest(request("t"))).toMatchObject({ id: 7 });
  });

  it("stara sesja bez expiresAt: ważna 30 dni od createdAt", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    expect(sessionExpired({ createdAt: new Date("2026-11-20T12:00:00Z"), expiresAt: null }, now)).toBe(false);
    expect(sessionExpired({ createdAt: new Date("2026-11-01T12:00:00Z"), expiresAt: null }, now)).toBe(true);
  });
});
