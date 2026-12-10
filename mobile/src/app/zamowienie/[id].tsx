// Płatność (udawana) i bilet. Odpytujemy zamówienie co 2 s, jak strona www.
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ticket } from "@/components/Ticket";
import { Button, Icon, Notice, s as ui, T } from "@/components/ui";
import { api, type Order } from "@/lib/api";
import { dayLabel, plural } from "@/lib/format";
import { color, font } from "@/lib/theme";

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"pay" | "abandon" | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setOrder(await api<Order>(`/api/orders/${id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się wczytać zamówienia");
    }
  }, [id]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 2000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [load]);

  const act = async (kind: "pay" | "abandon") => {
    setBusy(kind);
    setError(null);
    try {
      const r = await api<Order>(`/api/orders/${id}/${kind}`, { method: "POST" });
      if (kind === "pay") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOrder(r && "items" in r ? r : null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Coś poszło nie tak");
    } finally {
      setBusy(null);
    }
  };

  const close = () => router.replace("/(tabs)/rezerwacje");

  if (!order) {
    return (
      <View style={[st.center, { paddingTop: insets.top }]}>
        {error ? <Notice tone="danger">{error}</Notice> : <ActivityIndicator color={color.ink} />}
      </View>
    );
  }

  const left = Math.max(0, Math.round((new Date(order.expiresAt).getTime() - now) / 1000));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  const waiting = order.status === "OCZEKUJE" && left > 0;

  return (
    <View style={{ flex: 1, backgroundColor: color.canvas }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 16 }}>
        {order.status === "OPLACONA" ? (
          <>
            <View style={st.paidHead}>
              <View style={st.okBadge}>
                <Icon name="checkmark" size={22} tint="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <T v="title" style={{ fontSize: 24 }}>
                  Opłacone
                </T>
                <T v="small">
                  {plural(order.items.length, "kod", "kody", "kodów")} · {order.total} zł · znajdziesz {order.items.length > 1 ? "je" : "go"} w zakładce Rezerwacje
                </T>
              </View>
            </View>
            {order.items
              .filter((i) => i.pin)
              .map((i) => (
                <Ticket
                  key={i.id}
                  facilityName={order.facility.name}
                  type={order.facility.type}
                  locks={order.facility.locks.map((l) => l.name)}
                  date={i.date}
                  from={i.from}
                  to={i.to}
                  pin={i.pin!}
                />
              ))}
            <Button title="Gotowe" onPress={close} />
          </>
        ) : waiting ? (
          <>
            <T v="title">Płatność</T>
            <View style={[ui.panel, { padding: 16, gap: 12 }]}>
              <T v="label" style={{ fontSize: 17 }}>
                {order.facility.name}
              </T>
              {order.items.map((i) => (
                <View key={i.id} style={st.line}>
                  <T v="body">
                    {dayLabel(i.date)}, {i.from}–{i.to}
                  </T>
                  <T v="body" style={{ fontFamily: font.semibold }}>
                    {i.price} zł
                  </T>
                </View>
              ))}
              <View style={[st.line, st.total]}>
                <T v="label">Do zapłaty</T>
                <T style={{ fontFamily: font.bold, fontSize: 22 }}>{order.total} zł</T>
              </View>
            </View>
            <View style={st.timer} accessibilityLiveRegion="polite">
              <Icon name="hourglass-outline" size={18} tint={left < 20 ? color.danger : color.warn} />
              <T v="small" style={{ color: left < 20 ? color.danger : color.warn, fontFamily: font.semibold, flex: 1 }}>
                Termin trzymamy jeszcze {mm}:{ss}. Potem wraca do puli.
              </T>
            </View>
            {error && <Notice tone="danger">{error}</Notice>}
            <Button title={`Zapłać ${order.total} zł`} icon="card-outline" onPress={() => act("pay")} loading={busy === "pay"} disabled={!!busy} />
            <Button title="Rezygnuję" kind="ghost" onPress={() => act("abandon")} loading={busy === "abandon"} disabled={!!busy} />
            <T v="caption" style={{ textAlign: "center" }}>
              Płatność testowa: nic nie zostanie pobrane.
            </T>
          </>
        ) : (
          <>
            <T v="title">{order.status === "ANULOWANA" ? "Anulowano" : "Czas minął"}</T>
            <Notice tone="warn">
              {order.status === "ANULOWANA"
                ? "Rezerwacja została anulowana. Terminy wróciły do puli."
                : "Zamówienie nie zostało opłacone na czas. Terminy wróciły do puli i nikt nie dostał kodu."}
            </Notice>
            <Button title="Wróć do mapy" icon="map-outline" onPress={() => router.replace("/(tabs)")} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: color.canvas },
  paidHead: { flexDirection: "row", gap: 14, alignItems: "center" },
  okBadge: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.ok, alignItems: "center", justifyContent: "center" },
  line: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  total: { borderTopWidth: 1, borderTopColor: color.line, paddingTop: 12 },
  timer: { flexDirection: "row", gap: 8, alignItems: "center", padding: 12, borderRadius: 8, backgroundColor: color.warnBg },
});
