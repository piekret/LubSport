// Konta mobilne po stronie serwera: hasła (scrypt), sesje (token Bearer), kod z maila.
// Tylko serwer (node:crypto), nie importować w kodzie przeglądarki.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { CODE_TTL_MS, newVerifyCode } from "./account";
import { db } from "./db";
import { sendVerifyCode } from "./mail";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 32);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const hash = await scryptAsync(password, Buffer.from(saltHex, "hex"), 32);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && timingSafeEqual(expected, hash);
}

/** Nowa sesja: token wraca do aplikacji, w bazie zostaje tylko jego skrót. */
export async function createSession(accountId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.session.create({ data: { id: sha256(token), accountId } });
  return token;
}

/** Konto z nagłówka `Authorization: Bearer <token>`; null, gdy brak lub nieważny. */
export async function accountFromRequest(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const session = await db.session.findUnique({ where: { id: sha256(token) }, include: { account: true } });
  if (!session || !session.account.verifiedAt) return null;
  return session.account;
}

/** Nowy kod potwierdzający: zapis skrótu w bazie i wysyłka maila. */
export async function issueVerifyCode(accountId: number, email: string): Promise<void> {
  const code = newVerifyCode();
  await db.account.update({
    where: { id: accountId },
    data: { codeHash: sha256(code), codeExpiresAt: new Date(Date.now() + CODE_TTL_MS), codeAttempts: 0 },
  });
  await sendVerifyCode(email, code);
}

export const publicAccount = (a: { id: number; email: string }) => ({ id: a.id, email: a.email });
