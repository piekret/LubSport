// Konta demo (personel + Anna do planu B) bez kasowania bazy. Używają: seed (`npm run reset-demo`)
// i `npm run db:staff` (prisma/seed-staff.ts), np. po `git pull` albo na VPS, gdzie bazy nie resetujemy.
// Upsert: brakujące konta zakłada, istniejącym ustawia rolę, klub, potwierdzenie i hasło od nowa.
// Hasło: DEMO_PASSWORD z .env, puste = "lubsport-demo" (jest w repo, więc na publicznym serwerze ustaw własne).
import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { DEMO_ACCOUNTS, ROLE } from "../src/lib/roles";

export async function seedStaff(db: PrismaClient): Promise<void> {
  const password = process.env.DEMO_PASSWORD?.trim() || "lubsport-demo";
  const passwordHash = await hashPassword(password);

  for (const a of DEMO_ACCOUNTS) {
    const data = {
      passwordHash,
      role: a.role,
      clubName: a.clubName,
      verifiedAt: new Date(),
      codeHash: null,
      codeExpiresAt: null,
      codeAttempts: 0,
    };
    await db.account.upsert({ where: { email: a.email }, update: data, create: { email: a.email, ...data } });
  }
  console.log(`Konta demo (hasło: ${password}): ${DEMO_ACCOUNTS.map((a) => a.email).join(", ")}`);

  // Rezerwacje demo Anny z seeda nie mają konta. Przypinamy je do konta Anny, żeby /moje (GET /api/me) je pokazywało.
  // Tylko te bez accountId: rezerwacji z aplikacji (mają konto) nie ruszamy.
  const anna = DEMO_ACCOUNTS.find((a) => a.role === ROLE.MIESZKANIEC);
  const account = anna && (await db.account.findUnique({ where: { email: anna.email } }));
  if (account) {
    const { count } = await db.reservation.updateMany({
      where: { userName: "Anna", accountId: null },
      data: { accountId: account.id },
    });
    if (count) console.log(`Przypięto ${count} rezerwacji demo do konta ${anna.email}`);
  }
}
