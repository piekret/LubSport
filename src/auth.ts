// Logowanie na stronie (Auth.js / next-auth v5): personel (dyrektor, operator, trener) i plan B mieszkańca.
// Sesja to JWT w ciasteczku httpOnly (szyfrowane AUTH_SECRET), bez tabel w bazie.
//
// Dlaczego basePath /api/staff-auth, a nie domyślne /api/auth: pod /api/auth/* działa już logowanie
// aplikacji mobilnej (token Bearer, src/app/api/auth/*). Oba systemy korzystają z tej samej tabeli Account
// i tych samych haseł (scrypt z src/lib/password.ts); API rozpoznaje konto z obu (src/lib/session.ts).
//
// Zmienne środowiskowe (.env.example):
//   AUTH_SECRET          wymagany w produkcji (`npx auth secret` albo `openssl rand -base64 33`)
//   AUTH_TRUST_HOST=true za reverse proxy (nginx) na VPS
//   DEMO_QUICK_LOGIN=1   włącza przyciski „Szybkie logowanie” (logowanie na konto demo bez hasła)
import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { normalizeEmail } from "@/lib/account";
import { verifyPassword } from "@/lib/password";
import { db } from "@/lib/db";
import { emailVerificationRequired } from "@/lib/mail";
import { clientIp, loginLimit } from "@/lib/rate-limit";
import { demoAccountFor, displayName, isRole, ROLE, type Role } from "@/lib/roles";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: Role; clubName: string | null } & DefaultSession["user"];
  }
  interface User {
    role?: Role;
    clubName?: string | null;
  }
}

// next-auth/jwt tylko przekazuje typy z @auth/core/jwt, więc rozszerzamy moduł źródłowy.
declare module "@auth/core/jwt" {
  interface JWT {
    accountId?: string;
    role?: Role;
    clubName?: string | null;
  }
}

/** Czy przyciski szybkiego logowania są włączone (tylko na demo, nigdy na publicznym serwerze po hackathonie). */
export const quickLoginEnabled = () => process.env.DEMO_QUICK_LOGIN === "1";

type AccountRow = { id: number; email: string; role: string; clubName: string | null };

const toUser = (a: AccountRow) => ({
  id: String(a.id),
  email: a.email,
  name: displayName(a),
  role: isRole(a.role) ? a.role : ROLE.MIESZKANIEC,
  clubName: a.clubName,
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  basePath: "/api/staff-auth",
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 }, // jedna zmiana w pracy; potem logowanie od nowa
  pages: { signIn: "/" },
  providers: [
    // E-mail i hasło: te same konta i hasła co w aplikacji mobilnej.
    Credentials({
      id: "haslo",
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        const email = normalizeEmail(credentials?.email);
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        if (!email || !password) return null;
        // Te same limity co POST /api/auth/login (IP + adres, sam adres, samo IP), potem odmowa.
        const ip = clientIp(request);
        if (!loginLimit.check(ip, email).ok) return null;
        let account = await db.account.findUnique({ where: { email } });
        if (!account || !(await verifyPassword(password, account.passwordHash))) {
          loginLimit.fail(ip, email);
          return null;
        }
        if (!account.verifiedAt) {
          // Konto czeka na kod z maila. Bez potwierdzania maili (src/lib/mail.ts) potwierdzamy je tutaj.
          if (emailVerificationRequired()) {
            loginLimit.fail(ip, email);
            return null;
          }
          account = await db.account.update({ where: { id: account.id }, data: { verifiedAt: new Date() } });
        }
        return toUser(account);
      },
    }),
    // Szybkie logowanie na demo: konto demo danej roli bez hasła. Wyłączone, gdy DEMO_QUICK_LOGIN != 1.
    Credentials({
      id: "demo",
      credentials: { role: {} },
      async authorize(credentials) {
        if (!quickLoginEnabled()) return null;
        const role = credentials?.role;
        if (!isRole(role)) return null;
        const demo = demoAccountFor(role);
        if (!demo) return null;
        const account = await db.account.findUnique({ where: { email: demo.email } });
        return account?.verifiedAt ? toUser(account) : null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.accountId = user.id;
        token.role = user.role;
        token.clubName = user.clubName ?? null;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.accountId ?? "";
      session.user.role = token.role ?? ROLE.MIESZKANIEC;
      session.user.clubName = token.clubName ?? null;
      return session;
    },
  },
});
