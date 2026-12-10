import { PrismaClient } from "@prisma/client";

// Jeden współdzielony PrismaClient. W trybie dev Next przeładowuje moduły,
// więc trzymamy instancję na globalThis, żeby nie otwierać nowych połączeń.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * Transakcja "sprawdź i zapisz" dla SQLite. Pierwsza instrukcja to pusty zapis, więc transakcja od razu
 * bierze blokadę zapisu (jak BEGIN IMMEDIATE). Równoległe żądania czekają wtedy w kolejce, zamiast
 * zakleszczyć się przy przejściu z odczytu na zapis (kończyło się to błędem 500, P1008).
 */
export function writeTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`UPDATE "Facility" SET "id" = "id" WHERE 0`);
    return fn(tx);
  });
}
