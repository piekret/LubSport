"use client";
// „Wejście kodem”: operator wpisuje kod, który podał mieszkaniec (np. przez domofon przy bramie),
// i widzi, czy drzwi się otworzą. Serwer sprawdza go tak jak kłódka: POST /api/operator/door-check.
import { useEffect, useRef, useState } from "react";
import { FacilityPlan, facilityTheme } from "@/components/FacilityPlan";
import { Icon } from "@/components/ui/Icon";
import type { OperatorFacility } from "@/lib/operator";

interface Who {
  userName: string;
  date: string;
  from: string;
  to: string;
  status: string;
}

type Result =
  | {
      ok: true;
      kind: "jednorazowy" | "serwis" | "cykliczny";
      window: string;
      reservation: Who | null;
    }
  | {
      ok: false;
      reason: string;
      reservation: Who | null;
      validAt: { date: string; from: string; to: string; at: string } | null;
    };

type Checked = Result & {
  lock: { id: string; name: string };
  facility: { id: string; name: string };
  checkedAt: string;
};

const KIND: Record<string, string> = {
  jednorazowy: "Rezerwacja",
  serwis: "Kod serwisowy",
  cykliczny: "Kod klubu",
};
const OPEN_MS = 6000;

const dayShort = (date: string) =>
  new Date(date + "T12:00").toLocaleDateString("pl-PL", {
    weekday: "short",
    day: "numeric",
    month: "numeric",
  });
const atLabel = (at: string) => `${dayShort(at.slice(0, 10))}, ${at.slice(11)}`;

