"use client";
// Pasek u góry ekranów mieszkańca: obiekty, moje rezerwacje, zalogowane konto i wylogowanie. Właściciel: B.
// Na telefonie przy linkach zostają same ikony, żeby pasek zmieścił się z adresem e-mail.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { logout, useAccount } from "@/lib/use-account";
import { Logo } from "@/components/Logo";

export default function ResidentHeader({
  home = "/",
}: {
  home?: string;
}) {
  const { status, user } = useAccount();
  const sciezka = usePathname();
  // Personel (np. trener na swoim ekranie) nie rezerwuje, więc nie widzi linków mieszkańca.
  const mieszkaniec = !user || user.role === "MIESZKANIEC";
  const aktywny = (p: string) => (sciezka === p || sciezka.startsWith(p + "/") ? "page" : undefined);
  // Po zalogowaniu wracamy tam, skąd ktoś przyszedł, ale nie na sam formularz konta ani na stronę startową.
  const logowanie =
    sciezka === "/" || sciezka.startsWith("/konto")
      ? "/konto/logowanie"
      : `/konto/logowanie?next=${encodeURIComponent(sciezka)}`;

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href={home} className="flex shrink-0 items-center gap-3" aria-label="LubSport, strona startowa">
          <Logo height={30} priority />
          {/* Na telefonie samo logo: z nazwą pasek nie mieści linków i adresu e-mail. */}
          <span className="hidden text-[17px] font-bold tracking-tight sm:inline">LubSport</span>
          <span className="hidden text-sm text-muted lg:inline">MOSiR Lublin</span>
        </Link>
        <nav className="ml-auto flex min-w-0 items-center gap-1" aria-label="Konto">
          {mieszkaniec && (
            <Link href="/obiekty" className="btn btn-quiet aria-[current=page]:bg-subtle" aria-current={aktywny("/obiekty")}>
              <Icon name="mapPin" size={16} />
              <span className="sr-only sm:not-sr-only">Obiekty</span>
            </Link>
          )}
          {user && mieszkaniec && (
            <Link href="/moje" className="btn btn-quiet aria-[current=page]:bg-subtle" aria-current={aktywny("/moje")}>
              <Icon name="ticket" size={16} />
              <span className="sr-only sm:not-sr-only">Moje rezerwacje</span>
            </Link>
          )}
          {user && (
            <span
              className="ml-1 flex min-w-0 items-center gap-1.5 rounded-full bg-subtle px-3 py-1 text-sm font-medium"
              title={user.email ?? undefined}
            >
              <Icon name="user" size={15} className="shrink-0 text-muted" />
              <span className="hidden max-w-[14rem] truncate md:inline">{user.name}</span>
              <span className="sr-only md:hidden">{user.name}</span>
            </span>
          )}
          {user ? (
            <button type="button" className="btn btn-quiet" onClick={() => logout()}>
              Wyloguj
            </button>
          ) : (
            status !== "loading" && (
              <>
                <Link href={logowanie} className="btn btn-quiet">
                  Zaloguj się
                </Link>
                <Link href="/konto/rejestracja" className="btn btn-secondary hidden sm:inline-flex">
                  Załóż konto
                </Link>
              </>
            )
          )}
        </nav>
      </div>
    </header>
  );
}
