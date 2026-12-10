// Wspólny układ ekranów konta mieszkańca (/konto/*): nagłówek, wąska karta z tytułem i wstępem. Właściciel: B.
import ResidentHeader from "@/components/ResidentHeader";
import { Icon } from "@/components/ui/Icon";

export default function KontoShell({
  title,
  lead,
  children,
}: {
  title: string;
  lead: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <ResidentHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
        <section className="panel p-6 sm:p-8">
          <h1 className="text-[28px] leading-tight font-bold tracking-tight">{title}</h1>
          <p className="mt-2 text-[15px] text-ink-soft">{lead}</p>
          <div className="mt-6">{children}</div>
        </section>
      </main>
    </>
  );
}

/** Komunikat pod formularzem: błąd (czerwony), informacja (zielony). Czytnik ekranu ogłasza go od razu. */
export function Komunikat({ tone, children }: { tone: "blad" | "ok"; children: React.ReactNode }) {
  return tone === "blad" ? (
    <p role="alert" className="flex items-start gap-2 text-sm text-danger">
      <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  ) : (
    <p role="status" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-ok-bg px-3 py-2 text-sm text-ok">
      <Icon name="check" size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Odpowiedź API z polem `error` (kontrakt /api/auth/*); przy braku JSON-a zwykły komunikat. */
export async function bladZOdpowiedzi(res: Response, domyslny: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
  return typeof body?.error === "string" ? body.error : domyslny;
}
