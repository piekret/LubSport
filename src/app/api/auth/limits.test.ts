// Limit prób na trasach logowania i rejestracji aplikacji: po 5 próbach na adres w 10 min → 429.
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

const login = (await import("./login/route")).POST;
const register = (await import("./register/route")).POST;

const post = (fn: (r: Request) => Promise<Response>, body: object) =>
  fn(new Request("http://localhost/api/auth", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  // Te testy dotyczą ścieżki z kodem z maila (src/lib/mail.ts, emailVerificationRequired).
  vi.stubEnv("EMAIL_VERIFICATION", "on");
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

describe("POST /api/auth/register", () => {
  it("po 5 rejestracjach na adres szósta → 429 i bez kolejnego maila", async () => {
    for (let i = 0; i < 5; i++) {
      expect([200, 201]).toContain((await post(register, { email: "spam@lubsport.test", password: "haslo-1234" })).status);
    }
    expect((await post(register, { email: "spam@lubsport.test", password: "haslo-1234" })).status).toBe(429);
    expect(issueVerifyCode).toHaveBeenCalledTimes(5);
  });
});
