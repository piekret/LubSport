// POST /api/auth/login {email, password} → {token, account}
// Niepotwierdzone konto: 403 {needsVerification: true} i nowy kod na maila.
// Bez potwierdzania maili (emailVerificationRequired) takie konto zostaje potwierdzone przy logowaniu.
import { connection } from "next/server";
import { normalizeEmail } from "@/lib/account";
import { createSession, issueVerifyCode, publicAccount, verifyPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { emailVerificationRequired } from "@/lib/mail";
import { clientIp, loginLimit, tooManyAttempts } from "@/lib/rate-limit";
import { readJson } from "@/lib/body";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- pola sprawdzamy niżej, jedno po drugim
type Body = Record<string, any> | null;

const error = (message: string, status: number) => Response.json({ error: message }, { status });

export async function POST(request: Request) {
  await connection();
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.data as Body;
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return error("Podaj e-mail i hasło", 400);
  // Limity nieudanych prób (IP + adres, sam adres, samo IP), wspólne z logowaniem na stronie (src/auth.ts).
  // Udane logowanie się nie liczy, więc personel nie zablokuje się, logując się kilka razy na próbach demo.
  const ip = clientIp(request);
  const limit = loginLimit.check(ip, email);
  if (!limit.ok) return tooManyAttempts(limit.retryAfterSec);

  let account = await db.account.findUnique({ where: { email } });
  if (!account || !(await verifyPassword(password, account.passwordHash))) {
    loginLimit.fail(ip, email);
    return error("Nieprawidłowy e-mail lub hasło", 401);
  }
  if (!account.verifiedAt && !emailVerificationRequired()) {
    account = await db.account.update({ where: { id: account.id }, data: { verifiedAt: new Date() } });
  }
  if (!account.verifiedAt) {
    loginLimit.fail(ip, email); // wysyła nowy kod mailem
    try {
      await issueVerifyCode(account.id, email);
    } catch (e) {
      console.error("[mail]", e);
    }
    return Response.json(
      { error: "Potwierdź adres e-mail. Wysłaliśmy nowy kod", needsVerification: true, email },
      { status: 403 },
    );
  }
  const token = await createSession(account.id);
  return Response.json({ token, account: publicAccount(account) });
}
