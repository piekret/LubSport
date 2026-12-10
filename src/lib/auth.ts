// Konta mobilne po stronie serwera: hasła (scrypt), sesje (token Bearer), kod z maila.
// Tylko serwer (node:crypto), nie importować w kodzie przeglądarki.
import { createHash, randomBytes } from "node:crypto";
import { CODE_TTL_MS, newVerifyCode } from "./account";
import { db } from "./db";
import { sendVerifyCode } from "./mail";
import { checkRole, type Role } from "./roles";

export { hashPassword, verifyPassword } from "./password";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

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

/**
 * Konto z tokenu, ale tylko z podaną rolą. Zwraca konto albo gotową odpowiedź 401/403:
 *   const auth = await requireRole(request, ROLE.OPERATOR);
 *   if (auth instanceof Response) return auth;
 * Endpointy paneli webowych używają `requireStaff` z ./session (token albo ciasteczko logowania na stronie).
 */
export async function requireRole(request: Request, role: Role) {
  const account = await accountFromRequest(request);
  const check = checkRole(account, role);
  if (!check.ok) return Response.json({ error: check.error }, { status: check.status });
  return account!;
}

/** Konto w odpowiedziach API (login, verify, /api/me). Bez skrótów hasła i kodu. */
export const publicAccount = (a: { id: number; email: string; role: string; clubName: string | null }) => ({
  id: a.id,
  email: a.email,
  role: a.role,
  clubName: a.clubName,
});
