"use client";
// Symulator kłódki. Właściciel: C.
// Cała weryfikacja PIN-u dzieje się TUTAJ, w przeglądarce (verifyPin z src/lib/codes.ts),
// więc przy wyłączonym „Zasięgu” kłódka dalej otwiera. Serwer jest potrzebny tylko do synchronizacji.
import { useEffect, useRef, useState } from "react";
import { toDate, toHHMM } from "@/lib/codes";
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
const fmtClock = (d: Date) =>
  `${DAY_NAMES[d.getDay()]} ${d.toLocaleDateString("pl-PL")} ${d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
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
  { label: "wt 19:05", hint: "rezerwacja Orlika (S1)", at: () => nextWeekday(2, 19, 5) },
  { label: "wt 10:15", hint: "lekcje (bezpiecznik)", at: () => nextWeekday(2, 10, 15) },
  { label: "wt 18:30", hint: "trener: otwiera (S4)", at: () => nextWeekday(2, 18, 30) },
  { label: "śr 18:30", hint: "trener: odmowa (S4)", at: () => nextWeekday(3, 18, 30) },
];

const EVENT_STYLE: Record<LockEvent["type"], string> = {
  OTWARCIE: "text-emerald-400",
  ODMOWA: "text-red-400",
  BLOKADA: "text-orange-400",
  BATERIA: "text-sky-400",
};

export default function LockSimulator({ lockId }: { lockId: string }) {
  const [state, setState] = useState<LockState>(() => loadState(lockId));
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [realNow, setRealNow] = useState(() => Date.now());
  const [syncError, setSyncError] = useState<string | null>(null);
  const [clockInput, setClockInput] = useState(() => toInputValue(lockNow(state)));
  const [panelOpen, setPanelOpen] = useState(true);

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
      } else {
        beep([220], 0.4);
        showFeedback({ kind: "err", message: result.message });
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
    setState((s) => ({ ...s, clockOffsetMs: d.getTime() - Date.now() }));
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

  const led = feedback?.kind === "ok" ? "bg-emerald-400 shadow-[0_0_24px_6px] shadow-emerald-400/70"
    : feedback?.kind === "err" ? "bg-red-500 shadow-[0_0_24px_6px] shadow-red-500/70"
    : "bg-neutral-700";

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-8 p-4 sm:p-8 select-none">
      {/* ——— Urządzenie ——— */}
      <section className="w-full max-w-sm rounded-[2.5rem] bg-gradient-to-b from-neutral-800 to-neutral-900 border border-neutral-700 shadow-2xl p-6 flex flex-col gap-5">
        <header className="flex items-center justify-between text-xs text-neutral-400">
          <span className="font-semibold tracking-widest text-neutral-300">LUBSPORT · LOCK</span>
          <span className="flex items-center gap-3">
            <span title={state.online ? "Zasięg" : "Brak zasięgu"} className={state.online ? "text-emerald-400" : "text-red-400"}>
              {state.online ? "📶" : "✕ brak zasięgu"}
            </span>
            <span className={battery < 20 ? "text-red-400 font-bold" : ""}>🔋 {battery}%</span>
          </span>
        </header>

        <div className="flex items-center gap-3">
          <div className={`h-5 w-5 rounded-full transition-all duration-200 ${led}`} />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{state.config?.lockName ?? lockId}</div>
            <div className="truncate text-xs text-neutral-400">{state.config?.facilityName ?? "nieskonfigurowana"}</div>
          </div>
          <div className="ml-auto text-3xl" aria-hidden>{feedback?.kind === "ok" ? "🔓" : "🔒"}</div>
        </div>

        {/* Wyświetlacz */}
        <div className="rounded-xl bg-emerald-950 border border-emerald-900 px-4 py-3 font-mono text-emerald-300 min-h-28 flex flex-col justify-between">
          <div className="text-[11px] text-emerald-500/80">{fmtClock(now)}</div>
          {feedback ? (
            <div className={feedback.kind === "ok" ? "text-emerald-200" : "text-red-300"}>
              <div className="text-2xl font-bold">{feedback.message}</div>
              {feedback.detail && <div className="text-xs">{feedback.detail}</div>}
            </div>
          ) : lockedMs > 0 ? (
            <div className="text-orange-300">
              <div className="text-xl font-bold">Zablokowano</div>
              <div className="text-xs">
                jeszcze {Math.floor(Math.ceil(lockedMs / 1000) / 60)}:{String(Math.ceil(lockedMs / 1000) % 60).padStart(2, "0")}
              </div>
            </div>
          ) : !state.config ? (
            <div className="text-sm text-emerald-500">Brak konfiguracji. Włącz zasięg, aby pobrać ustawienia.</div>
          ) : (
            <div className="text-3xl tracking-[0.4em]">
              {input.padEnd(PIN_LENGTH, "_")}
            </div>
          )}
          <div className="text-[11px] text-emerald-500/80">
            {state.queue.length > 0
              ? `${state.queue.length} zdarz. czeka na zasięg`
              : state.lastSyncAt
                ? `sync ${new Date(state.lastSyncAt).toLocaleTimeString("pl-PL")}`
                : "nigdy nie synchronizowana"}
          </div>
        </div>

        {/* Klawiatura */}
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"].map((k) => (
            <button
              key={k}
              onClick={() => press(k)}
              className={`h-16 rounded-2xl text-2xl font-semibold shadow-inner active:scale-95 transition
                ${k === "OK" ? "bg-emerald-600 hover:bg-emerald-500" : k === "C" ? "bg-neutral-600 hover:bg-neutral-500" : "bg-neutral-700 hover:bg-neutral-600"}`}
            >
              {k}
            </button>
          ))}
        </div>
      </section>

      {/* ——— Panel demo (poza „urządzeniem”) ——— */}
      <aside className="w-full max-w-sm lg:max-w-md flex flex-col gap-4">
        <button onClick={() => setPanelOpen((v) => !v)} className="self-start text-xs text-neutral-500 hover:text-neutral-300">
          {panelOpen ? "▾ ukryj panel demo" : "▸ pokaż panel demo"}
        </button>

        {panelOpen && (
          <>
            <button
              onClick={() => setState((s) => ({ ...s, online: !s.online }))}
              className={`rounded-2xl px-5 py-4 text-left text-lg font-bold transition ${state.online ? "bg-emerald-700 hover:bg-emerald-600" : "bg-red-700 hover:bg-red-600"}`}
            >
              Zasięg: {state.online ? "ON" : "OFF"}
              <span className="block text-xs font-normal opacity-80">
                {state.online
                  ? syncError ?? "synchronizacja co 3 s"
                  : "kłódka sprawdza PIN sama, zdarzenia czekają w kolejce"}
              </span>
            </button>

            <div className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 flex flex-col gap-2">
              <label className="text-sm font-medium flex justify-between">
                <span>Bateria</span>
                <span className={battery < 20 ? "text-red-400" : "text-neutral-400"}>{battery}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={battery}
                onChange={(e) => setState((s) => setBattery(s, Number(e.target.value), lockNow(s)))}
                className="accent-emerald-500"
              />
            </div>

            <div className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 flex flex-col gap-3">
              <div className="text-sm font-medium flex justify-between">
                <span>Zegar demo</span>
                {state.clockOffsetMs !== 0 && <span className="text-xs text-amber-400">przestawiony</span>}
              </div>
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={clockInput}
                  onChange={(e) => setClockInput(e.target.value)}
                  className="flex-1 rounded-lg bg-neutral-800 px-3 py-2 text-sm [color-scheme:dark]"
                />
                <button onClick={() => clockInput && setClock(new Date(clockInput))} className="rounded-lg bg-neutral-700 px-3 text-sm hover:bg-neutral-600">
                  Ustaw
                </button>
                <button onClick={() => setClock(new Date())} className="rounded-lg bg-neutral-700 px-3 text-sm hover:bg-neutral-600">
                  Teraz
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map((p) => (
                  <button key={p.label} onClick={() => setClock(p.at())} className="rounded-lg bg-neutral-800 px-3 py-2 text-left text-sm hover:bg-neutral-700">
                    {p.label}
                    <span className="block text-[11px] text-neutral-400">{p.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 flex flex-col gap-2">
              <div className="text-sm font-medium">Dziennik kłódki</div>
              {state.history.length === 0 ? (
                <div className="text-xs text-neutral-500">Brak zdarzeń.</div>
              ) : (
                <ul className="flex flex-col gap-1 text-xs font-mono">
                  {state.history.slice(0, 8).map((e) => (
                    <li key={e.id} className="flex gap-2">
                      <span className="text-neutral-500">{new Date(e.at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span className={EVENT_STYLE[e.type]}>{e.type}</span>
                      <span className="truncate text-neutral-300">{e.detail}</span>
                      {state.queue.some((q) => q.id === e.id) && <span title="czeka na zasięg">⏳</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button onClick={resetLock} className="self-start text-xs text-neutral-500 hover:text-red-400">
              Wyczyść pamięć kłódki
            </button>
          </>
        )}
      </aside>
    </main>
  );
}
