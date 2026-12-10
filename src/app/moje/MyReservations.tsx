"use client";
// Lista rezerwacji zalogowanej osoby: nadchodzące (z biletem), odwołane przez szkołę i minione.
// Odpytujemy co 5 s, żeby odwołanie przez dyrektora (S3) pojawiło się bez odświeżania.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Bilet from "@/components/Bilet";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon } from "@/components/ui/Icon";
import { groupMyReservations, type MyReservation } from "@/lib/my-reservations";
import { startOf } from "@/lib/refund";
import { parseDate } from "@/lib/slots";
import { useAccount } from "@/lib/use-account";

const POLL_MS = 5000;

const dzien = (date: string) =>
  parseDate(date).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });

export default function MyReservations() {
  // Konto z sesji strony (Auth.js). GET /api/me rozpoznaje je po ciasteczku, tak jak aplikację po tokenie.
  const { status } = useAccount();
  const zalogowany = status === "authenticated";
  // Lista i chwila pobrania razem: zegar czytamy dopiero w przeglądarce, nie przy prerenderze.
  const [data, setData] = useState<{ items: MyReservation[]; now: Date } | null>(null);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    if (!zalogowany) return;
    try {
      const res = await fetch("/api/me", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { reservations: MyReservation[] };
      setData({ items: body.reservations, now: new Date() });
      setOffline(false);
    } catch {
      setOffline(true); // spróbujemy przy następnym odpytaniu
    }
  }, [zalogowany]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const poll = setInterval(load, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [load]);

  if (status === "unauthenticated") {
    return (
      <Shell>
        <section className="panel p-5">
          <p className="text-sm text-ink-soft">Zaloguj się, żeby zobaczyć swoje rezerwacje.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/konto/logowanie?next=${encodeURIComponent("/moje")}`} className="btn btn-primary">
              Zaloguj się
            </Link>
            <Link href="/konto/rejestracja" className="btn btn-secondary">
              Załóż konto
            </Link>
          </div>
        </section>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <p className="text-sm text-muted" role="status">
          {offline ? "Brak połączenia z serwerem. Próbuję ponownie…" : "Wczytywanie rezerwacji…"}
        </p>
      </Shell>
    );
  }

  const { upcoming, cancelled, past } = groupMyReservations(data.items, data.now);
  const empty = upcoming.length + cancelled.length + past.length === 0;

  return (
    <Shell>
      {offline && (
        <p role="status" className="text-sm text-warn">
          Brak połączenia z serwerem. Próbuję ponownie…
        </p>
      )}

      {empty && (
        <section className="panel p-5">
          <p className="text-sm text-ink-soft">Nie masz jeszcze żadnych rezerwacji.</p>
          <Link href="/obiekty" className="btn btn-primary mt-4">
            Wybierz obiekt
          </Link>
        </section>
      )}

      {upcoming.length > 0 && (
        <Section title="Nadchodzące">
          {upcoming.map((r) =>
            r.pin ? (
              <div key={r.id} className="flex flex-col gap-2">
                <Bilet
                  pin={r.pin}
                  facilityName={r.facility.name}
                  date={r.date}
                  from={r.from}
                  to={r.to}
                  locks={r.facility.locks.map((l) => l.name)}
                />
                {/* Odwołać można tylko przed startem; ile wraca, pokazuje ekran odwołania (src/lib/refund.ts). */}
                {r.status === "OPLACONA" && startOf(r.date, r.from) > data.now && (
                  <Link href={`/moje/odwolaj/${r.id}`} className="btn btn-quiet self-end text-sm">
                    <Icon name="close" size={15} />
                    Odwołaj rezerwację
                  </Link>
                )}
              </div>
            ) : (
              <section key={r.id} className="panel p-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-warn">
                  <Icon name="clock" size={16} />
                  Czeka na płatność
                </p>
                <p className="mt-1 text-base font-semibold">{r.facility.name}</p>
                <p className="text-sm first-letter:uppercase">
                  {dzien(r.date)}, {r.from}–{r.to}
                </p>
                {/* Nieopłacone rezerwacje powstają tylko z zamówień, więc orderId jest zawsze. */}
                {r.orderId && (
                  <Link href={"/zamowienie/" + r.orderId} className="btn btn-primary mt-4">
                    Dokończ płatność
                  </Link>
                )}
              </section>
            ),
          )}
        </Section>
      )}

      {cancelled.length > 0 && (
        <Section title="Odwołane przez szkołę">
          {cancelled.map((r) => (
            <section key={r.id} className="panel anim-rise border-danger p-5" role="status">
              <h3 className="flex items-center gap-2 text-base font-semibold text-danger">
                <Icon name="school" />
                {r.facility.name}
              </h3>
              <p className="mt-1 text-sm first-letter:uppercase">
                {dzien(r.date)}, {r.from}–{r.to}
              </p>
              <p className="mt-2 text-sm text-ink-soft">
                Szkoła potrzebuje obiektu w tym czasie. Kod wejścia został unieważniony, a {r.price} zł wraca na
                Twoje konto.
              </p>
              <Link href={"/obiekty/" + r.facility.id} className="btn btn-secondary mt-4">
                Wybierz inny termin
                <Icon name="arrowRight" size={16} />
              </Link>
            </section>
          ))}
        </Section>
      )}

      {past.length > 0 && (
        <Section title="Minione">
          <ul className="panel divide-y divide-line">
            {past.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <span>
                  <span className="font-semibold">{r.facility.name}</span>
                  <span className="block text-muted first-letter:uppercase">
                    {dzien(r.date)}, {r.from}–{r.to}
                  </span>
                </span>
                <span className={"badge " + (r.status === "ANULOWANA" ? "badge-danger" : "badge-neutral")}>
                  {r.status === "ANULOWANA" ? "Odwołana" + (r.refund != null ? ` · zwrot ${r.refund} zł` : "") : "Zakończona"}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ResidentHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-8">
        <h1 className="text-[28px] leading-tight font-bold tracking-tight">Moje rezerwacje</h1>
        {children}
      </main>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="text-sm font-semibold text-muted">{title}</h2>
      {children}
    </section>
  );
}
