// Role kont (String w bazie, bez enumów Prisma) i sprawdzanie uprawnień bez bazy. Właściciel: A.
// Bez Node i bez `@/`: działa w przeglądarce, na serwerze, w seedzie (prisma/staff.ts) i w Vitest.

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

/** 401, gdy nikt nie jest zalogowany; 403, gdy konto ma inną rolę (albo żadną z podanych). */
export function checkRole(account: { role: string } | null, role: Role | readonly Role[]): RoleCheck {
  if (!account) return { ok: false, status: 401, error: "Zaloguj się" };
  const allowed: readonly string[] = typeof role === "string" ? [role] : role;
  if (!allowed.includes(account.role)) return { ok: false, status: 403, error: "Brak uprawnień do tej części systemu" };
  return { ok: true };
}

// ——— Panele na stronie (logowanie personelu, src/auth.ts). Właściciel: B. ———

/** Personel loguje się na stronie. Mieszkaniec korzysta z aplikacji na telefonie (strona to plan B). */
export const STAFF_ROLES: readonly Role[] = [ROLE.DYREKTOR, ROLE.OPERATOR, ROLE.TRENER];

export const ROLE_LABEL: Record<Role, string> = {
  MIESZKANIEC: "Mieszkaniec",
  DYREKTOR: "Dyrektor szkoły",
  OPERATOR: "Operator MOSiR",
  TRENER: "Trener klubu",
};

/** Ekran startowy roli po zalogowaniu. */
export const ROLE_HOME: Record<Role, string> = {
  MIESZKANIEC: "/obiekty", // plan B: rezerwacja w przeglądarce
  DYREKTOR: "/dyrektor",
  OPERATOR: "/operator",
  TRENER: "/trener",
};

/** Nazwa w nagłówku panelu: rola personelu (trener z klubem) albo e-mail mieszkańca. Bez kolumny w bazie. */
export function displayName(a: { email: string; role: string; clubName: string | null }): string {
  if (a.role === ROLE.TRENER && a.clubName) return `Trener, ${a.clubName}`;
  return isRole(a.role) && a.role !== ROLE.MIESZKANIEC ? ROLE_LABEL[a.role] : a.email;
}

/**
 * Konta demo zakładane przez seed i `npm run db:staff` (prisma/staff.ts), hasło DEMO_PASSWORD.
 * Przyciski „Szybkie logowanie” logują na nie bez hasła, ale tylko przy DEMO_QUICK_LOGIN=1 (src/auth.ts).
 * Domena .test nie przyjmuje poczty, więc żaden mail tam nie trafi.
 */
export const DEMO_ACCOUNTS: { email: string; role: Role; clubName: string | null }[] = [
  { email: "dyrektor@lubsport.test", role: ROLE.DYREKTOR, clubName: null },
  { email: "operator@lubsport.test", role: ROLE.OPERATOR, clubName: null },
  { email: "trener@lubsport.test", role: ROLE.TRENER, clubName: "KS Siatkarz" },
  // Plan B na prezentację: rezerwacja w przeglądarce, gdyby emulator albo iPad padły.
  { email: "anna@lubsport.test", role: ROLE.MIESZKANIEC, clubName: null },
];

/** Konto demo dla roli (szybkie logowanie). */
export const demoAccountFor = (role: Role) => DEMO_ACCOUNTS.find((a) => a.role === role) ?? null;
