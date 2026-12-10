// Nagłówek panelu placówki: pasek systemu w granacie i ścieżka nawigacji.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export default function DirectorHeader() {
  return (
    <header>
      <div className="bg-civic text-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-5 sm:px-8">
          <Link href="/dyrektor" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-white/40">
              <Icon name="school" size={20} />
            </span>
            <span className="text-[17px] font-bold tracking-tight">LubSport</span>
          </Link>
          <span className="hidden h-6 w-px bg-white/30 sm:block" aria-hidden />
          <span className="hidden text-[15px] text-white/85 sm:block">Panel placówki</span>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="flex items-center gap-2 px-2">
              <Icon name="user" size={16} className="text-white/75" />
              Dyrektor
            </span>
            <Link
              href="/"
              className="rounded-[var(--radius-control)] border border-white/35 px-3 py-1.5 font-medium transition-colors hover:bg-white/10"
            >
              Wyloguj
            </Link>
          </div>
        </div>
      </div>
      <nav aria-label="Ścieżka" className="border-b border-line bg-surface">
        <ol className="mx-auto flex h-11 w-full max-w-6xl items-center gap-2 px-5 text-sm text-muted sm:px-8">
          <li>
            <Link href="/" className="hover:text-ink hover:underline">
              Strona główna
            </Link>
          </li>
          <li aria-hidden>
            <Icon name="chevronRight" size={14} />
          </li>
          <li>Panel placówki</li>
          <li aria-hidden>
            <Icon name="chevronRight" size={14} />
          </li>
          <li aria-current="page" className="font-medium text-ink">
            Wydarzenia i blokady
          </li>
        </ol>
      </nav>
    </header>
  );
}
