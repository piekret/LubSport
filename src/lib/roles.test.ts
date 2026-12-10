import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS, ROLE, ROLE_HOME, STAFF_ROLES, checkRole, demoAccountFor, displayName, isRole } from "./roles";

describe("role na stronie", () => {
  it("rozpoznaje tylko znane role", () => {
    expect(isRole("DYREKTOR")).toBe(true);
    expect(isRole("dyrektor")).toBe(false);
    expect(isRole("ADMIN")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });

  it("każda rola ma ekran startowy", () => {
    for (const r of Object.values(ROLE)) expect(ROLE_HOME[r]).toMatch(/^\//);
  });

  it("każda rola personelu ma konto demo do szybkiego logowania", () => {
    for (const r of STAFF_ROLES) expect(demoAccountFor(r)?.role).toBe(r);
  });

  it("konta demo są w domenie .test (bez poczty) i mają unikalne e-maile", () => {
    const emails = DEMO_ACCOUNTS.map((a) => a.email);
    expect(new Set(emails).size).toBe(emails.length);
    for (const e of emails) expect(e).toMatch(/@lubsport\.test$/);
  });

  it("trener demo ma przypisany klub", () => {
    expect(demoAccountFor(ROLE.TRENER)?.clubName).toBe("KS Siatkarz");
  });
});

describe("checkRole z listą ról", () => {
  it("przepuszcza każdą z podanych ról, inne dostają 403, brak konta 401", () => {
    const panel = [ROLE.DYREKTOR, ROLE.OPERATOR] as const;
    expect(checkRole({ role: ROLE.OPERATOR }, panel)).toEqual({ ok: true });
    expect(checkRole({ role: ROLE.DYREKTOR }, panel)).toEqual({ ok: true });
    expect(checkRole({ role: ROLE.TRENER }, panel)).toMatchObject({ ok: false, status: 403 });
    expect(checkRole(null, panel)).toMatchObject({ ok: false, status: 401 });
  });

  it("nieznana rola w bazie nie przechodzi", () => {
    expect(checkRole({ role: "ADMIN" }, [ROLE.OPERATOR])).toMatchObject({ ok: false, status: 403 });
  });
});

describe("displayName", () => {
  it("personel: nazwa roli, trener z klubem, mieszkaniec: e-mail", () => {
    expect(displayName({ email: "operator@lubsport.test", role: ROLE.OPERATOR, clubName: null })).toBe("Operator MOSiR");
    expect(displayName({ email: "trener@lubsport.test", role: ROLE.TRENER, clubName: "KS Siatkarz" })).toBe(
      "Trener, KS Siatkarz",
    );
    expect(displayName({ email: "anna@lubsport.test", role: ROLE.MIESZKANIEC, clubName: null })).toBe(
      "anna@lubsport.test",
    );
    expect(displayName({ email: "x@y.pl", role: "ADMIN", clubName: null })).toBe("x@y.pl");
  });
});
