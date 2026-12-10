"use client";
// Pasek u góry ekranów mieszkańca i dyrektora: nazwa aplikacji, kto jest zalogowany, zmiana roli.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useUserName } from "@/lib/use-browser-state";

export default function ResidentHeader({
  home = "/",
}: {
  home?: string;
}) {
  const name = useUserName();
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href={home} className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-md border border-line-strong text-ink">
            <Icon name="ticket" size={19} />
          </span>
          <span className="text-[17px] font-bold tracking-tight">LubSport</span>
          <span className="hidden text-sm text-muted sm:inline">
            MOSiR Lublin
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-1">
          {name && (
            <Link href="/moje" className="btn btn-quiet" aria-label="Moje rezerwacje">
              <Icon name="ticket" size={16} />
              {/* Na telefonie sama ikona, żeby pasek zmieścił się z imieniem i zmianą roli. */}
              <span className="hidden sm:inline">Moje rezerwacje</span>
            </Link>
          )}
          {name && (
            <span className="flex items-center gap-1.5 rounded-full bg-subtle px-3 py-1 text-sm font-medium">
              <Icon name="user" size={15} className="text-muted" />
              {name}
            </span>
          )}
          <Link href="/" className="btn btn-quiet">
            {name ? (
              <>
                {/* Na telefonie krócej, żeby pasek się zmieścił. */}
                <span className="sm:hidden">Zmień</span>
                <span className="hidden sm:inline">Zmień rolę</span>
              </>
            ) : (
              "Zaloguj się"
            )}
          </Link>
        </div>
      </div>
    </header>
  );
}
