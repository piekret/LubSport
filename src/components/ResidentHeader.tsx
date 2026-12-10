"use client";
// Pasek u góry ekranów mieszkańca (plan B w przeglądarce): nazwa aplikacji, zalogowane konto, wylogowanie.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { logout, useAccount } from "@/lib/use-account";

export default function ResidentHeader({
  home = "/",
}: {
  home?: string;
}) {
  const { user } = useAccount();
  const name = user?.name ?? null;
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href={home} className="flex items-center gap-3" aria-label="LubSport, strona startowa">
          <span className="grid size-9 place-items-center rounded-md border border-line-strong text-ink">
            <Icon name="ticket" size={19} />
          </span>
          <span className="text-[17px] font-bold tracking-tight">LubSport</span>
          <span className="hidden text-sm text-muted sm:inline">
            MOSiR Lublin
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-1">
          {/* Rezerwacje ma tylko mieszkaniec; trener i personel ich nie robią. */}
          {name && user?.role === "MIESZKANIEC" && (
            <Link href="/moje" className="btn btn-quiet" aria-label="Moje rezerwacje">
              <Icon name="ticket" size={16} />
              {/* Na telefonie sama ikona, żeby pasek zmieścił się z imieniem i wylogowaniem. */}
              <span className="hidden sm:inline">Moje rezerwacje</span>
            </Link>
          )}
          {name && (
            <span className="flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1 text-sm font-medium">
              <Icon name="user" size={15} className="text-muted" />
              {name}
            </span>
          )}
          {name ? (
            <button type="button" className="btn btn-quiet" onClick={() => logout()}>
              Wyloguj
            </button>
          ) : (
            <Link href="/#logowanie" className="btn btn-quiet">
              Zaloguj się
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
