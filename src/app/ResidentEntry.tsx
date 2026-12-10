"use client";
// Wejście mieszkańca na stronie startowej: logowanie i zakładanie konta (/konto/*). Właściciel: B.
// Zalogowany widzi swoją kartę w StaffLogin („Przejdź do panelu”), więc tu nic nie pokazujemy.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useAccount } from "@/lib/use-account";

export default function ResidentEntry() {
  const { status } = useAccount();
  if (status === "authenticated") return null;
  return (
    <section className="panel p-6" aria-labelledby="mieszkaniec-tytul">
      <h2 id="mieszkaniec-tytul" className="flex items-center gap-2 text-lg font-semibold">
        <Icon name="user" size={19} className="text-muted" />
        Dla mieszkańca
      </h2>
      <p className="mt-1 text-sm text-muted">Rezerwacja, płatność i bilet z kodem, tak jak w aplikacji.</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link href="/konto/logowanie" className="btn btn-primary h-11">
          Zaloguj się
        </Link>
        <Link href="/konto/rejestracja" className="btn btn-secondary h-11">
          Załóż konto
        </Link>
      </div>
    </section>
  );
}
