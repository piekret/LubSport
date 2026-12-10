"use client";
// Synchronizacja zamków przez hotspot dyrektora. Właściciel: A.
// Dyrektor włącza hotspot w telefonie, zamek pobiera plan i go potwierdza (POST /api/locks/:id/sync/ack).
// Tu widać czas ostatniej POTWIERDZONEJ synchronizacji każdego zamka; odświeżanie co 3 s.
// Dane: GET /api/facilities/:id/locks.
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import type { FacilityLocks } from "@/app/api/facilities/[id]/locks/route";

const POLL_MS = 3000;

/** „dziś, 14:55”, „wczoraj, 9:05”, „12 gru, 14:55”. */
function syncLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return `dziś, ${time}`;
  if (diff === 1) return `wczoraj, ${time}`;
  return `${d.toLocaleDateString("pl-PL", { day: "numeric", month: "short" })}, ${time}`;
}

export default function LockSync({ facilityId }: { facilityId: string }) {
  // `now` zapisujemy razem z danymi: bez `new Date()` w stanie początkowym (prerender, Cache Components).
  const [data, setData] = useState<{ key: string; body: FacilityLocks; now: Date } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/facilities/${encodeURIComponent(facilityId)}/locks`, { cache: "no-store" })
        .then(async (res) => {
          const body = await res.json().catch(() => null);
          if (!alive) return;
          if (!res.ok) {
            setError(body?.error ?? "Nie udało się pobrać zamków.");
            return;
          }
          setData({ key: facilityId, body, now: new Date() });
          setError(null);
        })
        .catch(() => alive && setError("Brak połączenia z serwerem."));
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [facilityId]);

  const current = data?.key === facilityId ? data : null;
  const planChangedAt = current?.body.planChangedAt ? Date.parse(current.body.planChangedAt) : null;

  return (
    <section
      aria-labelledby="zamki"
      className="rounded-[var(--radius-panel)] border border-line bg-subtle px-4 py-3.5 sm:px-5"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:gap-8">
        <div className="md:max-w-sm">
          <h2 id="zamki" className="flex items-center gap-2 text-[15px] font-semibold">
            <Icon name="signal" size={16} />
            Synchronizacja zamków
          </h2>
          <p className="mt-1 text-[13px] text-muted">
            Włącz hotspot w ustawieniach telefonu. Gdy czas synchronizacji zamka się zaktualizuje, możesz wyłączyć
            hotspot.
          </p>
        </div>

        {current === null ? (
          error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : (
            <div className="h-10 flex-1 animate-pulse rounded bg-line/50" aria-hidden />
          )
        ) : (
          <ul className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6" aria-live="polite">
            {current.body.locks.map((l) => {
              const synced = l.lastSyncAt ? Date.parse(l.lastSyncAt) : null;
              const stale = synced !== null && planChangedAt !== null && planChangedAt > synced;
              return (
                <li key={l.id} className="text-sm">
                  <span className="font-semibold">{l.name}</span>
                  <span className="text-muted"> · </span>
                  {l.lastSyncAt ? (
                    <span className="tabular-nums">{syncLabel(l.lastSyncAt, current.now)}</span>
                  ) : (
                    <span className="text-muted">Brak synchronizacji</span>
                  )}
                  {stale && (
                    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-warn-bg px-2 py-0.5 text-[12px] font-semibold text-warn">
                      Zamek ma stary plan
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
