import { describe, expect, it } from "vitest";
import { AUTH_LIMIT, clientIp, AUTH_WINDOW_MS, createRateLimiter, tooManyAttempts } from "./rate-limit";

const MIN = 60_000;

describe("createRateLimiter", () => {
  it("5 prób przechodzi, szósta w ciągu 10 min nie", () => {
    const l = createRateLimiter(AUTH_LIMIT, AUTH_WINDOW_MS);
    for (let i = 0; i < 5; i++) expect(l.take("anna@lubsport.test", i * MIN).ok).toBe(true);
    const sixth = l.take("anna@lubsport.test", 5 * MIN);
    expect(sixth).toEqual({ ok: false, retryAfterSec: 5 * 60 }); // najstarsza próba wypada z okna za 5 min
  });

  it("okno się przesuwa: po 10 min od pierwszej próby znów można", () => {
    const l = createRateLimiter(5, AUTH_WINDOW_MS);
    for (let i = 0; i < 5; i++) l.take("k", i * MIN);
    expect(l.take("k", 9 * MIN).ok).toBe(false);
    expect(l.take("k", 10 * MIN).ok).toBe(true);
  });

  it("odrzucona próba nie wydłuża blokady", () => {
    const l = createRateLimiter(2, AUTH_WINDOW_MS);
    l.take("k", 0);
    l.take("k", MIN);
    for (let t = 2; t < 10; t++) l.take("k", t * MIN);
    expect(l.take("k", 10 * MIN).ok).toBe(true);
  });

  it("każdy e-mail ma osobny licznik", () => {
    const l = createRateLimiter(1, AUTH_WINDOW_MS);
    expect(l.take("a", 0).ok).toBe(true);
    expect(l.take("a", 0).ok).toBe(false);
    expect(l.take("b", 0).ok).toBe(true);
  });

  it("check nie liczy próby, hit liczy, reset zeruje", () => {
    const l = createRateLimiter(1, AUTH_WINDOW_MS);
    expect(l.check("k", 0).ok).toBe(true);
    expect(l.check("k", 0).ok).toBe(true);
    l.hit("k", 0);
    expect(l.check("k", 0).ok).toBe(false);
    l.reset("k");
    expect(l.check("k", 0).ok).toBe(true);
  });
});

describe("tooManyAttempts", () => {
  it("429, polski komunikat i Retry-After", async () => {
    const res = tooManyAttempts(61);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("61");
    expect(await res.json()).toEqual({ error: "Za dużo prób. Spróbuj ponownie za 2 min." });
  });
});

describe("clientIp", () => {
  const req = (headers: Record<string, string>) => new Request("http://localhost/", { headers });
  const env = (trust?: string) => ({ TRUST_PROXY: trust }) as unknown as NodeJS.ProcessEnv;

  it("bez TRUST_PROXY ignoruje nagłówki: wszyscy dzielą jeden licznik", () => {
    expect(clientIp(req({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }), env())).toBe("wspolny");
  });
  it("z TRUST_PROXY=1: najpierw X-Real-IP, potem pierwszy adres z X-Forwarded-For", () => {
    expect(clientIp(req({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }), env("1"))).toBe("1.2.3.4");
    expect(clientIp(req({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }), env("1"))).toBe("5.6.7.8");
    expect(clientIp(req({}), env("1"))).toBe("nieznany");
  });
});
