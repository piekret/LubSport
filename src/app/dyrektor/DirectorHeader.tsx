"use client";
// Nagłówek panelu placówki: pasek systemu w kolorze szkolnej tablicy, zalogowane konto i wylogowanie.
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { logout, useAccount } from "@/lib/use-account";

export default function DirectorHeader() {
  const { user } = useAccount();
  return (
    <header className="bg-board text-white">
      <div>
        <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center gap-4 px-5 sm:px-8">
          <Link href="/dyrektor" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-white/40">
              <Icon name="school" size={20} />
            </span>
            <span className="text-[17px] font-bold tracking-tight">
              LubSport
            </span>
          </Link>
          <span className="hidden h-6 w-px bg-white/30 sm:block" aria-hidden />
          <span className="hidden text-[15px] text-white/85 sm:block">
            Panel placówki
          </span>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden items-center gap-2 px-2 sm:flex">
              <Icon name="user" size={16} className="text-white/75" />
              {user?.name ?? "Dyrektor"}
            </span>
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-[var(--radius-control)] border border-white/35 px-3 py-1.5 font-medium transition-colors hover:bg-white/10"
            >
              Wyloguj
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
