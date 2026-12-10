// Odwołanie opłaconej rezerwacji: podgląd zwrotu na żywo, wykres „ile wraca” i potwierdzenie.
// Zasadę zwrotu liczy wspólny moduł @shared/refund (ten sam, którego używa serwer).
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { quoteRefund, refundCurve, startOf } from "@shared/refund";
import { toDate, toHHMM } from "@shared/codes";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Icon, Notice, s as ui, T } from "@/components/ui";
import { api, ApiError, type MyReservation } from "@/lib/api";
import { dayLabel, spacedPin } from "@/lib/format";
import { color, font, typeStyle, typeOf } from "@/lib/theme";

type Done = { refund: number; fee: number; feePercent: number; price: number };

const CURVE = refundCurve();

/** „za 38 min”, „za 5 h 12 min”, „jutro o 18:00”. */
function whenLabel(at: Date, now: Date): string {
  const min = Math.max(1, Math.ceil((at.getTime() - now.getTime()) / 60_000));
  if (min < 60) return `za ${min} min`;
  if (min < 24 * 60) return `za ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
  return `${dayLabel(toDate(at), now)} o ${toHHMM(at.getHours() * 60 + at.getMinutes())}`;
}

export default function CancelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [res, setRes] = useState<MyReservation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [now, setNow] = useState(() => new Date());

  const load = useCallback(async () => {
    try {
      const r = await api<{ reservations: MyReservation[] }>("/api/me");
      const found = r.reservations.find((x) => String(x.id) === id);
      if (!found) setError("Nie ma takiej rezerwacji");
      setRes(found ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się wczytać rezerwacji");
    }
  }, [id]);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, [load]);

  const cancel = async () => {
    if (!res) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<Done>(`/api/me/reservations/${res.id}/cancel`, { method: "POST" });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDone(r);
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "Nie udało się odwołać");
    } finally {
      setBusy(false);
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(tabs)/rezerwacje"));

  const header = (
    <View style={st.header}>
      <T v="title">{done ? "Odwołano" : "Odwołanie"}</T>
      <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Zamknij" style={st.close}>
        <Icon name="close" size={22} tint={color.ink} />
      </Pressable>
    </View>
  );

  if (done) {
    return (
      <ScrollView style={st.screen} contentContainerStyle={[st.content, { paddingTop: insets.top + 16 }]}>
        {header}
        <View style={[ui.panel, st.doneBox]}>
          <View style={st.doneIcon}>
            <Icon name="checkmark" size={30} tint="#fff" />
          </View>
          <T v="small">Zwrot</T>
          <T style={st.bigOk}>{done.refund} zł</T>
          <T v="small" style={{ textAlign: "center" }}>
            {done.feePercent === 0 ? "Pełny zwrot, bez opłaty." : `Opłata za późne odwołanie: ${done.fee} zł (${done.feePercent}%).`}
            {"\n"}Płatność testowa: pieniądze naprawdę nie wracają.
          </T>
        </View>
        <Notice tone="info">Kod do kłódki przestał działać. Zamek dowie się o tym przy najbliższej synchronizacji.</Notice>
        <Button title="Gotowe" onPress={close} />
      </ScrollView>
    );
  }

  if (!res) {
    return (
      <View style={[st.screen, st.content, { paddingTop: insets.top + 16 }]}>
        {header}
        {error ? <Notice tone="danger">{error}</Notice> : <ActivityIndicator style={{ marginTop: 40 }} />}
      </View>
    );
  }

  const q = quoteRefund(res.price, startOf(res.date, res.from), now);
  const ts = typeStyle[typeOf(res.facility.type)];
  const current = q.ok ? (q.hoursLeft === null ? 0 : CURVE.length - 1 - q.hoursLeft) : -1;

  return (
    <ScrollView style={st.screen} contentContainerStyle={[st.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 }]}>
      {header}

      <View style={[ui.panel, st.summary]}>
        <View style={[st.tag, { backgroundColor: ts.bg }]}>
          <T v="caption" style={{ color: ts.fg }}>
            {ts.label}
          </T>
        </View>
        <T v="heading">{res.facility.name}</T>
        <T v="small">
          {dayLabel(res.date, now)}, {res.from}–{res.to} · zapłacone {res.price} zł
        </T>
      </View>

      {!q.ok ? (
        <Notice tone="warn">{q.message}. Tej rezerwacji nie da się już odwołać.</Notice>
      ) : (
        <>
          <View style={[ui.panel, st.quote]}>
            <View style={{ flex: 1 }}>
              <T v="small">Odzyskasz teraz</T>
              <T style={[st.big, { color: q.refundPercent === 100 ? color.ok : color.ink }]}>{q.refund} zł</T>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <T style={st.percent}>{q.refundPercent}%</T>
              <T v="caption">{q.fee > 0 ? `opłata ${q.fee} zł` : "bez opłaty"}</T>
            </View>
          </View>

          {/* Wykres: zwrot w % dla każdej godziny ostatniej doby przed startem */}
          <View style={[ui.panel, st.chartBox]}>
            <T v="label">Ile wraca, gdy odwołasz</T>
            <View style={st.chart} accessibilityLabel={`Teraz zwrot ${q.refundPercent} procent. Im bliżej startu, tym mniej.`}>
              {CURVE.map((p, i) => {
                const isNow = i === current;
                const passed = i < current;
                return (
                  <View key={p.hoursLeft} style={st.barSlot}>
                    {isNow && <T style={st.nowLabel}>teraz</T>}
                    <View
                      style={[
                        st.bar,
                        { height: `${p.refundPercent}%` },
                        passed ? st.barPassed : isNow ? st.barNow : st.barAhead,
                      ]}
                    />
                  </View>
                );
              })}
            </View>
            <View style={st.axis}>
              {["24 h+", "18 h", "12 h", "6 h", "start"].map((l) => (
                <T key={l} v="caption">
                  {l}
                </T>
              ))}
            </View>
            {q.nextDropAt && q.nextRefundPercent !== null && (
              <T v="small" style={{ marginTop: 4 }}>
                {q.hoursLeft === null ? "Pełny zwrot jeszcze do " : "Zwrot spadnie do "}
                <T v="small" style={{ fontFamily: font.semibold, color: color.ink }}>
                  {q.hoursLeft === null
                    ? `${dayLabel(toDate(q.nextDropAt), now)}, ${toHHMM(q.nextDropAt.getHours() * 60 + q.nextDropAt.getMinutes())}`
                    : `${q.nextRefundPercent}% ${whenLabel(q.nextDropAt, now)}`}
                </T>
                .
              </T>
            )}
          </View>

          <View style={st.rules}>
            <Rule icon="checkmark-circle-outline" text="Do 24 h przed startem: pełny zwrot." />
            <Rule icon="trending-down" text="Potem z każdą godziną wraca mniej, a pod koniec coraz szybciej." />
            <Rule icon="time-outline" text="W ostatniej godzinie: 20%. Po starcie nie da się odwołać." />
          </View>

          {res.pin && (
            <Notice tone="warn">
              Kod {spacedPin(res.pin)} przestanie działać. Zamek odrzuci go po najbliższej synchronizacji.
            </Notice>
          )}
          {error && <Notice tone="danger">{error}</Notice>}

          <Button
            title={`Odwołaj i odzyskaj ${q.refund} zł`}
            kind="danger"
            icon="close-circle-outline"
            loading={busy}
            onPress={() =>
              Alert.alert("Odwołać rezerwację?", `Zwrot: ${q.refund} zł z ${q.price} zł. Tego nie da się cofnąć.`, [
                { text: "Nie", style: "cancel" },
                { text: "Odwołaj", style: "destructive", onPress: cancel },
              ])
            }
          />
          <Button title="Zostawiam rezerwację" kind="ghost" onPress={close} />
        </>
      )}
    </ScrollView>
  );
}

function Rule({ icon, text }: { icon: Parameters<typeof Icon>[0]["name"]; text: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <Icon name={icon} size={18} tint={color.muted} />
      <T v="small" style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  content: { padding: 20, gap: 14 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: color.surface },
  summary: { padding: 16, gap: 4 },
  tag: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginBottom: 4 },
  quote: { padding: 18, flexDirection: "row", alignItems: "flex-end", gap: 12 },
  big: { fontFamily: font.bold, fontSize: 40, letterSpacing: -1 },
  bigOk: { fontFamily: font.bold, fontSize: 44, letterSpacing: -1, color: color.ok },
  percent: { fontFamily: font.monoBold, fontSize: 24, color: color.ink },
  chartBox: { padding: 16, gap: 10 },
  chart: { height: 130, flexDirection: "row", alignItems: "flex-end", gap: 3, paddingTop: 22 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center" },
  bar: { width: "100%", borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  barPassed: { backgroundColor: color.line },
  barNow: { backgroundColor: color.ink },
  barAhead: { backgroundColor: "#9cc3ad" },
  nowLabel: { position: "absolute", top: -20, width: 60, textAlign: "center", fontFamily: font.semibold, fontSize: 12, color: color.ink },
  axis: { flexDirection: "row", justifyContent: "space-between" },
  rules: { gap: 8, paddingHorizontal: 4 },
  doneBox: { alignItems: "center", padding: 24, gap: 4 },
  doneIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: color.ok, alignItems: "center", justifyContent: "center", marginBottom: 10 },
});
