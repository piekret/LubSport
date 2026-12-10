"use client";
// Strażnik paneli: bez logowania odsyła na stronę startową, przy złej roli mówi, gdzie iść.
// To tylko wygoda. Prawdziwą ochronę robi API (requireRole w src/lib/session.ts).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { ROLE_HOME, ROLE_LABEL, type Role } from "@/lib/roles";
import { logout, useAccount } from "@/lib/use-account";

export default function RequireRole({ roles, children }: { roles: readonly Role[]; children: React.ReactNode }) {
  const { status, user } = useAccount();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/#logowanie");
  }, [status, router]);

  if (status === "authenticated" && user && roles.includes(user.role)) return <>{children}</>;

  if (status === "authenticated" && user) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6">
        <section className="panel p-6">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <Icon name="lock" />
            Ten panel jest dla innej roli
          </p>
          <p className="mt-2 text-ink-soft">
            Zalogowane konto: {user.name} ({ROLE_LABEL[user.role].toLowerCase()}).
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={ROLE_HOME[user.role]} className="btn btn-primary h-11">
              Przejdź do swojego panelu
            </Link>
            <button type="button" className="btn btn-secondary h-11" onClick={() => logout()}>
              Wyloguj
            </button>
          </div>
        </section>
      </main>
    );
  }

  // Wczytywanie sesji albo przekierowanie w toku.
  return (
    <main className="flex flex-1 items-center justify-center p-6" role="status">
      <p className="text-lg text-muted">Sprawdzam logowanie…</p>
    </main>
  );
}
