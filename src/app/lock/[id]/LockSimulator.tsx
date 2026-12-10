"use client";
// Symulator kłódki. Właściciel: C.
// Cała weryfikacja PIN-u dzieje się TUTAJ, w przeglądarce (verifyPin z src/lib/codes.ts),
// więc przy wyłączonym „Zasięgu” kłódka dalej otwiera. Serwer jest potrzebny tylko do synchronizacji.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BatteryIcon, Icon } from "@/components/ui/Icon";
import { findPinWindow, toDate, toHHMM } from "@/lib/codes";
import { plural } from "@/lib/operator";
import {
  applySync,
  initialLockState,
  lockNow,
  setBattery,
  tryPin,
  type LockEvent,
  type LockState,
  type SyncResponse,
} from "@/lib/lock";

const SYNC_EVERY_MS = 3000;
const PIN_LENGTH = 6;
const storageKey = (lockId: string) => `lubsport-lock:${lockId}`;

function loadState(lockId: string): LockState {
  try {
    const raw = localStorage.getItem(storageKey(lockId));
    if (raw) {
      const saved = JSON.parse(raw) as Partial<LockState>;
      if (saved.lockId === lockId) return { ...initialLockState(lockId), ...saved };
    }
  } catch {
    // uszkodzony wpis: zaczynamy od zera
  }
  return initialLockState(lockId);
}

type Feedback = { kind: "ok" | "err"; message: string; detail?: string } | null;

// ——— dźwięk ———————————————————————————————————————————————
let audio: AudioContext | null = null;
function beep(freqs: number[], duration = 0.12) {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = f;
      osc.type = "square";
      gain.gain.value = 0.05;
      osc.connect(gain).connect(ctx.destination);
      const start = ctx.currentTime + i * (duration + 0.04);
      osc.start(start);
      osc.stop(start + duration);
    });
  } catch {
    // brak dźwięku nie psuje demo
  }
}

// ——— zegar demo ————————————————————————————————————————————
const DAY_NAMES = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
/** "2026-12-11" + "15:00" → Date w czasie lokalnym. */
const dateAt = (date: string, hhmm: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  return new Date(y, m - 1, d, h, min);
};
const fmtDay = (d: Date) => `${DAY_NAMES[d.getDay()]} ${d.toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" })}`;
const fmtTime = (d: Date) => d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const toInputValue = (d: Date) => `${toDate(d)}T${toHHMM(d.getHours() * 60 + d.getMinutes())}`;

/** Najbliższy dzień tygodnia (1=pn … 7=nd, dziś też się liczy) o danej godzinie. */
function nextWeekday(wd: number, hh: number, mm: number): Date {
  const d = new Date();
  const today = ((d.getDay() + 6) % 7) + 1;
  d.setDate(d.getDate() + ((wd - today + 7) % 7));
  d.setHours(hh, mm, 0, 0);
  return d;
}

const PRESETS = [
  { label: "Wtorek 19:05", hint: "w trakcie rezerwacji Orlika", at: () => nextWeekday(2, 19, 5) },
  { label: "Wtorek 10:15", hint: "trwają lekcje", at: () => nextWeekday(2, 10, 15) },
  { label: "Wtorek 18:30", hint: "trening klubu na sali 1", at: () => nextWeekday(2, 18, 30) },
  { label: "Środa 18:30", hint: "poza godzinami klubu", at: () => nextWeekday(3, 18, 30) },
];

const EVENT_LABEL: Record<LockEvent["type"], { text: string; className: string }> = {
  OTWARCIE: { text: "Otwarcie", className: "text-ok" },
  ODMOWA: { text: "Odmowa", className: "text-danger" },
  BLOKADA: { text: "Blokada", className: "font-semibold text-danger" },
  BATERIA: { text: "Bateria", className: "text-muted" },
};

