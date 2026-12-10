// Moje rezerwacje: aktualne kody na górze, historia niżej.
import { useFocusEffect } from "expo-router";
import { router } from "expo-router";
import { toDate, toMin } from "@shared/codes";
import { quoteRefund, startOf } from "@shared/refund";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ticket } from "@/components/Ticket";
import { Button, Icon, Notice, s as ui, T } from "@/components/ui";
import { api, type MyReservation } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { dayLabel } from "@/lib/format";
import { color, font } from "@/lib/theme";

const STATUS_LABEL: Record<string, string> = {
  OCZEKUJE: "Czeka na płatność",
  OPLACONA: "Opłacona",
  ZAKONCZONA: "Zakończona",
  WYGASLA: "Wygasła",
  ANULOWANA: "Anulowana",
};

/** „Odwołana przez szkołę · zwrot 100 zł”, „Odwołana · zwrot 59 zł”, „Zakończona”… */
function historyLabel(r: MyReservation): string {
  if (r.status !== "ANULOWANA") return STATUS_LABEL[r.status] ?? r.status;
  const who = r.cancelledBy === "MIESZKANIEC" ? "Odwołana" : "Odwołana przez szkołę";
  return r.refund != null ? `${who} · zwrot ${r.refund} zł` : who;
}

export default function Reservations() {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const [items, setItems] = useState<MyReservation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const r = await api<{ reservations: MyReservation[] }>("/api/me");
      setItems(r.reservations);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Nie udało się wczytać rezerwacji";
      if (msg === "Zaloguj się ponownie") signOut();
      setError(msg);
    }
  }, [signOut]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const now = new Date();
  const today = toDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isUpcoming = (r: MyReservation) => r.date > today || (r.date === today && toMin(r.to) > nowMin);

  const active = (items ?? []).filter((r) => r.status === "OPLACONA" && r.pin && isUpcoming(r)).reverse();
  const pending = (items ?? []).filter((r) => r.status === "OCZEKUJE");
  const history = (items ?? []).filter((r) => !active.includes(r) && !pending.includes(r));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.canvas }}
      contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, gap: 14 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <T v="title">Rezerwacje</T>
      {error && <Notice tone="danger">{error}</Notice>}

      {pending.map((r) => (
        <Pressable key={r.id} onPress={() => r.orderId && router.push(`/zamowienie/${r.orderId}`)} style={[ui.panel, st.pending]}>
          <Icon name="card-outline" size={20} tint={color.warn} />
          <View style={{ flex: 1 }}>
            <T v="label">{r.facility.name}</T>
            <T v="small">
              {dayLabel(r.date)}, {r.from}–{r.to} · czeka na płatność
            </T>
          </View>
          <Icon name="chevron-forward" size={18} tint={color.muted} />
        </Pressable>
      ))}

      {active.map((r) => {
        const q = quoteRefund(r.price, startOf(r.date, r.from), now);
        return (
          <View key={r.id} style={{ gap: 6 }}>
            <Ticket facilityName={r.facility.name} type={r.facility.type} date={r.date} from={r.from} to={r.to} pin={r.pin!} />
            {q.ok && (
              <Pressable
                onPress={() => router.push(`/odwolaj/${r.id}`)}
                accessibilityRole="button"
                style={({ pressed }) => [st.cancel, pressed && { opacity: 0.6 }]}
              >
                <Icon name="close-circle-outline" size={18} tint={color.danger} />
                <T v="label" style={{ color: color.danger, flex: 1 }}>
                  Odwołaj rezerwację
                </T>
                <T v="small">{q.refundPercent === 100 ? "pełny zwrot" : `zwrot ${q.refundPercent}%`}</T>
              </Pressable>
            )}
          </View>
        );
      })}

      {items && active.length === 0 && pending.length === 0 && (
        <View style={[ui.panel, st.empty]}>
          <Icon name="ticket-outline" size={28} tint={color.muted} />
          <T v="label">Nie masz nadchodzących rezerwacji</T>
          <T v="small" style={{ textAlign: "center" }}>
            Wybierz obiekt na mapie, zaznacz godziny i zapłać. Kod do kłódki pojawi się tutaj.
          </T>
          <Button title="Otwórz mapę" icon="map-outline" kind="secondary" onPress={() => router.navigate("/(tabs)")} style={{ marginTop: 6, alignSelf: "stretch" }} />
        </View>
      )}

      {history.length > 0 && (
        <>
          <T v="heading" style={{ marginTop: 12 }}>
            Historia
          </T>
          <View style={ui.panel}>
            {history.map((r, i) => (
              <View key={r.id} style={[st.row, i > 0 && { borderTopWidth: 1, borderTopColor: color.line }]}>
                <View style={{ flex: 1 }}>
                  <T v="label" style={{ fontSize: 15 }}>
                    {r.facility.name}
                  </T>
                  <T v="small">
                    {dayLabel(r.date)}, {r.from}–{r.to}
                  </T>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <T style={{ fontFamily: font.semibold, fontSize: 15 }}>{r.price} zł</T>
                  <T v="caption">
                    {historyLabel(r)}
                  </T>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  pending: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderColor: color.warn },
  empty: { alignItems: "center", gap: 6, padding: 24 },
  cancel: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: color.surface, borderWidth: 1, borderColor: color.line },
  row: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
});
