"use client";
// Ekran dyspozytora. Odpytuje API operatora co 3 s.
// Dopóki endpointy D nie odpowiadają, pokazuje dane przykładowe z wyraźną informacją o tym.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { facilityTheme } from "@/components/FacilityPlan";
import { BatteryIcon, Icon } from "@/components/ui/Icon";
import {
  isOnline,
  plural,
  timeAgo,
  toClock,
  type IssuedCode,
  type OperatorAlert,
  type OperatorFacility,
  type OperatorOverview,
  toOverview,
} from "@/lib/operator";
import DoorCheck from "./DoorCheck";

const POLL_MS = 3000;
const LOW_BATTERY = 20;

// ——— dane przykładowe (gdy API D jeszcze nie działa) ————————————————
const MOCK_OVERVIEW: OperatorOverview = {
  facilities: [
    {
      id: "basen-1",
      name: "Basen",
      type: "basen",
      school: "Szkoła Podstawowa A",
      currentReservation: null,
      locks: [
        {
          id: "basen-1-kolowrot",
          name: "Kołowrót",
          battery: 100,
          lastSyncAt: null,
        },
        {
          id: "basen-1-szafka",
          name: "Szafka",
          battery: 100,
          lastSyncAt: null,
        },
      ],
    },
    {
      id: "orlik-husarska",
      name: "Orlik przy Husarskiej",
      type: "orlik",
      school: "Szkoła Podstawowa B",
      currentReservation: { userName: "Anna", from: "19:00", to: "20:00" },
      locks: [
        {
          id: "orlik-husarska-brama",
          name: "Brama",
          battery: 100,
          lastSyncAt: null,
        },
        {
          id: "orlik-husarska-zaplecze-sanitarne",
          name: "Zaplecze sanitarne",
          battery: 100,
          lastSyncAt: null,
        },
      ],
    },
    {
      id: "orlik-2",
      name: "Orlik 2",
      type: "orlik",
      school: "Szkoła Podstawowa C",
      currentReservation: null,
      locks: [
        { id: "orlik-2-brama", name: "Brama", battery: 18, lastSyncAt: null },
        {
          id: "orlik-2-zaplecze-sanitarne",
          name: "Zaplecze sanitarne",
          battery: 100,
          lastSyncAt: null,
        },
      ],
    },
    {
      id: "sala-1",
      name: "Sala gimnastyczna 1",
      type: "sala",
      school: "Szkoła Podstawowa D",
      currentReservation: null,
      locks: [
        {
          id: "sala-1-wejscie",
          name: "Wejście",
          battery: 100,
          lastSyncAt: null,
        },
        {
          id: "sala-1-szatnia",
          name: "Szatnia",
          battery: 100,
          lastSyncAt: null,
        },
        { id: "sala-1-sala", name: "Sala", battery: 100, lastSyncAt: null },
      ],
    },
    {
      id: "sala-2",
      name: "Sala gimnastyczna 2",
      type: "sala",
      school: "Szkoła Podstawowa E",
      currentReservation: null,
      locks: [
        {
          id: "sala-2-wejscie",
          name: "Wejście",
          battery: 100,
          lastSyncAt: null,
        },
        {
          id: "sala-2-szatnia",
          name: "Szatnia",
          battery: 100,
          lastSyncAt: null,
        },
        { id: "sala-2-sala", name: "Sala", battery: 100, lastSyncAt: null },
      ],
    },
  ],
};
// Tworzone przy pierwszym użyciu w przeglądarce (nie podczas prerenderu), żeby „x min temu” rosło.
let mockAlerts: OperatorAlert[] | null = null;
const getMockAlerts = () =>
  (mockAlerts ??= [
    {
      id: -1,
      lockId: "orlik-2-brama",
      kind: "NISKA_BATERIA",
      message: "Niska bateria: wymienić w ciągu 48h, zabrać baterie CR123A",
      createdAt: new Date(Date.now() - 4 * 60_000).toISOString(),
    },
  ]);

const FACILITY_TYPE: Record<string, string> = {
  orlik: "Orlik",
  sala: "Sala gimnastyczna",
  basen: "Basen",
};

const ALERT_KIND: Record<
  string,
  { title: string; tone: "danger" | "warn"; icon: "alert" | "bolt" }
