// Limity prób na trasach logowania i rejestracji aplikacji (IP + adres, adres, IP) → 429 z Retry-After.
// Baza, hasła i maile podmienione; limiter prawdziwy (src/lib/rate-limit.ts).
import { beforeEach, describe, expect, it, vi } from "vitest";

const issueVerifyCode = vi.fn();
const accounts = new Map<string, { id: number; email: string; passwordHash: string; verifiedAt: Date | null; role: string; clubName: null }>();

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => ({
  verifyPassword: async (pw: string, hash: string) => pw === hash,
  hashPassword: async (pw: string) => pw,
  createSession: async () => "token",
  issueVerifyCode: (...a: unknown[]) => issueVerifyCode(...a),
  publicAccount: (a: { id: number; email: string }) => ({ id: a.id, email: a.email }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    account: {
      findUnique: async ({ where }: { where: { email: string } }) => accounts.get(where.email) ?? null,
      create: async ({ data }: { data: { email: string; passwordHash: string } }) => {
        const a = { id: accounts.size + 1, verifiedAt: null, role: "MIESZKANIEC", clubName: null, ...data };
        accounts.set(a.email, a);
        return a;
      },
      update: async ({ data }: { data: object }) => ({ id: 1, ...data }),
    },
  },
}));

const { resetRateLimits } = await import("@/lib/rate-limit");
const login = (await import("./login/route")).POST;
const register = (await import("./register/route")).POST;

const post = (fn: (r: Request) => Promise<Response>, body: object, ip?: string) =>
  fn(
    new Request("http://localhost/api/auth", {
      method: "POST",
      body: JSON.stringify(body),
      headers: ip ? { "x-real-ip": ip } : {},
    }),
  );

beforeEach(() => {
  // Te testy dotyczą ścieżki z kodem z maila (src/lib/mail.ts, emailVerificationRequired).
  vi.stubEnv("EMAIL_VERIFICATION", "on");
  vi.stubEnv("TRUST_PROXY", "");
  resetRateLimits();
  accounts.clear();
  issueVerifyCode.mockClear();
});

describe("POST /api/auth/login", () => {
  it("5 złych haseł → 401, szósta próba → 429, nawet z dobrym hasłem", async () => {
    accounts.set("ola@lubsport.test", { id: 1, email: "ola@lubsport.test", passwordHash: "dobre-haslo", verifiedAt: new Date(), role: "MIESZKANIEC", clubName: null });
    for (let i = 0; i < 5; i++) expect((await post(login, { email: "ola@lubsport.test", password: "zle" })).status).toBe(401);
    const res = await post(login, { email: "ola@lubsport.test", password: "dobre-haslo" });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBeTruthy();
    expect((await res.json()).error).toMatch(/^Za dużo prób/);
  });

  it("udane logowania się nie liczą", async () => {
    accounts.set("op@lubsport.test", { id: 2, email: "op@lubsport.test", passwordHash: "haslo", verifiedAt: new Date(), role: "OPERATOR", clubName: null });
    for (let i = 0; i < 8; i++) expect((await post(login, { email: "op@lubsport.test", password: "haslo" })).status).toBe(200);
  });

  it("wielkość liter w adresie nie obchodzi limitu", async () => {
    for (let i = 0; i < 5; i++) await post(login, { email: "Kasia@LubSport.test", password: "x" });
    expect((await post(login, { email: "kasia@lubsport.test", password: "x" })).status).toBe(429);
  });

  it("logowanie na niepotwierdzone konto wysyła kod i też się liczy", async () => {
    accounts.set("nowy@lubsport.test", { id: 3, email: "nowy@lubsport.test", passwordHash: "haslo", verifiedAt: null, role: "MIESZKANIEC", clubName: null });
    for (let i = 0; i < 5; i++) expect((await post(login, { email: "nowy@lubsport.test", password: "haslo" })).status).toBe(403);
    expect((await post(login, { email: "nowy@lubsport.test", password: "haslo" })).status).toBe(429);
    expect(issueVerifyCode).toHaveBeenCalledTimes(5);
  });
});

describe("POST /api/auth/login: limity po IP (TRUST_PROXY=1)", () => {
  beforeEach(() => {
    vi.stubEnv("TRUST_PROXY", "1");
    accounts.set("ola@lubsport.test", { id: 1, email: "ola@lubsport.test", passwordHash: "dobre-haslo", verifiedAt: new Date(), role: "MIESZKANIEC", clubName: null });
  });

  it("złe hasła z jednego IP nie blokują właściciela konta na innym IP", async () => {
    for (let i = 0; i < 5; i++) expect((await post(login, { email: "ola@lubsport.test", password: "zle" }, "1.1.1.1")).status).toBe(401);
    expect((await post(login, { email: "ola@lubsport.test", password: "dobre-haslo" }, "1.1.1.1")).status).toBe(429);
    expect((await post(login, { email: "ola@lubsport.test", password: "dobre-haslo" }, "2.2.2.2")).status).toBe(200);
  });

  it("jedno IP sprawdzające wiele kont: po 20 błędach 429 z Retry-After", async () => {
    for (let i = 0; i < 20; i++) expect((await post(login, { email: `konto${i}@lubsport.test`, password: "x" }, "3.3.3.3")).status).toBe(401);
    const res = await post(login, { email: "inne@lubsport.test", password: "x" }, "3.3.3.3");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect((await post(login, { email: "inne@lubsport.test", password: "x" }, "4.4.4.4")).status).toBe(401);
  });

  it("jedno konto atakowane z wielu IP: po 30 błędach 429 z Retry-After", async () => {
    for (let i = 0; i < 30; i++) expect((await post(login, { email: "ola@lubsport.test", password: "zle" }, `10.0.0.${i}`)).status).toBe(401);
    const res = await post(login, { email: "ola@lubsport.test", password: "dobre-haslo" }, "10.0.1.1");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("za duże ciało → 413", async () => {
    const res = await post(login, { email: "ola@lubsport.test", password: "x".repeat(200_000) }, "5.5.5.5");
    expect(res.status).toBe(413);
  });
});

describe("POST /api/auth/register", () => {
  it("po 5 rejestracjach na adres szósta → 429 i bez kolejnego maila", async () => {
    for (let i = 0; i < 5; i++) {
      expect([200, 201]).toContain((await post(register, { email: "spam@lubsport.test", password: "haslo-1234" })).status);
    }
    expect((await post(register, { email: "spam@lubsport.test", password: "haslo-1234" })).status).toBe(429);
    expect(issueVerifyCode).toHaveBeenCalledTimes(5);
  });

  it("z jednego IP najwyżej 10 rejestracji w 10 min, potem 429 z Retry-After", async () => {
    vi.stubEnv("TRUST_PROXY", "1");
    for (let i = 0; i < 10; i++) {
      expect([200, 201]).toContain((await post(register, { email: `r${i}@lubsport.test`, password: "haslo-1234" }, "6.6.6.6")).status);
    }
    const res = await post(register, { email: "r10@lubsport.test", password: "haslo-1234" }, "6.6.6.6");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect([200, 201]).toContain((await post(register, { email: "r10@lubsport.test", password: "haslo-1234" }, "7.7.7.7")).status);
  });
});
