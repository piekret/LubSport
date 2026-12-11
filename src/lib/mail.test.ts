// Log maila bez RESEND_API_KEY: w produkcji bez treści (PIN-y, kody) i z zamaskowanym adresem.
import { describe, expect, it } from "vitest";
import { mailLogLine, maskEmail } from "./mail";

const mail = { to: "anna@lubsport.test", subject: "Twój PIN", text: "PIN: 482913" };
const env = (NODE_ENV: string) => ({ NODE_ENV }) as unknown as NodeJS.ProcessEnv;

describe("mailLogLine", () => {
  it("w produkcji: tylko temat i zamaskowany adres", () => {
    const line = mailLogLine(mail, env("production"));
    expect(line).toBe("[mail] RESEND_API_KEY nieustawiony. Do: a***@lubsport.test | Twój PIN");
    expect(line).not.toContain("482913");
    expect(line).not.toContain("anna@");
  });

  it("lokalnie: pełna treść, żeby przepisać kod z konsoli", () => {
    expect(mailLogLine(mail, env("development"))).toContain("anna@lubsport.test | Twój PIN\nPIN: 482913");
  });
});

describe("maskEmail", () => {
  it("zostawia pierwszą literę i domenę", () => {
    expect(maskEmail("ola@x.pl")).toBe("o***@x.pl");
    expect(maskEmail("bez-malpy")).toBe("***");
  });
});