export default function LockSimulator({ lockId }: { lockId: string }) {
  const [state, setState] = useState<LockState>(() => loadState(lockId));
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [realNow, setRealNow] = useState(() => Date.now());
  const [syncError, setSyncError] = useState<string | null>(null);
  const [clockInput, setClockInput] = useState(() => toInputValue(lockNow(state)));
  const [panelOpen, setPanelOpen] = useState(true);
  // Podpowiedź tylko dla prowadzącego demo (panel, nie wyświetlacz): na jaki termin jest wpisany kod.
  const [hint, setHint] = useState<{ pin: string; date: string; from: string; to: string } | null>(null);

  const stateRef = useRef(state);
  const syncing = useRef(false);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Zapis stanu w localStorage + aktualna wartość dla pętli synchronizacji.
  useEffect(() => {
    stateRef.current = state;
    localStorage.setItem(storageKey(lockId), JSON.stringify(state));
  }, [state, lockId]);

  // Zegar na wyświetlaczu.
  useEffect(() => {
    const t = setInterval(() => setRealNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Synchronizacja co 3 s, tylko gdy jest „zasięg”.
  useEffect(() => {
    if (!state.online) return;
    const run = async () => {
      if (syncing.current) return;
      syncing.current = true;
      const s = stateRef.current;
      const sent = s.queue;
      try {
        const res = await fetch(`/api/locks/${encodeURIComponent(lockId)}/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ events: sent, battery: s.battery }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          setSyncError(body?.error ?? `Błąd synchronizacji (${res.status})`);
          return;
        }
        const data = (await res.json()) as SyncResponse;
        // Zdarzenia są już na serwerze, więc usuwamy je z kolejki nawet wtedy,
        // gdy w międzyczasie ktoś wyłączył zasięg.
        setState((prev) => applySync(prev, data, sent.map((e) => e.id)));
        setSyncError(null);
      } catch {
        setSyncError("Brak połączenia z serwerem");
      } finally {
        syncing.current = false;
      }
    };
    run();
    const t = setInterval(run, SYNC_EVERY_MS);
    return () => clearInterval(t);
  }, [state.online, lockId]);

  const now = lockNow(state, realNow);
  const lockedMs = state.lockedUntil !== null ? state.lockedUntil - now.getTime() : 0;
  const battery = state.battery ?? 100;

  function showFeedback(f: NonNullable<Feedback>) {
    setFeedback(f);
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(null), f.kind === "ok" ? 3000 : 2500);
  }

  function press(key: string) {
    if (key === "C") {
      beep([440], 0.05);
      setInput("");
      return;
    }
    if (key === "OK") {
      if (input.length === 0) return;
      const { state: next, result } = tryPin(stateRef.current, input, lockNow(stateRef.current));
      setState(next);
      setInput("");
      if (result.ok) {
        beep([880, 1320]);
        showFeedback({ kind: "ok", message: result.message, detail: result.detail });
        setHint(null);
      } else {
        beep([220], 0.4);
        showFeedback({ kind: "err", message: result.message });
        // Kłódka mówi tylko „Kod nieważny” (nie zdradza złodziejowi, na kiedy kod działa).
        // Panel demo sprawdza, czy to prawdziwy kod na inny termin, i podpowiada, jak przestawić zegar.
        const config = stateRef.current.config;
        const window =
          result.message === "Kod nieważny" && config
            ? findPinWindow({ secret: config.secret, facilityId: config.facilityId, pin: input, around: lockNow(stateRef.current) })
            : null;
        setHint(window ? { pin: input, ...window } : null);
      }
      return;
    }
    beep([660], 0.05);
    setInput((v) => (v.length < PIN_LENGTH ? v + key : v));
  }

  // Klawiatura fizyczna (laptop): cyfry, Enter = OK, Backspace/Escape = C.
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      let key: string | null = null;
      if (/^\d$/.test(e.key)) key = e.key;
      else if (e.key === "Enter") key = "OK";
      else if (e.key === "Backspace" || e.key === "Escape") key = "C";
      if (!key) return;
      e.preventDefault(); // Enter nie „kliknie” przy okazji przycisku, który ma fokus
      pressRef.current(key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function setClock(d: Date) {
    // Przestawienie zegara to czynność serwisowa: zdejmuje też blokadę klawiatury,
    // żeby na demo dało się przejść do kolejnego scenariusza.
    setState((s) => ({ ...s, clockOffsetMs: d.getTime() - Date.now(), lockedUntil: null, failCount: 0 }));
    setHint(null);
    setClockInput(toInputValue(d));
    setRealNow(Date.now()); // bez tego wyświetlacz przez chwilę pokazuje sekundę wcześniej
  }

  function resetLock() {
    if (!confirm("Wyczyścić pamięć kłódki? Konfiguracja zostanie pobrana ponownie przy synchronizacji.")) return;
    localStorage.removeItem(storageKey(lockId));
    setState(initialLockState(lockId));
    setInput("");
    setFeedback(null);
  }

  const ledClass =
    feedback?.kind === "ok" ? "bg-[#3ccf7e]" : feedback?.kind === "err" ? "bg-[#ff4d3d]" : "bg-[#4a4f55]";
  const locked = lockedMs > 0;
  const lockedSec = Math.ceil(lockedMs / 1000);

  return (
    <main className="flex min-h-screen flex-col items-center gap-8 px-4 py-6 sm:py-10 lg:flex-row lg:items-start lg:justify-center lg:gap-12">
      {/* Powrót na start: poza obudową kłódki, żeby nie udawał części urządzenia. */}
      <Link href="/" className="btn btn-quiet self-start lg:fixed lg:top-4 lg:left-4">
        Strona startowa
      </Link>

      {/* ——— Urządzenie ——— */}
      <section
        aria-label={`Kłódka: ${state.config?.facilityName ?? lockId}, ${state.config?.lockName ?? ""}`}
        className="w-full max-w-[22rem] select-none rounded-[22px] border border-housing-edge bg-housing p-5 text-[#d9dde1] shadow-[0_1px_0_rgba(255,255,255,0.06)_inset,0_12px_32px_-12px_rgba(22,25,29,0.45)]"
      >
        <div className="flex items-center justify-between text-[13px] text-[#9aa1a9]">
          <span className="font-semibold text-[#c7ccd1]">LubSport</span>
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1" title={state.online ? "Zasięg dostępny" : "Brak zasięgu"}>
              <Icon name={state.online ? "signal" : "signalOff"} size={15} />
              <span className="sr-only">{state.online ? "Zasięg dostępny" : "Brak zasięgu"}</span>
            </span>
            <span className={`flex items-center gap-1 tabular-nums ${battery < 20 ? "text-[#ff8a7e]" : ""}`}>
              <BatteryIcon level={battery} size={13} />
              {battery}%
            </span>
          </span>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <span className="relative grid size-4 place-items-center rounded-full bg-[#1a1d20] ring-1 ring-black/40">
            <span className={`size-2.5 rounded-full transition-colors duration-150 ${ledClass}`} />
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[15px] font-semibold text-white">{state.config?.lockName ?? "Nowa kłódka"}</div>
            <div className="truncate text-[13px] text-[#9aa1a9]">{state.config?.facilityName ?? lockId}</div>
          </div>
          <span className={feedback?.kind === "ok" ? "text-[#3ccf7e]" : "text-[#9aa1a9]"}>
            <Icon name={feedback?.kind === "ok" ? "unlock" : "lock"} size={26} />
          </span>
        </div>

        {/* Wyświetlacz LCD */}
        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-[10px] border border-[#1a1d20] bg-lcd px-4 py-3 font-mono text-lcd-ink shadow-[inset_0_2px_3px_rgba(0,0,0,0.28)]"
        >
          <div className="flex justify-between text-[12px] text-lcd-dim">
            <span>{fmtDay(now)}</span>
            <span className="tabular-nums">{fmtTime(now)}</span>
          </div>
          <div className="flex min-h-[4.25rem] flex-col justify-center">
            {feedback ? (
              <div key={feedback.message + (feedback.detail ?? "")} className="anim-rise">
                <div className="text-[21px] font-semibold leading-tight">{feedback.message}</div>
                {feedback.detail && <div className="text-[13px]">{feedback.detail}</div>}
              </div>
            ) : locked ? (
              <div>
                <div className="text-[22px] font-semibold leading-tight">Zablokowano</div>
                <div className="text-[13px] tabular-nums">
                  odblokuje za {Math.floor(lockedSec / 60)}:{String(lockedSec % 60).padStart(2, "0")}
                </div>
              </div>
            ) : !state.config ? (
              <div className="text-[13px] leading-snug">Brak konfiguracji. Włącz zasięg, aby pobrać ustawienia.</div>
            ) : (
              <div className="flex gap-2" aria-label={`Wpisano ${input.length} z ${PIN_LENGTH} cyfr`}>
                {Array.from({ length: PIN_LENGTH }, (_, i) => (
                  <span key={i} className="w-7 border-b-2 border-lcd-ink/60 pb-0.5 text-center text-[30px] font-semibold leading-none">
                    {input[i] ?? " "}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="text-[12px] text-lcd-dim">
            {state.queue.length > 0
              ? `${state.queue.length} ${plural(state.queue.length, "zdarzenie czeka", "zdarzenia czekają", "zdarzeń czeka")} na zasięg`
              : state.lastSyncAt
                ? `Zsynchronizowano ${new Date(state.lastSyncAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`
                : "Jeszcze nie zsynchronizowano"}
          </div>
        </div>

        {/* Klawiatura */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"].map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => press(k)}
              aria-label={k === "C" ? "Kasuj" : k === "OK" ? "Zatwierdź" : k}
              className={`h-14 rounded-[10px] border border-key-edge border-b-[3px] bg-key text-[22px] font-semibold transition-[transform,border-bottom-width,background-color] duration-75 hover:bg-[#42474e] active:translate-y-[2px] active:border-b ${
                k === "OK" ? "text-[#3ccf7e]" : k === "C" ? "text-[17px] text-[#c7ccd1]" : "text-white"
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </section>

      {/* ——— Sterowanie demo (poza urządzeniem) ——— */}
      <aside aria-labelledby="demo-heading" className="w-full max-w-[22rem] lg:max-w-[26rem]">
        <div className="mb-3 flex items-baseline justify-between">
          <h1 id="demo-heading" className="text-base font-semibold">Sterowanie demo</h1>
          <button type="button" onClick={() => setPanelOpen((v) => !v)} className="text-[13px] text-muted hover:text-ink" aria-expanded={panelOpen}>
            {panelOpen ? "Ukryj" : "Pokaż"}
          </button>
        </div>

        {panelOpen && (
          <div className="panel divide-y divide-line">
            {/* Zasięg */}
            <div className="flex items-center gap-4 px-4 py-4">
              <div className="flex-1">
                <div id="signal-label" className="text-sm font-semibold">Zasięg sieci</div>
                <p className="text-[13px] text-muted">
                  {state.online
                    ? syncError ?? "Kłódka synchronizuje się co 3 sekundy."
                    : "Kłódka dalej sprawdza PIN sama. Zdarzenia czekają w kolejce."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={state.online}
                aria-labelledby="signal-label"
                onClick={() => setState((s) => ({ ...s, online: !s.online }))}
                className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-150 ${
                  state.online ? "border-ok bg-ok" : "border-line-strong bg-subtle"
                }`}
              >
                <span
                  className={`absolute left-0 top-0.5 size-[22px] rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-transform duration-150 ${
                    state.online ? "translate-x-[22px]" : "translate-x-0.5"
                  }`}
                />
              </button>
            </div>

            {/* Bateria */}
            <div className="px-4 py-4">
              <div className="flex items-baseline justify-between">
                <label htmlFor="battery" className="text-sm font-semibold">Bateria</label>
                <span className={`text-sm tabular-nums ${battery < 20 ? "font-semibold text-danger" : "text-muted"}`}>
                  {battery}%{battery < 20 && " (niska)"}
                </span>
              </div>
              <input
                id="battery"
                type="range"
                min={0}
                max={100}
                value={battery}
                onChange={(e) => setState((s) => setBattery(s, Number(e.target.value), lockNow(s)))}
                className="mt-2 w-full accent-ink"
              />
              <p className="text-[13px] text-muted">Poniżej 20% operator dostaje alert.</p>
            </div>

            {/* Zegar */}
            <div className="px-4 py-4">
              {hint && (
                <div role="status" className="anim-rise mb-4 rounded-[var(--radius-control)] border border-info/30 bg-info-bg p-3 text-sm text-info">
                  <p className="font-semibold">Kod {hint.pin} jest na inny termin</p>
                  <p className="mt-0.5 text-ink-soft">
                    Działa {fmtDay(dateAt(hint.date, hint.from))}, {hint.from}–{hint.to}. Kłódka o tym nie mówi, żeby nie
                    podpowiadać złodziejom.
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary mt-2"
                    onClick={() => setClock(new Date(dateAt(hint.date, hint.from).getTime() + 5 * 60_000))}
                  >
                    Przestaw zegar na {fmtDay(dateAt(hint.date, hint.from))}, {toHHMM(toMinutes(hint.from) + 5)}
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="clock" className="text-sm font-semibold">Czas w kłódce</label>
                {state.clockOffsetMs !== 0 && (
                  <button type="button" className="text-[13px] text-info hover:underline" onClick={() => setClock(new Date())}>
                    Wróć do bieżącego czasu
                  </button>
                )}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  id="clock"
                  type="datetime-local"
                  value={clockInput}
                  onChange={(e) => setClockInput(e.target.value)}
                  className="field min-w-0 flex-1"
                />
                <button type="button" className="btn btn-secondary" onClick={() => clockInput && setClock(new Date(clockInput))}>
                  Ustaw
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setClock(p.at())}
                    className="rounded-[var(--radius-control)] border border-line px-3 py-2 text-left transition-colors hover:border-line-strong hover:bg-subtle"
                  >
                    <span className="block text-sm font-medium">{p.label}</span>
                    <span className="block text-[12px] text-muted">{p.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Dziennik */}
            <div className="px-4 py-4">
              <div className="text-sm font-semibold">Dziennik kłódki</div>
              {state.history.length === 0 ? (
                <p className="mt-1 text-[13px] text-muted">Tu pojawią się otwarcia, odmowy i zmiany baterii.</p>
              ) : (
                <table className="mt-2 w-full text-[13px]">
                  <tbody>
                    {state.history.slice(0, 8).map((e) => (
                      <tr key={e.id} className="border-t border-line first:border-t-0">
                        <td className="w-12 py-1.5 align-top tabular-nums text-muted">
                          {new Date(e.at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}
                        </td>
                        <td className={`w-20 py-1.5 align-top ${EVENT_LABEL[e.type].className}`}>{EVENT_LABEL[e.type].text}</td>
                        <td className="py-1.5 align-top text-ink-soft">{e.detail}</td>
                        <td className="w-6 py-1.5 text-right align-top text-muted">
                          {state.queue.some((q) => q.id === e.id) && (
                            <span title="Czeka na zasięg">
                              <Icon name="clock" size={14} />
                              <span className="sr-only">czeka na zasięg</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-4 py-3">
              <button type="button" onClick={resetLock} className="text-[13px] text-muted hover:text-danger">
                Wyczyść pamięć kłódki
              </button>
            </div>
          </div>
        )}
      </aside>
    </main>
  );
}
