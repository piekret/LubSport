// `npm run db:staff`: zakłada albo aktualizuje konta personelu bez ruszania reszty bazy (bezpieczne na VPS).
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { seedStaff } from "./staff";

const db = new PrismaClient();

seedStaff(db)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
