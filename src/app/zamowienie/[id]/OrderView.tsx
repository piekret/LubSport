"use client";
// Widok zamówienia. Stan zawsze z serwera (GET co 2 s), bo to serwer decyduje o wygaśnięciu.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Bilet from "@/components/Bilet";
import { FacilityPlan, facilityTheme, typeLabelFor } from "@/components/FacilityPlan";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon } from "@/components/ui/Icon";
import { plural } from "@/lib/operator";
import { parseDate } from "@/lib/slots";

interface OrderItem {
  id: number;
  date: string;
  from: string;
  to: string;
  price: number;
  status: "OCZEKUJE" | "OPLACONA" | "WYGASLA" | "ANULOWANA" | "ZAKONCZONA";
  pin: string | null;
}

interface Order {
  id: string;
  status: "OCZEKUJE" | "OPLACONA" | "WYGASLA" | "ANULOWANA";
  expiresAt: string;
  userName: string;
  total: number;
  facility: { id: string; name: string; type: string; school: string; locks: { id: string; name: string }[] };
  items: OrderItem[];
}

const POLL_MS = 2000;

const dzien = (date: string) =>
  parseDate(date).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function OrderView({ id }: { id: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  // Pełny czas na płatność (do paska): pierwsza zmierzona wartość „ile zostało”.
  const [totalMs, setTotalMs] = useState<number | null>(null);
  // Czy to klient kliknął „Porzuć” (wtedy inny tekst niż przy wygaśnięciu czasu).
  const [abandoned, setAbandoned] = useState(false);

  // Wyjście ze strony bez zapłaty (Zmień rolę, logo, Wstecz, zamknięcie karty) porzuca zamówienie,
  // żeby terminy od razu wróciły do puli, a nie dopiero po upływie czasu na płatność.
  // Ref, bo sprzątanie efektu widzi tylko stan z chwili, gdy efekt powstał.
  const statusRef = useRef<Order["status"] | null>(null);
  useEffect(() => {
    statusRef.current = order?.status ?? null;
  }, [order?.status]);
  useEffect(() => {
    const porzuc = () => {
      if (statusRef.current !== "OCZEKUJE") return;
      statusRef.current = null;
      fetch(`/api/orders/${id}/abandon`, { method: "POST", keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", porzuc);
    return () => {
      window.removeEventListener("pagehide", porzuc);
      porzuc();
    };
  }, [id]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${id}`, { cache: "no-store" });
      if (res.status === 404) return setNotFound(true);
      if (!res.ok) throw new Error(String(res.status));
      const o: Order = await res.json();
      setOrder(o);
      setOffline(false);
      setTotalMs((t) => t ?? Math.max(1, new Date(o.expiresAt).getTime() - Date.now()));
    } catch {
      setOffline(true); // spróbujemy przy następnym odpytaniu
    }
  }, [id]);

  // Pierwsze pobranie + odpytywanie, dopóki zamówienie czeka na płatność.
  const waiting = order === null || order.status === "OCZEKUJE";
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
    if (order?.status !== "OCZEKUJE") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [order?.status]);

  async function act(action: "pay" | "abandon") {
    setBusy(true);
    setError(null);
    // W trakcie płacenia nie porzucamy zamówienia przy wyjściu ze strony.
    if (action === "pay") statusRef.current = null;
    try {
      const res = await fetch(`/api/orders/${id}/${action}`, { method: "POST" });
      const body = await res.json();
      if (res.ok) {
        setOrder(body);
        if (action === "abandon") setAbandoned(true);
      }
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
        <Notice tone="danger" title="Nie ma takiego zamówienia">
          Sprawdź adres albo wybierz terminy od nowa.
        </Notice>
        <Link className="btn btn-secondary self-start" href="/obiekty">
          Wróć do obiektów
        </Link>
      </Shell>
    );
  }
  if (!order) {
    return (
      <Shell>
        <div className="panel h-72 animate-pulse bg-subtle" aria-hidden />
        <p className="sr-only" role="status">
          {offline ? "Brak połączenia z serwerem. Próbuję ponownie…" : "Wczytywanie zamówienia…"}
        </p>
      </Shell>
    );
  }

  const typ = facilityTheme(order.facility.type);
  const leftMs = new Date(order.expiresAt).getTime() - now;
  const expiredLocally = order.status === "OCZEKUJE" && leftMs <= 0;
  const progress = totalMs ? Math.min(1, Math.max(0, leftMs / totalMs)) : 1;
  const paid = order.status === "OPLACONA";
  const tickets = order.items.filter((i) => i.pin && (i.status === "OPLACONA" || i.status === "ZAKONCZONA"));
  const cancelled = order.items.filter((i) => i.status === "ANULOWANA");
  const locks = order.facility.locks.map((l) => l.name);

  return (
    <Shell>
      {/* Podsumowanie zamówienia */}
      <section className="panel overflow-hidden">
        <FacilityPlan type={order.facility.type} className={"block h-24 w-full border-b border-line " + typ.bg} />
        <div className="p-5">
          {typeLabelFor(order.facility.name, order.facility.type) && (
            <p className={"text-sm font-semibold " + typ.text}>{typeLabelFor(order.facility.name, order.facility.type)}</p>
          )}
          <h1 className="text-2xl leading-tight font-bold tracking-tight">{order.facility.name}</h1>
          <p className="text-sm text-muted">{order.facility.school}</p>

          <ul className="mt-5 divide-y divide-line border-y border-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2.5 text-sm">
                <Icon name="calendar" size={16} className="text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="first-letter:uppercase">{dzien(i.date)}</span>
                  <span className="ml-2 font-mono">
                    {i.from}–{i.to}
                  </span>
                </span>
                {i.status === "ANULOWANA" ? (
                  <span className="badge badge-danger">Anulowany</span>
                ) : i.status === "ZAKONCZONA" ? (
                  <span className="badge badge-neutral">Zakończony</span>
                ) : (
                  <span className="font-semibold">{i.price} zł</span>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-sm text-muted">
              {paid ? "Zapłacono" : "Do zapłaty"}, {order.userName}
            </span>
            <span className="text-2xl font-bold">{order.total} zł</span>
          </div>
        </div>

        {order.status === "OCZEKUJE" && (
          <div className="border-t border-line bg-subtle p-5">
            <div className="flex items-center gap-2 text-sm">
              <Icon name="clock" className={leftMs < 15_000 ? "text-danger" : "text-warn"} />
              {expiredLocally ? (
                <span className="text-muted">Czas minął, sprawdzam zamówienie…</span>
              ) : (
                <span>
                  Terminy trzymamy dla Ciebie jeszcze{" "}
                  <span className="font-mono font-semibold" aria-live="off">
                    {mmss(leftMs)}
                  </span>
                </span>
              )}
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-line" aria-hidden>
              <div
                className={"h-full origin-left transition-transform duration-300 ease-linear " + (leftMs < 15_000 ? "bg-danger" : "bg-ink")}
                style={{ transform: `scaleX(${progress})` }}
              />
            </div>
            <p className="mt-3 text-sm text-muted">Płatność jest symulowana. Kody wejścia powstają dopiero po opłaceniu.</p>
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
              <button className="btn btn-primary h-11 flex-1 px-5 sm:flex-none" disabled={busy || expiredLocally} onClick={() => act("pay")}>
                Zapłać {order.total} zł
              </button>
              <button className="btn btn-secondary h-11" disabled={busy || expiredLocally} onClick={() => act("abandon")}>
                Porzuć
              </button>
            </div>
          </div>
        )}
      </section>

      {paid && tickets.length > 0 && (
        <section aria-labelledby="bilety" className="flex flex-col gap-4">
          <h2 id="bilety" className="flex items-center gap-2 font-semibold">
            <Icon name="ticket" size={18} />
            {tickets.length === 1
              ? "Twój kod wejścia"
              : `${tickets.length} ${plural(tickets.length, "kod", "kody", "kodów")} wejścia, po jednym na każdy blok godzin`}
          </h2>
          {tickets.map((i) => (
            <Bilet
              key={i.id}
              pin={i.pin!}
              facilityName={order.facility.name}
              date={i.date}
              from={i.from}
              to={i.to}
              locks={locks}
              finished={i.status === "ZAKONCZONA"}
            />
          ))}
        </section>
      )}

      {cancelled.length > 0 && (
        <Notice tone="danger" title={`Szkoła anulowała ${cancelled.length === 1 ? "jeden termin" : "część terminów"}`}>
          W tym czasie obiekt jest potrzebny szkole. Kody tych terminów zostały unieważnione.
        </Notice>
      )}

      {order.status === "WYGASLA" && (
        <>
          {abandoned ? (
            <Notice tone="neutral" title="Zamówienie porzucone, terminy wróciły do puli">
              Zamówienie zostało porzucone przed zapłatą, więc nie powstał żaden kod. Terminy są znowu wolne.
            </Notice>
          ) : (
            <Notice tone="neutral" title="Zamówienie wygasło, terminy wróciły do puli">
              Zamówienie nie zostało opłacone, więc nie powstał żaden kod. Możesz wybrać terminy jeszcze raz.
            </Notice>
          )}
          <Link className="btn btn-secondary self-start" href={`/obiekty/${order.facility.id}`}>
            <Icon name="arrowLeft" size={16} />
            Wybierz terminy
          </Link>
        </>
      )}

      {paid && (
        <Link className="btn btn-quiet self-start" href="/obiekty">
          <Icon name="arrowLeft" size={16} />
          Zarezerwuj coś jeszcze
        </Link>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ResidentHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-4 py-8">{children}</main>
    </>
  );
}

function Notice({ tone, title, children }: { tone: "neutral" | "danger"; title: string; children: React.ReactNode }) {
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
