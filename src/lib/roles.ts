// Role kont (String w bazie, bez enumów Prisma) i sprawdzanie uprawnień bez bazy. Właściciel: A.

export const ROLE = {
  MIESZKANIEC: "MIESZKANIEC",
  DYREKTOR: "DYREKTOR",
  OPERATOR: "OPERATOR",
  TRENER: "TRENER",
} as const;

export type Role = (typeof ROLE)[keyof typeof ROLE];

export function isRole(s: unknown): s is Role {
  return typeof s === "string" && (Object.values(ROLE) as string[]).includes(s);
}

export type RoleCheck = { ok: true } | { ok: false; status: 401 | 403; error: string };

/** 401, gdy nikt nie jest zalogowany; 403, gdy konto ma inną rolę. */
export function checkRole(account: { role: string } | null, role: Role): RoleCheck {
  if (!account) return { ok: false, status: 401, error: "Zaloguj się" };
  if (account.role !== role) return { ok: false, status: 403, error: "Brak uprawnień do tej części systemu" };
  return { ok: true };
}