export default function DoorCheck({
  facilities,
  lockId,
  onLockChange,
}: {
  facilities: OperatorFacility[];
  lockId: string;
  onLockChange: (id: string) => void;
}) {
  const [pin, setPin] = useState("");
  const [demoAt, setDemoAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const facility =
    facilities.find((f) => f.locks.some((l) => l.id === lockId)) ?? null;
  const lock = facility?.locks.find((l) => l.id === lockId) ?? null;
  const theme = facilityTheme(facility?.type ?? "orlik");

  async function check(at: string | null) {
    if (!/^\d{6}$/.test(pin) || !lockId || busy) return;
    setBusy(true);
    setError(null);
    setOpen(false);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    try {
      const res = await fetch("/api/operator/door-check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(at ? { lockId, pin, at } : { lockId, pin }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error ?? `Nie udało się sprawdzić kodu (błąd ${res.status}).`,
        );
        setChecked(null);
        return;
      }
      setChecked(data as Checked);
      if (data.ok) {
        setOpen(true);
        closeTimer.current = setTimeout(() => setOpen(false), OPEN_MS);
      }
    } catch {
      setError("Brak połączenia z serwerem. Spróbuj ponownie.");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    check(demoAt);
  }

  const stale = checked && checked.lock.id !== lockId;
  const result = stale ? null : checked;

  return (
    <section aria-labelledby="door-heading" className="panel overflow-hidden">
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Formularz */}
        <form onSubmit={onSubmit} className="flex flex-col gap-5 p-5 sm:p-6">
          <div>
            <h2 id="door-heading" className="text-[17px] font-semibold">
              Wejście kodem
            </h2>
            <p className="mt-1 text-sm text-muted">
              Mieszkaniec dzwoni z bramy i podaje kod z biletu. Sprawdź go tak,
              jak zrobi to zamek.
            </p>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Zamek</span>
            <select
              className="field h-11 text-[15px]"
              value={lockId}
              onChange={(e) => {
                onLockChange(e.target.value);
                setOpen(false);
              }}
            >
              {facilities.map((f) => (
                <optgroup key={f.id} label={f.name}>
                  {f.locks.map((l) => (
                    <option key={l.id} value={l.id}>
                      {f.name}: {l.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Kod z biletu</span>
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={7}
              placeholder="000 000"
              value={
                pin.length > 3 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin
              }
              onChange={(e) =>
                setPin(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="field h-16 text-center text-[34px] font-semibold tracking-[0.12em] tabular-nums placeholder:text-line"
              aria-describedby="pin-help"
            />
            <span id="pin-help" className="text-[13px] text-muted">
              6 cyfr, np. z biletu w aplikacji mieszkańca.
            </span>
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">
              Kiedy sprawdzić
            </legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={demoAt === null}
                onClick={() => setDemoAt(null)}
                className={
                  "min-h-10 rounded-full border px-4 text-sm transition-colors " +
                  (demoAt === null
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-surface hover:bg-subtle")
                }
              >
                Teraz
              </button>
              <button
                type="button"
                aria-pressed={demoAt !== null}
                onClick={() =>
                  setDemoAt(
                    (v) =>
                      v ??
                      new Date(
                        Date.now() - new Date().getTimezoneOffset() * 60_000,
                      )
                        .toISOString()
                        .slice(0, 16),
                  )
                }
                className={
                  "min-h-10 rounded-full border px-4 text-sm transition-colors " +
                  (demoAt !== null
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-surface hover:bg-subtle")
                }
              >
                Inny czas (demo)
              </button>
            </div>
            {demoAt !== null && (
              <input
                type="datetime-local"
                className="field h-10 w-full sm:w-64"
                value={demoAt}
                onChange={(e) => setDemoAt(e.target.value || null)}
                aria-label="Czas sprawdzenia"
              />
            )}
          </fieldset>

          <button
            type="submit"
            className="btn btn-primary h-12 text-[15px]"
            disabled={pin.length !== 6 || busy}
          >
            <Icon name="key" size={18} />
            {busy ? "Sprawdzam…" : "Sprawdź kod i otwórz"}
          </button>
          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 text-sm text-danger"
            >
              <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
              {error}
            </p>
          )}
        </form>

        {/* Drzwi */}
        <div className="flex flex-col border-t border-line bg-subtle md:border-t-0 md:border-l">
          <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6">
            <p className="min-w-0 truncate text-sm font-medium">
              {facility && lock
                ? `${facility.name}: ${lock.name}`
                : "Wybierz zamek"}
            </p>
            <span
              className={`badge ${open ? "badge-ok" : result && !result.ok ? "badge-danger" : "badge-neutral"}`}
              aria-live="polite"
            >
              <Icon name={open ? "unlock" : "lock"} size={13} />
              {open ? "Otwarte" : "Zamknięte"}
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center px-6 py-6">
            <div
              className="relative h-[230px] w-[170px] [perspective:900px]"
              aria-hidden
            >
              {/* Co za drzwiami: obiekt */}
              <div
                className={
                  "absolute inset-[10px] overflow-hidden rounded-t-[4px] " +
                  theme.bg
                }
              >
                <FacilityPlan
                  type={facility?.type ?? "orlik"}
                  className="h-full w-full"
                />
              </div>
              {/* Futryna */}
              <div className="pointer-events-none absolute inset-0 rounded-t-[8px] border-[10px] border-b-0 border-ink-soft" />
              {/* Skrzydło */}
              <div
                className={
                  "absolute inset-[10px] origin-left rounded-t-[3px] border border-ink/30 bg-door transition-transform duration-700 [transform-style:preserve-3d] " +
                  (open
                    ? "[transform:rotateY(-72deg)]"
                    : "[transform:rotateY(0deg)]")
                }
                style={{ transitionTimingFunction: "var(--ease-out-quart)" }}
              >
                <div className="absolute inset-x-4 top-4 h-[38%] rounded-[2px] border border-white/15" />
                <div className="absolute inset-x-4 bottom-4 h-[38%] rounded-[2px] border border-white/15" />
                {/* Klamka i zamek */}
                <div className="absolute top-1/2 right-3 flex -translate-y-1/2 flex-col items-center gap-2">
                  <span
                    className={
                      "size-2.5 rounded-full " +
                      (open
                        ? "bg-[#3ccf7e]"
                        : result && !result.ok
                          ? "bg-[#ff4d3d]"
                          : "bg-white/35")
                    }
                  />
                  <span className="h-1.5 w-6 rounded-full bg-white/70" />
                </div>
              </div>
            </div>
          </div>

          <div
            className="min-h-[7.5rem] border-t border-line bg-surface px-5 py-4 sm:px-6"
            aria-live="polite"
          >
            {!result ? (
              <p className="text-sm text-muted">
                Wynik sprawdzenia pojawi się tutaj. Każda próba trafia do
                dziennika zamka.
              </p>
            ) : result.ok ? (
              <div className="anim-rise">
                <p className="flex items-center gap-2 font-semibold text-ok">
                  <Icon name="check" size={18} />
                  Kod przyjęty, drzwi otwarte
                </p>
                <p className="mt-1 text-sm text-ink-soft">
                  {KIND[result.kind]} {result.window}
                  {result.reservation ? `, ${result.reservation.userName}` : ""}
                  . Sprawdzono: {atLabel(result.checkedAt)}.
                </p>
              </div>
            ) : (
              <div className="anim-rise">
                <p className="flex items-center gap-2 font-semibold text-danger">
                  <Icon name="close" size={18} />
                  Odmowa: {result.reason}
                </p>
                {result.validAt ? (
                  <>
                    <p className="mt-1 text-sm text-ink-soft">
                      Kod jest prawdziwy, ale na {dayShort(result.validAt.date)}
                      , {result.validAt.from}–{result.validAt.to}
                      {result.reservation
                        ? ` (${result.reservation.userName})`
                        : ""}
                      . Zamek wpuści tylko w tym czasie.
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary mt-3"
                      onClick={() => {
                        setDemoAt(result.validAt!.at);
                        check(result.validAt!.at);
                      }}
                    >
                      <Icon name="clock" size={16} />
                      Sprawdź na {atLabel(result.validAt.at)}
                    </button>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-ink-soft">
                    {result.reason === "Trwają lekcje"
                      ? "W tym czasie obiekt należy do szkoły. Zamek przyjmie tylko kod serwisowy."
                      : result.reason === "Kod unieważniony"
                        ? "Rezerwacja z tym kodem została odwołana."
                        : "Ten kod nie pasuje do tego obiektu. Sprawdź, czy mieszkaniec stoi przy właściwych drzwiach."}{" "}
                    Sprawdzono: {atLabel(result.checkedAt)}.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
