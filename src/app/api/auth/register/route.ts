// POST /api/auth/register {email, password} → 201 {email, needsVerification: true}
// Konto powstaje niepotwierdzone; na adres idzie 6-cyfrowy kod (POST /api/auth/verify).
import { connection } from "next/server";
import { normalizeEmail, passwordProblem } from "@/lib/account";
import { hashPassword, issueVerifyCode } from "@/lib/auth";
import { db } from "@/lib/db";
import { authLimiter, tooManyAttempts } from "@/lib/rate-limit";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

export async function POST(request: Request) {
  await connection();
  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  if (!email) return error("Podaj poprawny adres e-mail", 400);
  // Każda rejestracja wysyła mail: max 5 na adres w 10 min.
  const limit = authLimiter.take(`register:${email}`);
  if (!limit.ok) return tooManyAttempts(limit.retryAfterSec);
  const problem = passwordProblem(body?.password);
  if (problem) return error(problem, 400);

  const existing = await db.account.findUnique({ where: { email } });
  if (existing?.verifiedAt) return error("Konto z tym adresem już istnieje. Zaloguj się", 409);

  const passwordHash = await hashPassword(body.password);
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
