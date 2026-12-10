"use client";
// Widok płatności. Stan rezerwacji zawsze z serwera (GET co 2 s), bo to serwer decyduje o wygaśnięciu.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { parseDate } from "@/lib/slots";

interface ReservationView {
  id: number;
  status: "OCZEKUJE" | "OPLACONA" | "WYGASLA" | "ANULOWANA" | "ZAKONCZONA";
  expiresAt: string;
  pin: string | null;
  facility: { id: string; name: string; school: string; locks: { id: string; name: string }[] };
  date: string;
  from: string;
  to: string;
  price: number;
  userName: string;
}

const POLL_MS = 2000;

const formatDate = (date: string) =>
  parseDate(date).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });

const formatLeft = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function PaymentView({ id }: { id: string }) {
  const [r, setR] = useState<ReservationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/reservations/${id}`, { cache: "no-store" });
      if (res.status === 404) return setNotFound(true);
      if (!res.ok) throw new Error(String(res.status));
      setR(await res.json());
      setOffline(false);
    } catch {
      setOffline(true); // spróbujemy przy następnym odpytaniu
    }
  }, [id]);

  // Pierwsze pobranie + odpytywanie, dopóki rezerwacja czeka na płatność.
  const waiting = r === null || r.status === "OCZEKUJE";
  useEffect(() => {
    if (!waiting || notFound) return;
    const first = setTimeout(load, 0);
    const poll = setInterval(load, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [waiting, notFound, load]);

  // Zegar do odliczania (co 250 ms, żeby sekundy nie przeskakiwały).
  useEffect(() => {
    if (r?.status !== "OCZEKUJE") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [r?.status]);

  async function act(action: "pay" | "abandon") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/reservations/${id}/${action}`, { method: "POST" });
      const body = await res.json();
      if (res.ok) setR(body);
      else {
        setError(body.error ?? "Coś poszło nie tak. Odśwież stronę.");
        await load();
      }
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj jeszcze raz.");
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return (
      <Shell>
        <Message tone="danger" title="Nie ma takiej rezerwacji">
          Sprawdź adres albo zarezerwuj termin od nowa.
        </Message>
        <BackLink />
      </Shell>
    );
  }
  if (!r) {
    return (
      <Shell>
        <p className="text-sm text-muted" role="status">
          {offline ? "Brak połączenia z serwerem. Próbuję ponownie…" : "Wczytywanie rezerwacji…"}
        </p>
      </Shell>
    );
  }

  const leftMs = new Date(r.expiresAt).getTime() - now;
  const expiredLocally = r.status === "OCZEKUJE" && leftMs <= 0;

  return (
    <Shell>
      <section className="panel p-5">
        <h1 className="text-base font-semibold">{r.facility.name}</h1>
        <p className="text-sm text-muted">{r.facility.school}</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
          <dt className="text-muted">Termin</dt>
          <dd>
            {formatDate(r.date)}, {r.from}–{r.to}
          </dd>
          <dt className="text-muted">Rezerwujący</dt>
          <dd>{r.userName}</dd>
          <dt className="text-muted">{r.status === "OPLACONA" || r.status === "ZAKONCZONA" ? "Zapłacono" : "Cena"}</dt>
          <dd className="font-semibold">{r.price} zł</dd>
        </dl>
      </section>

      {r.status === "OCZEKUJE" && (
        <section className="panel p-5">
          <div className="flex items-center gap-2 text-sm">
            <Icon name="clock" className={leftMs < 15_000 ? "text-danger" : "text-warn"} />
            {expiredLocally ? (
              <span className="text-muted">Czas minął, sprawdzam rezerwację…</span>
            ) : (
              <span>
                Termin trzymamy dla Ciebie jeszcze{" "}
                <span className="font-mono font-semibold" aria-live="off">
                  {formatLeft(leftMs)}
                </span>
              </span>
            )}
          </div>
          <p className="mt-2 text-sm text-muted">
            Płatność jest symulowana. Kod wejścia powstaje dopiero po opłaceniu.
          </p>
          {offline && !error && (
            <p role="status" className="mt-3 text-sm text-warn">
              Brak połączenia z serwerem. Próbuję ponownie…
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={busy || expiredLocally} onClick={() => act("pay")}>
              Zapłać {r.price} zł
            </button>
            <button className="btn btn-secondary" disabled={busy || expiredLocally} onClick={() => act("abandon")}>
              Porzuć
            </button>
          </div>
        </section>
      )}

      {(r.status === "OPLACONA" || r.status === "ZAKONCZONA") && r.pin && (
        // TODO(B): podmienić na <Bilet …/> z src/components/Bilet.tsx, gdy będzie gotowy (te same dane).
        <TicketFallback
          pin={r.pin}
          facilityName={r.facility.name}
          date={r.date}
          from={r.from}
          to={r.to}
          locks={r.facility.locks.map((l) => l.name)}
          finished={r.status === "ZAKONCZONA"}
        />
      )}

      {r.status === "WYGASLA" && (
        <>
          <Message tone="neutral" title="Rezerwacja wygasła, slot wrócił do puli">
            Rezerwacja nie została opłacona, więc nie powstał dla niej żaden kod. Możesz wybrać termin jeszcze raz.
          </Message>
          <BackLink facilityId={r.facility.id} />
        </>
      )}

      {r.status === "ANULOWANA" && (
        <>
          <Message tone="danger" title="Szkoła anulowała tę rezerwację">
            W tym terminie obiekt jest potrzebny szkole. Kod wejścia został unieważniony.
          </Message>
          <BackLink facilityId={r.facility.id} />
        </>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-8">
      <p className="text-[17px] font-semibold">LubSport</p>
      {children}
    </main>
  );
}

function Message({ tone, title, children }: { tone: "neutral" | "danger"; title: string; children: React.ReactNode }) {
  return (
    <section className={`panel anim-rise p-5 ${tone === "danger" ? "border-danger" : ""}`} role="status">
      <h2 className={`flex items-center gap-2 text-base font-semibold ${tone === "danger" ? "text-danger" : ""}`}>
        <Icon name={tone === "danger" ? "alert" : "clock"} />
        {title}
      </h2>
      <p className="mt-1 text-sm text-ink-soft">{children}</p>
    </section>
  );
}

function BackLink({ facilityId }: { facilityId?: string }) {
  return (
    <Link className="btn btn-secondary self-start" href={facilityId ? `/obiekty/${facilityId}` : "/"}>
      {facilityId ? "Wybierz inny termin" : "Wróć na start"}
    </Link>
  );
}

/** Tymczasowy bilet, dopóki B nie dostarczy komponentu Bilet. */
function TicketFallback(p: {
  pin: string;
  facilityName: string;
  date: string;
  from: string;
  to: string;
  locks: string[];
  finished: boolean;
}) {
  return (
    <section className="panel anim-rise p-5 text-center" aria-label="Bilet">
      <p className="flex items-center justify-center gap-2 text-sm font-semibold text-ok">
        <Icon name="check" />
        {p.finished ? "Rezerwacja zakończona" : "Opłacono. Twój kod wejścia"}
      </p>
      <p className="mt-3 font-mono text-5xl font-semibold tracking-[0.2em]">{p.pin}</p>
      <p className="mt-3 text-sm">
        {p.facilityName} · {formatDate(p.date)}, {p.from}–{p.to}
      </p>
      <p className="mt-1 text-sm text-muted">Otwiera: {p.locks.join(", ")}</p>
      <p className="mt-3 text-xs text-muted">Kod działa tylko w tym terminie, także gdy zamek nie ma zasięgu.</p>
    </section>
  );
}
