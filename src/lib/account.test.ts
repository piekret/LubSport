import { describe, expect, it } from "vitest";
import { checkCode, MAX_CODE_ATTEMPTS, newVerifyCode, normalizeEmail, passwordProblem } from "./account";

describe("normalizeEmail", () => {
  it("przycina i zmienia na małe litery", () => {
    expect(normalizeEmail("  Anna@Example.PL ")).toBe("anna@example.pl");
  });
  it("odrzuca niepoprawne adresy", () => {
    expect(normalizeEmail("anna")).toBeNull();
    expect(normalizeEmail("anna@pl")).toBeNull();
    expect(normalizeEmail(42)).toBeNull();
  });
});

describe("passwordProblem", () => {
  it("wymaga 8 znaków", () => {
    expect(passwordProblem("1234567")).toMatch(/8 znaków/);
    expect(passwordProblem("12345678")).toBeNull();
  });
});

describe("newVerifyCode", () => {
  it("zawsze 6 cyfr", () => {
    for (let i = 0; i < 50; i++) expect(newVerifyCode()).toMatch(/^\d{6}$/);
  });
});

describe("checkCode", () => {
  const now = new Date("2026-12-10T12:00:00");
  const later = new Date("2026-12-10T12:10:00");
  const base = { codeHash: "abc", codeExpiresAt: later, codeAttempts: 0 };

  it("przyjmuje dobry kod przed wygaśnięciem", () => {
    expect(checkCode(base, "abc", now)).toBe("ok");
  });
  it("odrzuca zły, wygasły i po limicie prób", () => {
    expect(checkCode(base, "xyz", now)).toBe("wrong");
    expect(checkCode(base, "abc", new Date("2026-12-10T12:20:00"))).toBe("expired");
    expect(checkCode({ ...base, codeAttempts: MAX_CODE_ATTEMPTS }, "abc", now)).toBe("too_many");
    expect(checkCode({ ...base, codeHash: null }, "abc", now)).toBe("none");
  });
});
