// POST /api/auth/register {email, password}
// Z potwierdzaniem maila (emailVerificationRequired): 201 {email, needsVerification: true}, konto czeka
// na 6-cyfrowy kod z maila (POST /api/auth/verify).
// Bez potwierdzania: 201 {email, needsVerification: false, token, account}, konto aktywne od razu i zalogowane.
import { connection } from "next/server";
import { normalizeEmail, passwordProblem } from "@/lib/account";
import { createSession, hashPassword, issueVerifyCode, publicAccount } from "@/lib/auth";
import { db } from "@/lib/db";
import { emailVerificationRequired } from "@/lib/mail";
import { authLimiter, clientIp, registerIpLimiter, tooManyAttempts } from "@/lib/rate-limit";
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
  if (!email) return error("Podaj poprawny adres e-mail", 400);
  // Każda rejestracja wysyła mail: max 5 na adres i 10 z jednego IP w 10 min.
  const byIp = registerIpLimiter.take(clientIp(request));
  if (!byIp.ok) return tooManyAttempts(byIp.retryAfterSec);
  const limit = authLimiter.take(`register:${email}`);
  if (!limit.ok) return tooManyAttempts(limit.retryAfterSec);
  const problem = passwordProblem(body?.password);
  if (problem) return error(problem, 400);

  const existing = await db.account.findUnique({ where: { email } });
  if (existing?.verifiedAt) return error("Konto z tym adresem już istnieje. Zaloguj się", 409);

  const passwordHash = await hashPassword(body!.password);

  if (!emailVerificationRequired()) {
    const verified = { passwordHash, verifiedAt: new Date(), codeHash: null, codeExpiresAt: null, codeAttempts: 0 };
    const account = existing
      ? await db.account.update({ where: { id: existing.id }, data: verified })
      : await db.account.create({ data: { email, ...verified } });
    const token = await createSession(account.id);
    return Response.json(
      { email, needsVerification: false, token, account: publicAccount(account) },
      { status: existing ? 200 : 201 },
    );
  }

  const account = existing
    ? await db.account.update({ where: { id: existing.id }, data: { passwordHash } })
    : await db.account.create({ data: { email, passwordHash } });

  try {
    await issueVerifyCode(account.id, email);
  } catch (e) {
    console.error("[mail]", e);
    return error("Nie udało się wysłać maila z kodem. Spróbuj za chwilę", 502);
  }
  return Response.json({ email, needsVerification: true }, { status: existing ? 200 : 201 });
}
