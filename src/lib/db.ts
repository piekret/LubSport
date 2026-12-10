import { PrismaClient } from "@prisma/client";

// Jeden współdzielony PrismaClient. W trybie dev Next przeładowuje moduły,
// więc trzymamy instancję na globalThis, żeby nie otwierać nowych połączeń.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
