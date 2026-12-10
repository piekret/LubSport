// Bilet: PIN do kłódki z godzinami ważności. Kod pokazujemy dużą czcionką o stałej szerokości.
import { StyleSheet, View } from "react-native";
import { dayLabel, spacedPin, weekdayLong } from "@/lib/format";
import { color, font, radius, typeOf, typeStyle } from "@/lib/theme";
import { Icon, T } from "./ui";

export function Ticket({
  facilityName,
  type,
  locks,
  date,
  from,
  to,
  pin,
  dim,
}: {
  facilityName: string;
  type: string;
  locks?: string[];
  date: string;
  from: string;
  to: string;
  pin: string;
  dim?: boolean;
}) {
  const t = typeStyle[typeOf(type)];
  return (
    <View style={[st.ticket, dim && { opacity: 0.55 }]} accessible accessibilityLabel={`Kod ${pin.split("").join(" ")}, ${facilityName}, ${dayLabel(date)} od ${from} do ${to}`}>
      <View style={[st.head, { backgroundColor: t.fg }]}>
        <T v="label" style={{ color: "#fff", flex: 1 }} numberOfLines={1}>
          {facilityName}
        </T>
        <T v="caption" style={{ color: "#ffffffcc" }}>
          {t.label}
        </T>
      </View>
      <View style={st.body}>
        <T v="caption">Kod do kłódki</T>
        <T style={st.pin} selectable>
          {spacedPin(pin)}
        </T>
        <View style={st.when}>
          <Icon name="time-outline" size={16} tint={color.inkSoft} />
          <T v="label" style={{ fontSize: 15 }}>
            {dayLabel(date)} ({weekdayLong(date)}), {from}–{to}
          </T>
        </View>
        {locks && locks.length > 0 && (
          <View style={st.when}>
            <Icon name="lock-open-outline" size={16} tint={color.inkSoft} />
            <T v="small" style={{ color: color.inkSoft, flex: 1 }}>
              Otwiera: {locks.join(", ")}
            </T>
          </View>
        )}
      </View>
      {/* perforacja biletu */}
      <View style={st.perf}>
        <View style={[st.notch, { left: -9 }]} />
        <View style={st.dash} />
        <View style={[st.notch, { right: -9 }]} />
      </View>
      <T v="small" style={st.foot}>
        Kod działa też bez zasięgu. Wpisz go na klawiaturze kłódki i potwierdź OK.
      </T>
    </View>
  );
}

const st = StyleSheet.create({
  ticket: { backgroundColor: color.surface, borderRadius: radius.panel, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  body: { padding: 16, paddingBottom: 12, gap: 6 },
  pin: { fontFamily: font.monoBold, fontSize: 44, letterSpacing: 4, color: color.ink, fontVariant: ["tabular-nums"] },
  when: { flexDirection: "row", alignItems: "center", gap: 8 },
  perf: { height: 18, justifyContent: "center" },
  dash: { marginHorizontal: 14, borderTopWidth: 1.5, borderColor: color.line, borderStyle: "dashed" },
  notch: { position: "absolute", width: 18, height: 18, borderRadius: 9, backgroundColor: color.canvas, borderWidth: 1, borderColor: color.line },
  foot: { paddingHorizontal: 16, paddingBottom: 14 },
});
