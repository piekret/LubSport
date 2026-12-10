// Obiekt: wybór dnia i godzin, potem zamówienie (wspólna płatność za kilka godzin).
import { addDays } from "@shared/slots";
import { toDate, toMin } from "@shared/codes";
import { MAX_ORDER_SLOTS } from "@shared/orders";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Icon, Notice, T } from "@/components/ui";
import { api, type Facility, type Slot } from "@/lib/api";
import { dayOfMonth, plural, weekdayShort } from "@/lib/format";
import { color, font, radius, typeOf, typeStyle } from "@/lib/theme";

type Row = { kind: "slot"; slot: Slot } | { kind: "school"; from: string; to: string };

const key = (s: { date: string; from: string }) => `${s.date} ${s.from}`;

export default function FacilityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [facility, setFacility] = useState<Facility | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [day, setDay] = useState(() => toDate(new Date()));
  const [picked, setPicked] = useState<Map<string, Slot>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const today = toDate(new Date());
      const [list, w1, w2] = await Promise.all([
        api<Facility[]>("/api/facilities"),
        api<Slot[]>(`/api/facilities/${id}/week?start=${today}`),
        api<Slot[]>(`/api/facilities/${id}/week?start=${addDays(today, 7)}`),
      ]);
      setFacility(list.find((f) => f.id === id) ?? null);
      setSlots([...w1, ...w2]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się wczytać terminów");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const days = useMemo(() => [...new Set((slots ?? []).map((s) => s.date))], [slots]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const now = new Date();
    const today = toDate(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (const s of (slots ?? []).filter((x) => x.date === day)) {
      // Godziny, które już minęły, pomijamy (blok lekcji zostaje dla kontekstu).
      if (s.state !== "szkola" && s.date === today && toMin(s.from) <= nowMin) continue;
      const last = out[out.length - 1];
      if (s.state === "szkola") {
        if (last?.kind === "school") last.to = s.to;
        else out.push({ kind: "school", from: s.from, to: s.to });
      } else out.push({ kind: "slot", slot: s });
    }
    return out;
  }, [slots, day]);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isPast = (s: Slot) => s.date < toDate(now) || (s.date === toDate(now) && toMin(s.from) <= nowMin);
  const freeOn = (d: string) => (slots ?? []).some((s) => s.date === d && s.state === "wolny" && !isPast(s));

  const toggle = (s: Slot) => {
    setError(null);
    setPicked((prev) => {
      const next = new Map(prev);
      if (next.has(key(s))) next.delete(key(s));
      else if (next.size < MAX_ORDER_SLOTS) next.set(key(s), s);
      return next;
    });
  };

  const order = async () => {
    if (!facility) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("/api/orders", {
        body: { facilityId: facility.id, slots: [...picked.values()].map(({ date, from, to }) => ({ date, from, to })) },
      });
      router.replace(`/zamowienie/${r.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się zarezerwować");
      setPicked(new Map());
      load();
    } finally {
      setBusy(false);
    }
  };

  const t = typeStyle[typeOf(facility?.type ?? "orlik")];
  const total = (facility?.pricePerHour ?? 0) * picked.size;

  return (
    <View style={{ flex: 1, backgroundColor: color.canvas }}>
      {/* Nagłówek w kolorze typu obiektu */}
      <View style={[st.header, { paddingTop: insets.top + 6, backgroundColor: t.bg, borderBottomColor: t.fg }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Wróć do mapy" style={st.back}>
          <Icon name="chevron-back" size={24} />
          <T v="label">Mapa</T>
        </Pressable>
        {facility ? (
          <View style={{ gap: 2, marginTop: 10 }}>
            <T v="caption" style={{ color: t.fg, fontFamily: font.bold }}>
              {t.label} · {facility.district ?? "Lublin"}
            </T>
            <T v="title" style={{ fontSize: 26 }}>
              {facility.name}
            </T>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 2 }}>
              <T v="small" style={{ color: color.inkSoft, flexShrink: 1 }}>
                {facility.school}
              </T>
              <T style={{ fontFamily: font.bold, fontSize: 20 }}>
                {facility.pricePerHour} zł<T v="small"> /h</T>
              </T>
            </View>
          </View>
        ) : (
          <ActivityIndicator style={{ marginVertical: 24 }} color={color.ink} />
        )}
      </View>

      {/* Dni */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={st.days}>
        {days.map((d) => {
          const on = d === day;
          const free = freeOn(d);
          return (
            <Pressable
              key={d}
              onPress={() => setDay(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${weekdayShort(d)} ${dayOfMonth(d)}${free ? "" : ", brak wolnych godzin"}`}
              style={[st.day, on && st.dayOn]}
            >
              <T style={[st.dayName, on && { color: "#fff" }]}>{weekdayShort(d)}</T>
              <T style={[st.dayNum, on && { color: "#fff" }]}>{dayOfMonth(d)}</T>
              <View style={[st.dayDot, { backgroundColor: free ? (on ? "#fff" : color.ok) : "transparent" }]} />
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Godziny */}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 8 }}>
        {!slots && !error && <ActivityIndicator color={color.ink} style={{ marginTop: 32 }} />}
        {slots && rows.length === 0 && (
          <T v="small" style={{ textAlign: "center", marginTop: 24 }}>
            Na dziś nie ma już wolnych godzin. Wybierz inny dzień.
          </T>
        )}
        {rows.map((r) =>
          r.kind === "school" ? (
            <View key={`school-${r.from}`} style={st.school}>
              <Icon name="school-outline" size={18} tint="#fff" />
              <View style={{ flex: 1 }}>
                <T v="label" style={{ color: "#fff" }}>
                  {r.from}–{r.to} · zajęte
                </T>
                <T v="small" style={{ color: "#cfe0d7" }}>
                  W tym czasie obiekt należy do szkoły
                </T>
              </View>
            </View>
          ) : (
            <SlotRow
              key={key(r.slot)}
              slot={r.slot}
              price={facility?.pricePerHour ?? 0}
              past={isPast(r.slot)}
              picked={picked.has(key(r.slot))}
              onPress={() => toggle(r.slot)}
            />
          ),
        )}
      </ScrollView>

      {/* Podsumowanie */}
      <View style={[st.bar, { paddingBottom: insets.bottom + 12 }]}>
        {error && <Notice tone="danger">{error}</Notice>}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T v="label">{picked.size ? plural(picked.size, "godzina", "godziny", "godzin") : "Wybierz godziny"}</T>
            <T v="small">{picked.size ? `Razem ${total} zł · kod PIN po płatności` : "Możesz zaznaczyć kilka"}</T>
          </View>
          <Button title={picked.size ? `Rezerwuję · ${total} zł` : "Rezerwuję"} onPress={order} loading={busy} disabled={!picked.size} />
        </View>
      </View>
    </View>
  );
}

