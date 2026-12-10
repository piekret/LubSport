import { beforeEach, describe, expect, it } from "vitest";
import { forgetPassword, pendingPassword, rememberPassword, safeNext, withNext } from "./konto";

describe("hasło między rejestracją a kodem", () => {
  beforeEach(() => forgetPassword());

  it("oddaje hasło tylko dla tego samego adresu (bez względu na wielkość liter i spacje)", () => {
    rememberPassword("Anna@Example.com ", "tajne-haslo");
    expect(pendingPassword("anna@example.com")).toBe("tajne-haslo");
    expect(pendingPassword("ktos@example.com")).toBeNull();
  });

  it("po zapomnieniu nic nie zostaje", () => {
    rememberPassword("anna@example.com", "tajne-haslo");
    forgetPassword();
    expect(pendingPassword("anna@example.com")).toBeNull();
  });
});

describe("safeNext", () => {
  it("przepuszcza ścieżki w aplikacji", () => {
    expect(safeNext("/obiekty/orlik-husarska")).toBe("/obiekty/orlik-husarska");
    expect(safeNext("/moje?x=1")).toBe("/moje?x=1");
  });

  it("odrzuca obce adresy i puste wartości", () => {
    for (const bad of ["//evil.pl", "/\\evil.pl", "https://evil.pl", "evil", "", null, undefined]) {
      expect(safeNext(bad)).toBeNull();
    }
  });
});

describe("withNext", () => {
  it("dokleja next i inne parametry", () => {
    expect(withNext("/konto/kod", "/moje", { email: "a@b.pl" })).toBe("/konto/kod?email=a%40b.pl&next=%2Fmoje");
    expect(withNext("/konto/logowanie", null)).toBe("/konto/logowanie");
  });
});
