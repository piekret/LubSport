// POST /api/auth/resend {email} → 200. Nowy kod dla niepotwierdzonego konta (najwyżej raz na 30 s).
// Zawsze 200, żeby nie zdradzać, czy adres ma konto.
import { connection } from "next/server";
import { CODE_TTL_MS, normalizeEmail } from "@/lib/account";
import { issueVerifyCode } from "@/lib/auth";
import { db } from "@/lib/db";
import { readJson } from "@/lib/body";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- pola sprawdzamy niżej, jedno po drugim
type Body = Record<string, any> | null;

const COOLDOWN_MS = 30_000;

export async function POST(request: Request) {
  await connection();
  const read = await readJson(request);
  if ("error" in read) return read.error;
  const body = read.data as Body;
  const email = normalizeEmail(body?.email);
  if (!email) return Response.json({ error: "Podaj poprawny adres e-mail" }, { status: 400 });

  const account = await db.account.findUnique({ where: { email } });
  if (account && !account.verifiedAt) {
    const issuedAt = account.codeExpiresAt ? account.codeExpiresAt.getTime() - CODE_TTL_MS : 0;
    if (Date.now() - issuedAt < COOLDOWN_MS) {
      return Response.json({ error: "Poczekaj chwilę przed wysłaniem kolejnego kodu" }, { status: 429 });
    }
    try {
      await issueVerifyCode(account.id, email);
    } catch (e) {
      console.error("[mail]", e);
      return Response.json({ error: "Nie udało się wysłać maila z kodem" }, { status: 502 });
    }
  }
  return Response.json({ ok: true });
}