function SlotRow({ slot, price, past, picked, onPress }: { slot: Slot; price: number; past: boolean; picked: boolean; onPress: () => void }) {
  const taken = slot.state !== "wolny";
  const off = taken || past;
  const label = taken ? "Zajęte" : past ? "Minęło" : `${price} zł`;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked, disabled: off }}
      accessibilityLabel={`${slot.from} do ${slot.to}, ${label}`}
      style={({ pressed }) => [st.slot, off && st.slotOff, picked && st.slotOn, pressed && { opacity: 0.85 }]}
    >
      <T style={[st.slotTime, off && { color: color.muted }, picked && { color: "#fff" }]}>
        {slot.from}–{slot.to}
      </T>
      <T style={[st.slotLabel, picked && { color: "#fff" }, off && { color: color.muted }]}>{label}</T>
      <View style={[st.check, picked && st.checkOn, off && { opacity: 0 }]}>
        {picked && <Icon name="checkmark" size={16} tint={color.ink} />}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 16, borderBottomWidth: 3 },
  back: { flexDirection: "row", alignItems: "center", marginLeft: -6, alignSelf: "flex-start", minHeight: 44 },
  days: { paddingHorizontal: 12, paddingVertical: 12, gap: 8 },
  day: {
    width: 54,
    minHeight: 72,
    paddingVertical: 8,
    borderRadius: radius.control,
    alignItems: "center",
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
  },
  dayOn: { backgroundColor: color.ink, borderColor: color.ink },
  dayName: { fontFamily: font.medium, fontSize: 12, color: color.muted },
  dayNum: { fontFamily: font.bold, fontSize: 20, color: color.ink, fontVariant: ["tabular-nums"] },
  dayDot: { width: 5, height: 5, borderRadius: 3, marginTop: 3 },
  school: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.control,
    backgroundColor: "#1f3d33",
  },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: radius.control,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
    gap: 12,
  },
  slotOff: { backgroundColor: color.subtle, borderStyle: "dashed" },
  slotOn: { backgroundColor: color.ink, borderColor: color.ink },
  slotTime: { flex: 1, fontFamily: font.semibold, fontSize: 17, color: color.ink, fontVariant: ["tabular-nums"] },
  slotLabel: { fontFamily: font.medium, fontSize: 15, color: color.ok },
  check: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: color.lineStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: "#fff", borderColor: "#fff" },
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.surface,
    borderTopWidth: 1,
    borderTopColor: color.line,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
});
