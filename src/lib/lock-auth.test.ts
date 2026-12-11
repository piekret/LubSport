// Klucz zamka: skrót z .env, porównanie w stałym czasie, klucz demo tylko poza produkcją.
import { describe, expect, it, vi } from "vitest";

vi.mock("./session", () => ({ currentAccount: async () => null }));

const { DEMO_LOCK_KEY, lockKeyHash, lockKeyMatches, sha256Hex } = await import("./lock-auth");

describe("lockKeyHash", () => {
  it("bierze LOCK_KEY_HASH z .env (wielkość liter bez znaczenia)", () => {
    const h = sha256Hex("tajny-klucz");
    expect(lockKeyHash({ LOCK_KEY_HASH: h.toUpperCase(), NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBe(h);
  });
  it("bez .env: klucz demo poza produkcją, w produkcji null (zamki wyłączone)", () => {
    expect(lockKeyHash({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBe(sha256Hex(DEMO_LOCK_KEY));
    expect(lockKeyHash({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBeNull();
  });
  it("zły format skrótu traktuje jak brak konfiguracji", () => {
    expect(lockKeyHash({ LOCK_KEY_HASH: "to-nie-jest-sha256", NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBeNull();
  });
});

describe("lockKeyMatches", () => {
  const hash = sha256Hex("tajny-klucz");
  it("pasuje tylko właściwy klucz", () => {
    expect(lockKeyMatches("tajny-klucz", hash)).toBe(true);
    expect(lockKeyMatches("tajny-kluc", hash)).toBe(false);
    expect(lockKeyMatches("", hash)).toBe(false);
    expect(lockKeyMatches("tajny-klucz", null)).toBe(false);
  });
});
