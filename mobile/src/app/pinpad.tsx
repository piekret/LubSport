// Pinpad kłódki na iPada. Cała weryfikacja PIN-u dzieje się TUTAJ (verifyPin z src/lib/codes.ts przez
// tryPin z src/lib/lock.ts), więc kłódka otwiera też bez zasięgu. Serwer jest potrzebny tylko do synchronizacji.
// Menu serwisowe: przytrzymaj napis LubSport na obudowie przez 2 sekundy.
// Synchronizacja wysyła klucz zamka (`Authorization: Bearer …`), wpisany raz przy „Montaż kłódki”.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { findPinWindow, isSchoolTime, toDate, toHHMM } from "@shared/codes";
import { applySync, confirmAck, initialLockState, lockNow, setBattery, tryPin, type LockState, type SyncResponse } from "@shared/lock";
import { useAudioPlayer } from "expo-audio";
import { useKeepAwake } from "expo-keep-awake";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Icon, T } from "@/components/ui";
import { api, API_BASE, ApiError, type Facility } from "@/lib/api";
import { dayLabel } from "@/lib/format";
import { color, font } from "@/lib/theme";

const PIN_LENGTH = 6;
const SYNC_EVERY_MS = 3000;
const LOCK_KEY = "lubsport-pinpad:lock";
// Klucz zamka (od operatora, `npm run lock:key` na serwerze). Bez niego serwer nie odda sekretu obiektu.
const LOCK_SECRET_KEY = "lubsport-pinpad:key";
// Klucz demo działa tylko na lokalnym serwerze deweloperskim (src/lib/lock-auth.ts).
const DEV_LOCK_KEY = __DEV__ ? "lubsport-zamek-demo" : "";
const stateKey = (lockId: string) => `lubsport-lock:${lockId}`;

type Feedback = { kind: "ok" | "err"; message: string; detail?: string } | null;
// unacked: plan zapisany na iPadzie, ale serwer jeszcze nie przyjął potwierdzenia (POST …/sync/ack).
// denied: serwer odrzucił klucz zamka (401).
type Net = "ok" | "off" | "error" | "unacked" | "denied";

const DAYS = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];

export default function Pinpad() {
  useKeepAwake();
  const [lockId, setLockId] = useState<string | null | undefined>(undefined);
  const [lockKey, setLockKey] = useState("");

  useEffect(() => {
    AsyncStorage.multiGet([LOCK_KEY, LOCK_SECRET_KEY]).then(([[, id], [, key]]) => {
      setLockKey(key ?? DEV_LOCK_KEY);
      setLockId(id);
    });
  }, []);

  const choose = async (id: string | null, key?: string) => {
    if (key !== undefined) {
      await AsyncStorage.setItem(LOCK_SECRET_KEY, key);
      setLockKey(key);
    }
    if (id) await AsyncStorage.setItem(LOCK_KEY, id);
    else await AsyncStorage.removeItem(LOCK_KEY);
    setLockId(id);
  };

  if (lockId === undefined) return <View style={{ flex: 1, backgroundColor: color.housingEdge }} />;
  if (!lockId) return <LockPicker initialKey={lockKey} onPick={choose} />;
  return <Device key={lockId} lockId={lockId} lockKey={lockKey} onChangeLock={() => choose(null)} />;
}

// ——— urządzenie ————————————————————————————————————————————————

