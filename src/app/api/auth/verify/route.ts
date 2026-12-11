// POST /api/auth/verify {email, code} → {token, account}. Potwierdza konto kodem z maila i loguje.
import { connection } from "next/server";
import { CODE_MESSAGES, checkCode, normalizeEmail } from "@/lib/account";
import { createSession, publicAccount, sha256 } from "@/lib/auth";
import { db } from "@/lib/db";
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
  const code = typeof body?.code === "string" ? body.code.replace(/\D/g, "") : "";
  if (!email || code.length !== 6) return error("Wpisz 6-cyfrowy kod z maila", 400);

  const account = await db.account.findUnique({ where: { email } });
  if (!account) return error(CODE_MESSAGES.none, 404);
  if (account.verifiedAt) return error("Konto jest już potwierdzone. Zaloguj się", 409);

  const result = checkCode(account, sha256(code), new Date());
  if (result !== "ok") {
    if (result === "wrong") {
      await db.account.update({ where: { id: account.id }, data: { codeAttempts: { increment: 1 } } });
    }
    return error(CODE_MESSAGES[result], 400);
  }

  await db.account.update({
    where: { id: account.id },
    data: { verifiedAt: new Date(), codeHash: null, codeExpiresAt: null, codeAttempts: 0 },
  });
  const token = await createSession(account.id);
  return Response.json({ token, account: publicAccount(account) });
}
