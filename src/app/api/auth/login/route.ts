// POST /api/auth/login {email, password} → {token, account}
// Niepotwierdzone konto: 403 {needsVerification: true} i nowy kod na maila.
import { connection } from "next/server";
import { normalizeEmail } from "@/lib/account";
import { createSession, issueVerifyCode, publicAccount, verifyPassword } from "@/lib/auth";
import { db } from "@/lib/db";

const error = (message: string, status: number) => Response.json({ error: message }, { status });

export async function POST(request: Request) {
  await connection();
  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password) return error("Podaj e-mail i hasło", 400);

  const account = await db.account.findUnique({ where: { email } });
  if (!account || !(await verifyPassword(password, account.passwordHash))) {
    return error("Nieprawidłowy e-mail lub hasło", 401);
  }
  if (!account.verifiedAt) {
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