> = {
  ZGADYWANIE_KODU: {
    title: "Próba zgadywania kodu",
    tone: "danger",
    icon: "alert",
  },
  NISKA_BATERIA: { title: "Niska bateria", tone: "warn", icon: "bolt" },
};

type Dialog =
  | { kind: "service"; facility: OperatorFacility; code: IssuedCode }
  | { kind: "simulated"; facility: OperatorFacility; code: IssuedCode };

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export default function OperatorConsole() {
  const [overview, setOverview] = useState<OperatorOverview | null>(null);
  const [alerts, setAlerts] = useState<OperatorAlert[]>([]);
  const [usingMock, setUsingMock] = useState(false);
  const [now, setNow] = useState(0); // 0 = jeszcze przed pierwszym odczytem w przeglądarce
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set());
  const seenAlerts = useRef<Set<number> | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [doorLock, setDoorLock] = useState("orlik-husarska-brama");
  const doorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [rawOverview, rawAlerts] = await Promise.all([
        getJson<unknown>("/api/operator/overview"),
        getJson<unknown>("/api/operator/alerts"),
      ]);
      if (!alive) return;
      const o = toOverview(rawOverview);
      const a = Array.isArray(rawAlerts)
        ? (rawAlerts as OperatorAlert[])
        : null;
      const mock = !o || !a;
      setUsingMock(mock);
      setOverview(o ?? MOCK_OVERVIEW);
      const list = a ?? getMockAlerts();
      // Nowe alerty (po pierwszym załadowaniu) dostają krótkie podświetlenie.
      if (seenAlerts.current) {
        const seen = seenAlerts.current;
        const fresh = list.filter((x) => !seen.has(x.id)).map((x) => x.id);
        if (fresh.length) setFreshIds(new Set(fresh));
      }
      seenAlerts.current = new Set(list.map((x) => x.id));
      setAlerts(list);
      setNow(Date.now());
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (dialog && !d.open) d.showModal();
    if (!dialog && d.open) d.close();
  }, [dialog]);

  const facilities = overview?.facilities ?? [];
  const locks = facilities.flatMap((f) =>
    f.locks.map((l) => ({ ...l, facility: f })),
  );
  const lockById = new Map(locks.map((l) => [l.id, l]));
  const onlineCount = locks.filter((l) => isOnline(l, now)).length;
  const lowBattery = locks.filter((l) => l.battery < LOW_BATTERY).length;

  async function issue(facility: OperatorFacility, kind: Dialog["kind"]) {
    setNotice(null);
    setBusy(`${kind}:${facility.id}`);
    try {
      const url =
        kind === "service"
          ? "/api/operator/service-code"
          : "/api/operator/simulate-error";
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facilityId: facility.id }),
      });
      if (!res.ok) {
        setNotice(
          res.status === 404
            ? "Ta funkcja jeszcze nie działa: brakuje endpointu po stronie serwera."
            : `Nie udało się wydać kodu (błąd ${res.status}). Spróbuj ponownie.`,
        );
        return;
      }
      setDialog({ kind, facility, code: (await res.json()) as IssuedCode });
    } catch {
      setNotice(
        "Brak połączenia z serwerem. Sprawdź, czy aplikacja działa, i spróbuj ponownie.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function resolve(alert: OperatorAlert) {
    setAlerts((list) => list.filter((a) => a.id !== alert.id));
    if (usingMock) return;
    const res = await fetch(`/api/operator/alerts/${alert.id}/resolve`, {
      method: "POST",
    }).catch(() => null);
    if (!res?.ok)
      setNotice(
        "Nie udało się oznaczyć alertu. Pojawi się ponownie przy następnym odświeżeniu.",
      );
  }

  return (
    <div className="min-h-screen">
      {/* Nagłówek */}
      <header className="bg-ink text-white">
        <div className="mx-auto flex h-16 max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-md border border-white/30">
              <Icon name="headset" size={19} />
            </span>
            <Link href="/" className="text-[17px] font-bold tracking-tight" aria-label="LubSport, strona startowa">
              LubSport
            </Link>
            <span
              className="hidden h-6 w-px bg-white/25 sm:block"
              aria-hidden
            />
            <h1 className="hidden text-[15px] text-white/80 sm:block">
              Centrum dyspozytorskie
            </h1>
          </div>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <time className="hidden text-[15px] font-semibold tabular-nums sm:block">
              {now > 0 &&
                new Date(now).toLocaleString("pl-PL", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
            </time>
            <span
              className={
                "inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold " +
                (overview === null
                  ? "bg-white/10 text-white/70"
                  : usingMock
                    ? "bg-warn-bg text-warn"
                    : "bg-white/10 text-white")
              }
            >
              <span
                className={
                  "size-2 rounded-full " +
                  (overview === null
                    ? "bg-white/50"
                    : usingMock
                      ? "bg-warn"
                      : "bg-[#3ccf7e]")
                }
                aria-hidden
              />
              {overview === null
                ? "Łączenie…"
                : usingMock
                  ? "Dane przykładowe"
                  : "Na żywo"}
            </span>
            <Link
              href="/"
              className="rounded-[var(--radius-control)] px-3 py-1.5 font-medium text-white/80 hover:bg-white/10 hover:text-white"
            >
              Zmień rolę
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {usingMock && (
          <p className="mb-4 rounded-[var(--radius-control)] border border-warn/30 bg-warn-bg px-3 py-2 text-sm text-warn">
            API operatora jeszcze nie odpowiada, więc ekran pokazuje dane
            przykładowe. Przełączy się sam, gdy endpointy zaczną działać.
          </p>
        )}
        {notice && (
          <div
            role="status"
            className="anim-rise mb-4 flex items-start gap-2 rounded-[var(--radius-control)] border border-danger/25 bg-danger-bg px-3 py-2 text-sm text-danger"
          >
            <Icon name="alert" className="mt-0.5 shrink-0" />
            <span className="flex-1">{notice}</span>
            <button
              className="btn-quiet -my-1 rounded p-1"
              onClick={() => setNotice(null)}
              aria-label="Zamknij komunikat"
            >
              <Icon name="close" />
            </button>
          </div>
        )}

        {/* Pasek stanu */}
        <dl className="panel mb-6 grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
          <Stat
            label={`${plural(facilities.length, "obiekt", "obiekty", "obiektów")} w pilotażu`}
            value={facilities.length}
          />
          <Stat
            label={`${plural(onlineCount, "zamek", "zamki", "zamków")} online z ${locks.length}`}
            value={onlineCount}
          />
          <Stat
            label={plural(
              alerts.length,
              "otwarty alert",
              "otwarte alerty",
              "otwartych alertów",
            )}
            value={alerts.length}
            tone={alerts.length ? "danger" : "ink"}
          />
          <Stat
            label={`${plural(lowBattery, "zamek", "zamki", "zamków")} z niską baterią`}
            value={lowBattery}
            tone={lowBattery ? "warn" : "ink"}
          />
        </dl>

        {facilities.length > 0 && (
          <div ref={doorRef} className="mb-6 scroll-mt-4">
            <DoorCheck
              facilities={facilities}
              lockId={doorLock}
              onLockChange={setDoorLock}
            />
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Obiekty i zamki */}
          <section
            aria-labelledby="facilities-heading"
            className="panel overflow-hidden"
          >
            <h2
              id="facilities-heading"
              className="border-b border-line px-4 py-3 text-base font-semibold"
            >
              Obiekty i zamki
            </h2>
            {overview === null ? (
              <p className="px-4 py-10 text-center text-sm text-muted">
                Wczytywanie obiektów…
              </p>
            ) : (
              <table className="w-full border-collapse text-sm">
                <thead className="sr-only sm:not-sr-only">
                  <tr className="border-b border-line bg-subtle text-left text-xs font-medium text-muted">
                    <th scope="col" className="px-4 py-2 font-medium">
                      Zamek
                    </th>
                    <th scope="col" className="px-4 py-2 font-medium">
                      Bateria
                    </th>
                    <th scope="col" className="px-4 py-2 font-medium">
                      Łączność
                    </th>
                    <th
                      scope="col"
                      className="hidden px-4 py-2 font-medium md:table-cell"
                    >
                      Synchronizacja
                    </th>
                    <th scope="col" className="w-20 px-2 py-2">
                      <span className="sr-only">Działania</span>
                    </th>
                  </tr>
                </thead>
                {facilities.map((f) => (
                  <tbody
                    key={f.id}
                    className="border-b border-line last:border-b-0"
                  >
                    <tr>
                      <th
                        scope="rowgroup"
                        colSpan={5}
                        className="px-4 pb-2 pt-4 text-left font-normal"
                      >
                        <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={
                                  "size-2.5 rounded-[3px] " +
                                  facilityTheme(f.type).swatch
                                }
                                aria-hidden
                              />
                              <span className="text-[15px] font-semibold">
                                {f.name}
                              </span>
                            </div>
                            <div className="text-[13px] text-muted">
                              {FACILITY_TYPE[f.type] ?? f.type}, {f.school}
                            </div>
                            <div className="mt-1 text-[13px]">
                              {f.currentReservation ? (
                                <span className="text-ink-soft">
                                  Teraz: {f.currentReservation.userName},{" "}
                                  {f.currentReservation.from}–
                                  {f.currentReservation.to}
                                </span>
                              ) : (
                                <span className="text-muted">
                                  Teraz bez rezerwacji
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="btn btn-secondary"
                              disabled={busy !== null}
                              onClick={() => issue(f, "service")}
                            >
                              <Icon name="wrench" />
                              {busy === `service:${f.id}`
                                ? "Wydawanie…"
                                : "Kod serwisowy"}
                            </button>
                            <button
                              className="btn btn-quiet"
                              disabled={busy !== null}
                              onClick={() => issue(f, "simulated")}
                              title="Do demo: kod na godziny lekcji wydany z pominięciem walidacji"
                            >
                              Symuluj błąd serwera
                            </button>
                          </div>
                        </div>
                      </th>
                    </tr>
                    {f.locks.map((l) => {
                      const online = isOnline(l, now);
                      const low = l.battery < LOW_BATTERY;
                      return (
                        <tr key={l.id} className="border-t border-line/70">
                          <td className="py-2.5 pl-5 pr-2 sm:pl-8 sm:pr-4">
                            {l.name}
                          </td>
                          <td className="px-2 py-2.5 sm:px-4">
                            <span
                              className={`inline-flex items-center gap-2 tabular-nums ${low ? "font-semibold text-danger" : "text-ink-soft"}`}
                            >
                              <BatteryIcon level={l.battery} />
                              {l.battery}%
                              {low && <span className="sr-only">(niska)</span>}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 sm:px-4">
                            {online ? (
                              <span className="inline-flex items-center gap-1.5 text-ok">
                                <Icon name="signal" />
                                Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-muted">
                                <Icon name="signalOff" />
                                Offline
                              </span>
                            )}
                          </td>
                          <td className="hidden px-4 py-2.5 text-muted md:table-cell">
                            {timeAgo(l.lastSyncAt, now)}
                          </td>
                          <td className="py-2.5 pl-1 pr-2 text-right whitespace-nowrap sm:px-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDoorLock(l.id);
                                doorRef.current?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "start",
                                });
                              }}
                              className="inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-subtle hover:text-ink"
                              aria-label={`Sprawdź kod: ${f.name}, ${l.name}`}
                              title="Sprawdź kod przy tych drzwiach"
                            >
                              <Icon name="key" />
                            </button>
                            <Link
                              href={`/lock/${l.id}`}
                              target="_blank"
                              className="inline-flex size-8 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-subtle hover:text-ink"
                              aria-label={`Otwórz symulator: ${f.name}, ${l.name}`}
                              title="Otwórz symulator kłódki"
                            >
                              <Icon name="external" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                    <tr aria-hidden>
                      <td colSpan={5} className="h-2" />
                    </tr>
                  </tbody>
                ))}
              </table>
            )}
          </section>

          {/* Alerty */}
          <section
            aria-labelledby="alerts-heading"
            className="panel lg:sticky lg:top-6"
          >
            <h2
              id="alerts-heading"
              className="flex items-center gap-2 border-b border-line px-4 py-3 text-base font-semibold"
            >
              Alerty
              {alerts.length > 0 && (
                <span className="badge badge-danger">{alerts.length}</span>
              )}
            </h2>
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <span className="text-ok">
                  <Icon name="check" size={22} />
                </span>
                <p className="text-sm font-medium">Brak otwartych alertów</p>
                <p className="text-[13px] text-muted">
                  Nowe pojawią się tutaj kilka sekund po synchronizacji kłódki.
                </p>
              </div>
            ) : (
              <ul aria-live="polite" className="divide-y divide-line">
                {alerts.map((a) => {
                  const kind = ALERT_KIND[a.kind] ?? {
                    title: a.kind,
                    tone: "warn" as const,
                    icon: "alert" as const,
                  };
                  const lock = lockById.get(a.lockId);
                  return (
                    <li
                      key={a.id}
                      className={`flex gap-3 px-4 py-3 ${freshIds.has(a.id) ? "anim-arrive" : ""}`}
                    >
                      <span
                        className={`mt-0.5 ${kind.tone === "danger" ? "text-danger" : "text-warn"}`}
                      >
                        <Icon name={kind.icon} size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold">{kind.title}</p>
                          <time
                            className="shrink-0 text-xs text-muted"
                            dateTime={a.createdAt}
                          >
                            {timeAgo(a.createdAt, now)}
                          </time>
                        </div>
                        <p className="text-[13px] text-ink-soft">
                          {lock
                            ? `${lock.facility.name}, ${lock.name.toLowerCase()}`
                            : a.lockId}
                        </p>
                        <p className="mt-1 text-[13px] text-muted">
                          {a.message}
                        </p>
                        <button
                          className="btn btn-secondary mt-2 min-h-8 px-2.5 text-[13px]"
                          onClick={() => resolve(a)}
                        >
                          <Icon name="check" />
                          Oznacz jako rozwiązany
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </main>

      {/* Okno z wydanym kodem */}
      <dialog
        ref={dialogRef}
        onClose={() => setDialog(null)}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink backdrop:bg-ink/40"
        aria-labelledby="code-title"
      >
        {dialog && (
          <div className="anim-rise">
            <div className="border-b border-line px-5 py-4">
              <h2 id="code-title" className="text-base font-semibold">
                {dialog.kind === "service"
                  ? "Kod serwisowy"
                  : "Kod z pominięciem planu lekcji"}
              </h2>
              <p className="text-[13px] text-muted">{dialog.facility.name}</p>
            </div>
            <div className="px-5 py-6">
              <p
                className="text-center font-mono text-5xl font-medium tracking-[0.18em]"
                aria-label={`PIN ${dialog.code.pin.split("").join(" ")}`}
              >
                {dialog.code.pin.slice(0, 3)}&thinsp;{dialog.code.pin.slice(3)}
              </p>
              <p className="mt-5 text-sm text-ink-soft">
                {dialog.kind === "service" ? (
                  <>
                    Ważny
                    {dialog.code.validUntil
                      ? ` do ${toClock(dialog.code.validUntil)}`
                      : " 15 minut"}
                    . Otwiera wszystkie zamki obiektu. Podaj go użytkownikowi
                    przez domofon albo telefon.
                  </>
                ) : (
                  <>
                    Kod jednorazowy
                    {dialog.code.date && dialog.code.from && dialog.code.to
                      ? ` na ${dialog.code.date}, ${dialog.code.from}–${dialog.code.to}`
                      : " na godziny lekcji"}
                    , wydany bez sprawdzenia planu szkoły. Wpisz go w kłódce w
                    tym czasie: kłódka powinna odmówić z komunikatem „Trwają
                    lekcje”.
                  </>
                )}
              </p>
            </div>
            <div className="flex justify-end border-t border-line bg-subtle px-5 py-3">
              <button
                className="btn btn-primary"
                onClick={() => setDialog(null)}
                autoFocus
              >
                Zamknij
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "ink",
}: {
  label: string;
  value: number;
  tone?: "ink" | "warn" | "danger";
}) {
  const color = { ink: "text-ink", warn: "text-warn", danger: "text-danger" }[
    tone
  ];
  return (
    <div className="flex flex-row-reverse items-baseline justify-end gap-2 px-4 py-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={`text-2xl font-semibold tabular-nums ${color}`}>
        {value}
      </dd>
    </div>
  );
}
