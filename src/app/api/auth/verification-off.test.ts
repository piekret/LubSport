// Rejestracja i logowanie bez potwierdzania maili (EMAIL_VERIFICATION=off albo brak RESEND_API_KEY):
// konto aktywne od razu, rejestracja zwraca token, stare niepotwierdzone konto potwierdza się przy logowaniu.
// Baza, hasła i sesje podmienione.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: number; email: string; passwordHash: string; verifiedAt: Date | null; role: string; clubName: null };
const issueVerifyCode = vi.fn();
const accounts = new Map<string, Row>();

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/auth", () => ({
  verifyPassword: async (pw: string, hash: string) => pw === hash,
  hashPassword: async (pw: string) => pw,
  createSession: async (id: number) => `token-${id}`,
  issueVerifyCode: (...a: unknown[]) => issueVerifyCode(...a),
  publicAccount: (a: Row) => ({ id: a.id, email: a.email, role: a.role, clubName: a.clubName }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    account: {
      findUnique: async ({ where }: { where: { email: string } }) => accounts.get(where.email) ?? null,
      create: async ({ data }: { data: Partial<Row> & { email: string } }) => {
        const a = { id: accounts.size + 1, verifiedAt: null, role: "MIESZKANIEC", clubName: null, passwordHash: "", ...data } as Row;
        accounts.set(a.email, a);
        return a;
      },
      update: async ({ where, data }: { where: { id: number }; data: Partial<Row> }) => {
        const a = [...accounts.values()].find((x) => x.id === where.id)!;
        Object.assign(a, data);
        return a;
      },
    },
  },
}));

const login = (await import("./login/route")).POST;
const register = (await import("./register/route")).POST;
const post = (fn: (r: Request) => Promise<Response>, body: object) =>
  fn(new Request("http://localhost/api/auth", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  accounts.clear();
  issueVerifyCode.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("bez potwierdzania maili", () => {
  it("brak RESEND_API_KEY: rejestracja od razu daje aktywne konto i token, bez maila", async () => {
    vi.stubEnv("EMAIL_VERIFICATION", "");
    vi.stubEnv("RESEND_API_KEY", "");
    const res = await post(register, { email: "Ewa@LubSport.test", password: "dobre-haslo" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ email: "ewa@lubsport.test", needsVerification: false, token: "token-1" });
    expect(body.account).toMatchObject({ email: "ewa@lubsport.test", role: "MIESZKANIEC" });
    expect(accounts.get("ewa@lubsport.test")?.verifiedAt).toBeInstanceOf(Date);
    expect(issueVerifyCode).not.toHaveBeenCalled();
    expect((await post(login, { email: "ewa@lubsport.test", password: "dobre-haslo" })).status).toBe(200);
  });

  it("EMAIL_VERIFICATION=off wyłącza kod nawet z kluczem Resend", async () => {
    vi.stubEnv("EMAIL_VERIFICATION", "off");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const res = await post(register, { email: "jan@lubsport.test", password: "dobre-haslo" });
    expect((await res.json()).needsVerification).toBe(false);
    expect(issueVerifyCode).not.toHaveBeenCalled();
  });

  it("stare niepotwierdzone konto potwierdza się przy logowaniu dobrym hasłem", async () => {
    vi.stubEnv("EMAIL_VERIFICATION", "off");
    accounts.set("ola@lubsport.test", { id: 7, email: "ola@lubsport.test", passwordHash: "dobre-haslo", verifiedAt: null, role: "MIESZKANIEC", clubName: null });
    expect((await post(login, { email: "ola@lubsport.test", password: "zle-haslo" })).status).toBe(401);
    expect(accounts.get("ola@lubsport.test")?.verifiedAt).toBeNull();
    const res = await post(login, { email: "ola@lubsport.test", password: "dobre-haslo" });
    expect(res.status).toBe(200);
    expect(accounts.get("ola@lubsport.test")?.verifiedAt).toBeInstanceOf(Date);
  });

  it("potwierdzone konto dalej nie da się założyć drugi raz (409)", async () => {
    vi.stubEnv("EMAIL_VERIFICATION", "off");
    accounts.set("ola@lubsport.test", { id: 7, email: "ola@lubsport.test", passwordHash: "x", verifiedAt: new Date(), role: "MIESZKANIEC", clubName: null });
    expect((await post(register, { email: "ola@lubsport.test", password: "dobre-haslo" })).status).toBe(409);
  });
});

describe("z potwierdzaniem maili", () => {
  it("klucz Resend bez flagi: rejestracja wysyła kod i nie daje tokenu", async () => {
    vi.stubEnv("EMAIL_VERIFICATION", "");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const res = await post(register, { email: "kuba@lubsport.test", password: "dobre-haslo" });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ email: "kuba@lubsport.test", needsVerification: true });
    expect(issueVerifyCode).toHaveBeenCalledOnce();
    expect((await post(login, { email: "kuba@lubsport.test", password: "dobre-haslo" })).status).toBe(403);
  });
});