function Device({ lockId, lockKey, onChangeLock }: { lockId: string; lockKey: string; onChangeLock: () => void }) {
  const lockAuth = { authorization: `Bearer ${lockKey}` };
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [state, setState] = useState<LockState | null>(null);
  const [input, setInput] = useState("");
  // Ref zamiast wartości z renderu: szybkie tapnięcia nie gubią cyfr.
  const inputRef = useRef("");
  // Okno ostatniego „kodu na inny termin”: menu serwisowe umie przestawić na nie zegar demo.
  const [lastWindow, setLastWindow] = useState<PinWindow | null>(null);
  const setEntry = (v: string) => {
    inputRef.current = v;
    setInput(v);
  };
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [net, setNet] = useState<Net>("ok");
  const [menu, setMenu] = useState(false);
  const [clockOpen, setClockOpen] = useState(false);
  const [, setTick] = useState(0);
  const stateRef = useRef<LockState | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shake = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;

  const keySound = useAudioPlayer(require("../../assets/sounds/key.wav"));
  const okSound = useAudioPlayer(require("../../assets/sounds/ok.wav"));
  const errSound = useAudioPlayer(require("../../assets/sounds/err.wav"));
  const play = (p: typeof keySound) => {
    try {
      p.seekTo(0);
      p.play();
    } catch {
      // brak dźwięku nie psuje demo
    }
  };

  // Stan kłódki: z pamięci iPada, zapis po każdej zmianie.
  useEffect(() => {
    AsyncStorage.getItem(stateKey(lockId)).then((raw) => {
      let s = initialLockState(lockId);
      try {
        if (raw) {
          const saved = JSON.parse(raw) as Partial<LockState>;
          if (saved.lockId === lockId) s = { ...s, ...saved };
        }
      } catch {
        // uszkodzony wpis: zaczynamy od zera
      }
      stateRef.current = s;
      setState(s);
    });
  }, [lockId]);

  // Zwraca, czy stan trafił do pamięci iPada: potwierdzenie synchronizacji wysyłamy dopiero po zapisie.
  const update = useCallback(
    (fn: (s: LockState) => LockState): Promise<boolean> => {
      const cur = stateRef.current;
      if (!cur) return Promise.resolve(false);
      const next = fn(cur);
      stateRef.current = next;
      setState(next);
      return AsyncStorage.setItem(stateKey(lockId), JSON.stringify(next)).then(
        () => true,
        () => false,
      );
    },
    [lockId],
  );

  // Synchronizacja co 3 s, gdy „Zasięg” jest włączony. Jeden cykl naraz: sync + potwierdzenie mogą trwać dłużej niż 3 s.
  const syncing = useRef(false);
  const sync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      await syncOnce();
    } finally {
      syncing.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockId, update]);

  const syncOnce = async () => {
    const s = stateRef.current;
    if (!s) return;
    if (!s.online) {
      setNet("off");
      return;
    }
    const sent = s.queue.map((e) => e.id);
    try {
      const res = await api<SyncResponse>(`/api/locks/${lockId}/sync`, {
        body: { events: s.queue, battery: s.battery },
        headers: lockAuth,
        timeoutMs: 4000,
      });
      const saved = await update((cur) => applySync(cur, res, sent));
      if (!saved) {
        // Bez zapisu nie potwierdzamy: panel dyrektora nie może pokazać planu, którego zamek nie ma.
        setNet("unacked");
        return;
      }
    } catch (e) {
      setNet(e instanceof ApiError && e.status === 401 ? "denied" : "error");
      return;
    }
    // Potwierdzenie zapisu. Nieudane zostaje w ackPending i leci znowu przy następnym cyklu.
    const issuedAt = stateRef.current?.ackPending;
    if (!issuedAt) {
      setNet("ok");
      return;
    }
    try {
      await api(`/api/locks/${lockId}/sync/ack`, { body: { issuedAt }, headers: lockAuth, timeoutMs: 4000 });
      await update((cur) => confirmAck(cur, issuedAt));
      setNet("ok");
    } catch {
      setNet("unacked");
    }
  };

  useEffect(() => {
    if (!state) return;
    sync();
    const t = setInterval(sync, SYNC_EVERY_MS);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!state, state?.online, sync]);

  // Zegar na wyświetlaczu.
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const show = (f: Feedback) => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setFeedback(f);
    feedbackTimer.current = setTimeout(() => setFeedback(null), f?.kind === "ok" ? 3500 : 3000);
  };

  const submit = (pin: string) => {
    const s = stateRef.current;
    if (!s || pin.length === 0) return;
    const now = lockNow(s);
    const { state: next, result } = tryPin(s, pin, now);
    update(() => next);
    setEntry("");

    if (result.ok) {
      play(okSound);
      show({ kind: "ok", message: "Otwarte", detail: result.detail });
      glow.setValue(1);
      Animated.timing(glow, { toValue: 0, duration: 3200, useNativeDriver: false }).start();
      return;
    }
    play(errSound);
    show({ kind: "err", message: result.message });
    Animated.sequence(
      [14, -12, 9, -6, 3, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 55, useNativeDriver: true })),
    ).start();

    // Dobry kod o złej porze: kłódka sama (offline) mówi, na kiedy jest wydany.
    if (result.message === "Kod nieważny" && s.config) {
      const cfg = s.config;
      setTimeout(() => {
        const w = findPinWindow({ secret: cfg.secret, facilityId: cfg.facilityId, pin, around: now });
        if (!w) return;
        setLastWindow(w);
        show({ kind: "err", message: "Kod na inny termin", detail: `${dayLabel(w.date, now)}, ${w.from}–${w.to}` });
      }, 30);
    }
  };

  const press = (key: string) => {
    if (feedback?.kind === "ok") setFeedback(null);
    if (key === "C") {
      play(keySound);
      setEntry(inputRef.current.slice(0, -1));
      return;
    }
    if (key === "OK") {
      submit(inputRef.current);
      return;
    }
    if (inputRef.current.length >= PIN_LENGTH) return;
    play(keySound);
    const next = inputRef.current + key;
    setEntry(next);
    if (next.length === PIN_LENGTH) setTimeout(() => submit(next), 120);
  };

  if (!state) return <View style={{ flex: 1, backgroundColor: color.housingEdge }} />;

  const now = lockNow(state);
  const cfg = state.config;
  const school = cfg ? isSchoolTime(now, cfg.schoolBlocks) : false;
  const lockedFor = state.lockedUntil && now.getTime() < state.lockedUntil ? Math.ceil((state.lockedUntil - now.getTime()) / 1000) : 0;
  const battery = state.battery ?? 100;
  const clockShifted = Math.abs(state.clockOffsetMs) > 60_000;

  // Rozmiar: urządzenie wypełnia iPada (w pionie i w poziomie), żeby jury widziało je z daleka.
  // Wysokość urządzenia to ok. 1,4 × szerokość, stąd dzielnik.
  // 44 = stopka, 62 = pasek prowadzącego nad kłódką.
  const deviceW = Math.min(width - 28, (height - insets.top - insets.bottom - 44 - 62) / 1.4, 900);
  const sc = deviceW / 520; // skala względem projektu bazowego
  const keyH = Math.max(64, deviceW * 0.19);
  const sm = { fontSize: 13 * sc, lineHeight: 17 * sc };

  const ledColor = feedback?.kind === "ok" ? "#3ee07a" : feedback?.kind === "err" || lockedFor ? "#ff4d3d" : "#2c3a33";

  return (
    <View style={[st.room, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Pasek prowadzącego (poza kłódką): z lewej powrót do wyboru zamka, z prawej zdjęcie blokady i zegar demo. */}
      <View style={[st.hostBar, { width: deviceW }]}>
        <Pressable
          onPress={onChangeLock}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Zmień zamek. Teraz: ${cfg ? `${cfg.facilityName}, ${cfg.lockName}` : lockId}`}
          style={({ pressed }) => [st.hostBtn, pressed && { opacity: 0.7 }]}
        >
          <Icon name="chevron-back" size={18} tint="#c9cdd2" />
          <T style={st.hostBtnText}>Zmień zamek</T>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => {
            setEntry("");
            update((s) => ({ ...s, lockedUntil: null, failCount: 0 }));
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Odblokuj klawiaturę kłódki"
          style={({ pressed }) => [st.hostBtn, lockedFor > 0 && st.hostBtnAlert, pressed && { opacity: 0.7 }]}
        >
          <Icon name="lock-open-outline" size={18} tint={lockedFor > 0 ? "#fff" : "#c9cdd2"} />
          <T style={[st.hostBtnText, lockedFor > 0 && { color: "#fff" }]}>Odblokuj</T>
        </Pressable>
        <Pressable
          onPress={() => setClockOpen(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Godzina kłódki: ${DAYS[now.getDay()]} ${toHHMM(now.getHours() * 60 + now.getMinutes())}. Zmień`}
          style={({ pressed }) => [st.hostBtn, clockShifted && st.hostBtnShifted, pressed && { opacity: 0.7 }]}
        >
          <Icon name="time-outline" size={18} tint={clockShifted ? "#16191d" : "#c9cdd2"} />
          <T style={[st.hostBtnText, { fontFamily: font.monoBold }, clockShifted && { color: "#16191d" }]}>
            {DAYS[now.getDay()]} {toHHMM(now.getHours() * 60 + now.getMinutes())}
          </T>
        </Pressable>
      </View>

      <Animated.View
        style={[
          st.device,
          { width: deviceW, padding: 26 * sc, gap: 22 * sc, borderRadius: 36 * sc, transform: [{ translateX: shake }] },
        ]}
      >
        {/* Pasek górny: logo (przytrzymaj = menu serwisowe) i dioda */}
        <View style={st.deviceTop}>
          <Pressable onLongPress={() => setMenu(true)} delayLongPress={1600} hitSlop={12} accessibilityLabel="LubSport. Przytrzymaj, aby otworzyć menu serwisowe">
            {/* Znak z napisem na ciemne tło (obudowa kłódki) */}
            <Image source={require("../../assets/brand/logo-wordmark-dark.png")} style={{ width: 139 * sc, height: 20 * sc }} accessible={false} />
          </Pressable>
          <Animated.View
            style={[
              st.led,
              {
                width: 16 * sc,
                height: 16 * sc,
                borderRadius: 8 * sc,
                backgroundColor: ledColor,
                shadowColor: ledColor,
                shadowOpacity: feedback || lockedFor ? 0.9 : 0,
              },
            ]}
            accessibilityLabel={feedback?.kind === "ok" ? "Dioda zielona" : feedback ? "Dioda czerwona" : "Dioda wyłączona"}
          />
        </View>

        {/* Wyświetlacz LCD */}
        <Animated.View
          style={[
            st.lcd,
            {
              paddingHorizontal: 18 * sc,
              paddingVertical: 14 * sc,
              borderRadius: 12 * sc,
              gap: 6 * sc,
              backgroundColor: glow.interpolate({ inputRange: [0, 1], outputRange: [color.lcd, "#b9e8b0"] }),
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <View style={st.lcdRow}>
            <T style={[st.lcdSmall, sm]} numberOfLines={1}>
              {cfg ? `${cfg.facilityName} · ${cfg.lockName}` : "Kłódka nieskonfigurowana"}
            </T>
            <T style={[st.lcdSmall, sm, clockShifted && { textDecorationLine: "underline" }]}>
              {DAYS[now.getDay()]} {toHHMM(now.getHours() * 60 + now.getMinutes())}
            </T>
          </View>

          <View style={[st.lcdMain, { minHeight: 96 * sc }]}>
            {feedback ? (
              <View style={{ alignItems: "center", gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 * sc, maxWidth: "100%" }}>
                  <Icon name={feedback.kind === "ok" ? "lock-open" : "close-circle"} size={deviceW * 0.065} tint={color.lcdInk} />
                  <T
                    style={[st.lcdBig, { fontSize: deviceW * 0.065, flexShrink: 1 }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.5}
                  >
                    {feedback.message}
                  </T>
                </View>
                {feedback.detail && <T style={[st.lcdDetail, { fontSize: 17 * sc, lineHeight: 23 * sc }]}>{feedback.detail}</T>}
              </View>
            ) : lockedFor ? (
              <View style={{ alignItems: "center" }}>
                <T style={[st.lcdBig, { fontSize: deviceW * 0.065 }]}>Zablokowano</T>
                <T style={[st.lcdDetail, { fontSize: 17 * sc, lineHeight: 23 * sc }]}>
                  Spróbuj za {Math.floor(lockedFor / 60)}:{String(lockedFor % 60).padStart(2, "0")}
                </T>
              </View>
            ) : (
              <View style={{ flexDirection: "row", gap: deviceW * 0.03 }} accessibilityLabel={`Wpisano ${input.length} z ${PIN_LENGTH} cyfr`}>
                {Array.from({ length: PIN_LENGTH }, (_, i) => (
                  <View key={i} style={[st.cell, { width: deviceW * 0.09, height: deviceW * 0.12 }, i === 3 && { marginLeft: deviceW * 0.03 }]}>
                    <T style={[st.lcdBig, { fontSize: deviceW * 0.085 }]}>{input[i] ? "•" : ""}</T>
                    <View style={[st.cellLine, i === input.length && { backgroundColor: color.lcdInk }]} />
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={st.lcdRow}>
            <T style={[st.lcdSmall, sm]}>{school ? "Trwają lekcje: tylko kod serwisowy" : "Wpisz kod z biletu"}</T>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Icon name={state.online && net === "ok" ? "cellular" : "cellular-outline"} size={14 * sc} tint={color.lcdDim} />
              <T style={[st.lcdSmall, sm, battery < 20 && { fontFamily: font.monoBold, color: color.lcdInk }]}>{battery}%</T>
            </View>
          </View>
        </Animated.View>

        {/* Klawiatura */}
        <View style={[st.keys, { rowGap: 14 * sc }]}>
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"].map((k) => (
            <Pressable
              key={k}
              onPress={() => press(k)}
              accessibilityRole="button"
              accessibilityLabel={k === "C" ? "Usuń cyfrę" : k === "OK" ? "Zatwierdź" : k}
              style={({ pressed }) => [
                st.key,
                { height: keyH, borderRadius: 18 * sc, borderBottomWidth: 5 * sc },
                k === "OK" && st.keyOk,
                pressed && st.keyPressed,
              ]}
            >
              {k === "C" ? (
                <Icon name="backspace-outline" size={keyH * 0.32} tint="#c9cdd2" />
              ) : (
                <T style={[st.keyText, { fontSize: keyH * (k === "OK" ? 0.3 : 0.4) }, k === "OK" && { color: "#fff" }]}>{k}</T>
              )}
            </Pressable>
          ))}
        </View>
      </Animated.View>

      {/* Stopka poza urządzeniem: stan sieci (dyskretny, dla prowadzącego) */}
      <View style={st.foot}>
        <View style={[st.netDot, { backgroundColor: !state.online || net === "unacked" ? "#e0a03a" : net === "ok" ? "#3ee07a" : "#ff4d3d" }]} />
        <T style={st.footText}>
          {!state.online
            ? `Bez zasięgu · ${state.queue.length} zdarzeń czeka`
            : net === "ok"
              ? "Zsynchronizowano"
              : net === "unacked"
                ? "Plan zapisany, serwer jeszcze nie potwierdził"
                : net === "denied"
                  ? "Serwer odrzucił klucz zamka: „Zmień zamek” i wpisz klucz od operatora"
                  : `Brak połączenia z ${API_BASE.replace(/^https?:\/\//, "")}`}
        </T>
      </View>

      <ClockSheet
        visible={clockOpen}
        now={now}
        shifted={clockShifted}
        lastWindow={lastWindow}
        onClose={() => setClockOpen(false)}
        update={update}
      />

      <ServiceMenu
        visible={menu}
        state={state}
        now={now}
        onClose={() => setMenu(false)}
        onChangeLock={onChangeLock}
        update={update}
        onSync={sync}
        lastWindow={lastWindow}
      />
    </View>
  );
}

type PinWindow = { date: string; from: string; to: string };

/** Przestaw zegar demo kłódki tak, żeby „teraz” było `target`. */
function setClock(update: (fn: (s: LockState) => LockState) => void, target: Date) {
  const offset = target.getTime() - Date.now();
  update((s) => ({ ...s, clockOffsetMs: offset }));
}

const CLOCK_HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 … 22:00

// ——— zegar demo (prawy górny róg) ——————————————————————————————————————
// Na prezentacji rezerwacja bywa na inną godzinę niż ta na sali: wybierz dzień i godzinę z biletu,
// a kłódka ustawi się na 5 min po jej początku, więc PIN z biletu otworzy.

function ClockSheet({
  visible,
  now,
  shifted,
  lastWindow,
  onClose,
  update,
}: {
  visible: boolean;
  now: Date;
  shifted: boolean;
  lastWindow: PinWindow | null;
  onClose: () => void;
  update: (fn: (s: LockState) => LockState) => void;
}) {
  const real = new Date();
  const days = Array.from({ length: 7 }, (_, i) => new Date(real.getFullYear(), real.getMonth(), real.getDate() + i));
  const nowDate = toDate(now);
  const selected = days.find((d) => toDate(d) === nowDate) ?? days[0];
  const at = (day: Date, hh: number, mm: number) =>
    setClock(update, new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm));
  const shift = (ms: number) => update((s) => ({ ...s, clockOffsetMs: s.clockOffsetMs + ms }));

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="formSheet" onRequestClose={onClose}>
      <ScrollView style={{ flex: 1, backgroundColor: color.canvas }} contentContainerStyle={{ padding: 24, gap: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="title">Godzina kłódki</T>
          <Button title="Gotowe" onPress={onClose} />
        </View>
        <T v="body">
          Kłódka myśli, że jest {dayLabel(nowDate)}, {toHHMM(now.getHours() * 60 + now.getMinutes())}
          {shifted ? " (zegar demo)." : " (czas rzeczywisty)."}
        </T>

        {lastWindow && (
          <Button
            title={`Na termin ostatniego kodu: ${dayLabel(lastWindow.date)}, ${lastWindow.from}`}
            icon="ticket-outline"
            onPress={() => {
              const [y, mo, d] = lastWindow.date.split("-").map(Number);
              const [hh, mm] = lastWindow.from.split(":").map(Number);
              setClock(update, new Date(y, mo - 1, d, hh, mm + 5));
              onClose();
            }}
          />
        )}

        <Section title="Dzień">
          <View style={st.wrap}>
            {days.map((d) => {
              const on = toDate(d) === toDate(selected);
              return (
                <Pressable
                  key={toDate(d)}
                  onPress={() => at(d, now.getHours(), now.getMinutes())}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[st.chip, on && st.chipOn]}
                >
                  <T v="label" style={on ? { color: "#fff" } : undefined}>
                    {dayLabel(toDate(d), real)}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </Section>

        <Section title="Godzina z biletu" lead="Ustawia 5 min po pełnej godzinie, żeby PIN na tę godzinę od razu zadziałał.">
          <View style={st.wrap}>
            {CLOCK_HOURS.map((h) => {
              const on = now.getHours() === h && toDate(now) === toDate(selected);
              return (
                <Pressable
                  key={h}
                  onPress={() => {
                    at(selected, h, 5);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Ustaw ${h}:05`}
                  style={[st.chip, st.hourChip, on && st.chipOn]}
                >
                  <T style={[st.hourText, on && { color: "#fff" }]}>{String(h).padStart(2, "0")}:00</T>
                </Pressable>
              );
            })}
          </View>
          <View style={[st.wrap, { marginTop: 8 }]}>
            <Button title="−15 min" kind="secondary" onPress={() => shift(-15 * 60_000)} />
            <Button title="+15 min" kind="secondary" onPress={() => shift(15 * 60_000)} />
          </View>
        </Section>

        <Button
          title="Czas rzeczywisty"
          kind="secondary"
          icon="refresh"
          onPress={() => {
            update((s) => ({ ...s, clockOffsetMs: 0 }));
            onClose();
          }}
        />
      </ScrollView>
    </Modal>
  );
}

// ——— menu serwisowe (dla prowadzącego demo) ———————————————————————————

function ServiceMenu({
  visible,
  state,
  now,
  onClose,
  onChangeLock,
  update,
  onSync,
  lastWindow,
}: {
  visible: boolean;
  state: LockState;
  now: Date;
  onClose: () => void;
  onChangeLock: () => void;
  update: (fn: (s: LockState) => LockState) => void;
  onSync: () => void;
  lastWindow: PinWindow | null;
}) {
  const shift = (ms: number) => update((s) => ({ ...s, clockOffsetMs: s.clockOffsetMs + ms }));
  // Ustaw zegar demo na najbliższy dzień tygodnia `wd` (1=pn … 7=nd) o godzinie hh:mm.
  const setTo = (wd: number, hh: number, mm: number) => {
    const real = new Date();
    const target = new Date(real);
    const cur = ((real.getDay() + 6) % 7) + 1;
    target.setDate(real.getDate() + ((wd - cur + 7) % 7));
    target.setHours(hh, mm, 0, 0);
    update((s) => ({ ...s, clockOffsetMs: target.getTime() - real.getTime() }));
  };
  // Ustaw zegar na 5 min po początku okna kodu, żeby ten sam PIN otworzył kłódkę.
  const jumpTo = (w: PinWindow) => {
    const [y, mo, d] = w.date.split("-").map(Number);
    const [hh, mm] = w.from.split(":").map(Number);
    const target = new Date(y, mo - 1, d, hh, mm + 5);
    update((s) => ({ ...s, clockOffsetMs: target.getTime() - Date.now() }));
  };
  const battery = state.battery ?? 100;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="formSheet" onRequestClose={onClose}>
      <ScrollView style={{ flex: 1, backgroundColor: color.canvas }} contentContainerStyle={{ padding: 24, gap: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T v="title">Menu serwisowe</T>
          <Button title="Zamknij" kind="secondary" onPress={onClose} />
        </View>

        <Section title="Zasięg" lead="Wyłącz, żeby pokazać, że kłódka sprawdza kody bez internetu.">
          <View style={st.rowBetween}>
            <T v="label">{state.online ? "Online: synchronizacja co 3 s" : "Offline: zdarzenia czekają w kolejce"}</T>
            <Switch value={state.online} onValueChange={(v) => update((s) => ({ ...s, online: v }))} />
          </View>
          <Button title="Synchronizuj teraz" kind="secondary" icon="sync" onPress={onSync} disabled={!state.online} />
        </Section>

        <Section title="Zegar demo" lead={`Kłódka myśli, że jest ${dayLabel(toDate(now))}, ${toHHMM(now.getHours() * 60 + now.getMinutes())}.`}>
          <View style={st.wrap}>
            <Button title="−1 dzień" kind="secondary" onPress={() => shift(-86_400_000)} />
            <Button title="−1 h" kind="secondary" onPress={() => shift(-3_600_000)} />
            <Button title="+1 h" kind="secondary" onPress={() => shift(3_600_000)} />
            <Button title="+1 dzień" kind="secondary" onPress={() => shift(86_400_000)} />
          </View>
          {lastWindow && (
            <Button
              title={`Na termin ostatniego kodu: ${dayLabel(lastWindow.date, new Date())}, ${lastWindow.from}`}
              icon="ticket-outline"
              onPress={() => jumpTo(lastWindow)}
            />
          )}
          <View style={st.wrap}>
            <Button title="Środa 10:00 (lekcje)" kind="secondary" icon="school-outline" onPress={() => setTo(3, 10, 0)} />
            <Button title="Wtorek 18:30 (klub)" kind="secondary" icon="people-outline" onPress={() => setTo(2, 18, 30)} />
            <Button title="Czas rzeczywisty" icon="time-outline" onPress={() => update((s) => ({ ...s, clockOffsetMs: 0 }))} />
          </View>
        </Section>

        <Section title="Bateria" lead="Poniżej 20% operator dostaje alert (S7).">
          <View style={st.wrap}>
            <Button title="−10%" kind="secondary" onPress={() => update((s) => setBattery(s, battery - 10, lockNow(s)))} />
            <T style={{ fontFamily: font.monoBold, fontSize: 28, minWidth: 90, textAlign: "center" }}>{battery}%</T>
            <Button title="+10%" kind="secondary" onPress={() => update((s) => setBattery(s, battery + 10, lockNow(s)))} />
            <Button title="18%" kind="danger" onPress={() => update((s) => setBattery(s, 18, lockNow(s)))} />
            <Button title="100%" kind="secondary" onPress={() => update((s) => setBattery(s, 100, lockNow(s)))} />
          </View>
        </Section>

        <Section title="Klawiatura" lead={`Błędne próby z rzędu: ${state.failCount}. Po 5 blokada na 5 min i alert u operatora.`}>
          <Button
            title="Zdejmij blokadę"
            kind="secondary"
            icon="lock-open-outline"
            onPress={() => update((s) => ({ ...s, lockedUntil: null, failCount: 0 }))}
          />
        </Section>

        <Section title="Ostatnie zdarzenia">
          {state.history.length === 0 && <T v="small">Brak zdarzeń</T>}
          {state.history.slice(0, 8).map((e) => (
            <View key={e.id} style={st.rowBetween}>
              <T v="small" style={{ color: e.type === "OTWARCIE" ? color.ok : e.type === "BATERIA" ? color.warn : color.danger, fontFamily: font.semibold }}>
                {e.type}
              </T>
              <T v="small" style={{ flex: 1, marginLeft: 12 }} numberOfLines={1}>
                {e.detail}
              </T>
              <T v="caption">{new Date(e.at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</T>
            </View>
          ))}
        </Section>

        <Section title="Montaż" lead={`Zamek: ${state.lockId}. Serwer: ${API_BASE}`}>
          <Button
            title="Zmień zamek"
            kind="danger"
            icon="swap-horizontal"
            onPress={() => {
              onClose();
              onChangeLock();
            }}
          />
        </Section>
      </ScrollView>
    </Modal>
  );
}

function Section({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <View style={st.section}>
      <T v="heading">{title}</T>
      {lead && <T v="small">{lead}</T>}
      <View style={{ gap: 10, marginTop: 6 }}>{children}</View>
    </View>
  );
}

// ——— wybór zamka przy pierwszym uruchomieniu (montaż) ———————————————————

function LockPicker({ initialKey, onPick }: { initialKey: string; onPick: (id: string, key: string) => void }) {
  const insets = useSafeAreaInsets();
  const [key, setKey] = useState(initialKey);
  const keyOk = key.trim().length > 0;
  const [list, setList] = useState<Facility[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<Facility[]>("/api/facilities")
      .then(setList)
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: color.housingEdge }} contentContainerStyle={{ padding: 32, paddingTop: insets.top + 40, gap: 16, maxWidth: 640, width: "100%", alignSelf: "center" }}>
      <T v="title" style={{ color: "#fff" }}>
        Montaż kłódki
      </T>
      <T v="body" style={{ color: "#aab1b8" }}>
        Wybierz, na których drzwiach wisi ten iPad. Kłódka pobierze sekret obiektu i plan lekcji, a potem działa także bez internetu.
      </T>
      <View style={{ gap: 6 }}>
        <T v="label" style={{ color: "#fff" }}>
          Klucz zamka
        </T>
        <TextInput
          value={key}
          onChangeText={setKey}
          placeholder="Klucz od operatora MOSiR"
          placeholderTextColor="#6b737b"
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
          accessibilityLabel="Klucz zamka"
          style={st.keyInput}
        />
        <T v="small" style={{ color: "#8a929a" }}>
          Bez klucza serwer nie wyda kłódce sekretu obiektu. Wpisujesz go raz, iPad go zapamięta.
        </T>
      </View>
      {error && (
        <View style={{ gap: 10 }}>
          <T v="body" style={{ color: "#ff8a7a" }}>
            {error}. Serwer: {API_BASE}
          </T>
          <Button title="Spróbuj ponownie" kind="secondary" icon="refresh" onPress={load} />
        </View>
      )}
      {list?.map((f) => (
        <View key={f.id} style={{ gap: 8, marginTop: 8 }}>
          <T v="label" style={{ color: "#fff" }}>
            {f.name} <T v="small" style={{ color: "#8a929a" }}>· {f.school}</T>
          </T>
          <View style={st.wrap}>
            {f.locks.map((l) => (
              <Pressable
                key={l.id}
                onPress={() => onPick(l.id, key.trim())}
                disabled={!keyOk}
                style={({ pressed }) => [st.pick, !keyOk && { opacity: 0.4 }, pressed && { backgroundColor: color.key }]}
                accessibilityRole="button"
                accessibilityState={{ disabled: !keyOk }}
              >
                <Icon name="lock-closed-outline" size={18} tint="#c9cdd2" />
                <T v="label" style={{ color: "#fff" }}>
                  {l.name}
                </T>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  room: { flex: 1, backgroundColor: color.housingEdge, alignItems: "center", justifyContent: "center", gap: 18 },
  device: {
    backgroundColor: color.housing,
    borderRadius: 36,
    padding: 26,
    gap: 22,
    borderWidth: 2,
    borderColor: "#3b4046",
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
  },
  deviceTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  led: { width: 16, height: 16, borderRadius: 8, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, borderWidth: 1, borderColor: "#00000055" },
  lcd: {
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: 3,
    borderColor: "#171a1d",
    gap: 6,
  },
  lcdRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  lcdSmall: { fontFamily: font.mono, fontSize: 13, color: color.lcdDim, flexShrink: 1 },
  lcdMain: { minHeight: 96, alignItems: "center", justifyContent: "center" },
  lcdBig: { fontFamily: font.monoBold, color: color.lcdInk },
  lcdDetail: { fontFamily: font.mono, fontSize: 17, color: color.lcdInk },
  cell: { alignItems: "center", justifyContent: "flex-end" },
  cellLine: { height: 3, alignSelf: "stretch", backgroundColor: color.lcdDim, opacity: 0.5, borderRadius: 2 },
  keys: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 },
  key: {
    width: "31%",
    borderRadius: 18,
    backgroundColor: color.key,
    borderBottomWidth: 5,
    borderBottomColor: color.keyEdge,
    alignItems: "center",
    justifyContent: "center",
  },
  keyOk: { backgroundColor: "#1f7a4d", borderBottomColor: "#145334" },
  keyPressed: { transform: [{ translateY: 3 }], borderBottomWidth: 2, opacity: 0.9 },
  keyText: { fontFamily: font.semibold, color: "#eef0f2" },
  foot: { flexDirection: "row", alignItems: "center", gap: 8, opacity: 0.8 },
  hostBar: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  hostBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#3b4046",
    backgroundColor: color.housing,
  },
  hostBtnShifted: { backgroundColor: "#f2c14e", borderColor: "#f2c14e" },
  hostBtnAlert: { backgroundColor: "#c8372b", borderColor: "#c8372b" },
  hostBtnText: { fontFamily: font.semibold, fontSize: 16, color: "#eef0f2" },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: color.ink, borderColor: color.ink },
  hourChip: { minWidth: 84 },
  hourText: { fontFamily: font.monoBold, fontSize: 17, color: color.ink },
  netDot: { width: 8, height: 8, borderRadius: 4 },
  footText: { fontFamily: font.medium, fontSize: 13, color: "#8a929a" },
  section: { backgroundColor: color.surface, borderRadius: 12, borderWidth: 1, borderColor: color.line, padding: 18, gap: 4 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  keyInput: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3b4046",
    backgroundColor: color.housing,
    color: "#fff",
    fontFamily: font.mono,
    fontSize: 17,
  },
  pick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3b4046",
    backgroundColor: color.housing,
  },
});
