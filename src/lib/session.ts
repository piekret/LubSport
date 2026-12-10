// Kto wysłał żądanie do API: aplikacja mobilna (Authorization: Bearer) albo strona (ciasteczko Auth.js).
// Tylko serwer. Każde żądanie czyta konto z bazy, więc zmiana roli albo usunięcie konta działa od razu,
// nawet gdy ciasteczko sesji jest jeszcze ważne.
import type { Account } from "@prisma/client";
import { auth } from "@/auth";
import { accountFromRequest } from "./auth";
import { db } from "./db";
import { checkRole, type Role } from "./roles";

/** Zalogowane i potwierdzone konto albo null. Nagłówek Bearer ma pierwszeństwo przed ciasteczkiem. */
export async function currentAccount(request: Request): Promise<Account | null> {
  if (request.headers.has("authorization")) return accountFromRequest(request);
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  const account = await db.account.findUnique({ where: { id } });
  return account?.verifiedAt ? account : null;
}

/**
 * Konto z jedną z ról albo gotowa odpowiedź błędu (401 bez logowania, 403 przy innej roli).
 * Jak `requireRole` z ./auth, ale przyjmuje też ciasteczko logowania na stronie i kilka ról:
 *   const who = await requireStaff(request, [ROLE.DYREKTOR]);
 *   if (who instanceof Response) return who;
 */
export async function requireStaff(request: Request, roles: readonly Role[]): Promise<Account | Response> {
  const account = await currentAccount(request);
  const check = checkRole(account, roles);
  if (!check.ok) return Response.json({ error: check.error }, { status: check.status });
  return account!;
}
