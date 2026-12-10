// Pinezka z ceną na mapie: kolor typu obiektu (murawa / parkiet / woda), wybrana staje się czarna.
import { StyleSheet, Text, View } from "react-native";
import { color, font, typeOf, typeStyle } from "@/lib/theme";

export function PricePin({ type, price, selected, free }: { type: string; price: number; selected: boolean; free: boolean }) {
  const t = typeStyle[typeOf(type)];
  const bg = selected ? color.ink : free ? t.fg : color.surface;
  const fg = selected || free ? "#fff" : color.muted;
  const border = selected ? color.ink : free ? t.fg : color.lineStrong;
  return (
    <View style={st.wrap}>
      <View style={[st.pill, { backgroundColor: bg, borderColor: border }, selected && st.big]}>
        <Text style={[st.price, { color: fg }, selected && { fontSize: 15 }]}>{price} zł</Text>
      </View>
      <View style={[st.tail, { borderTopColor: border }]} />
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { alignItems: "center" },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1.5,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  big: { paddingHorizontal: 13, paddingVertical: 7 },
  price: { fontFamily: font.bold, fontSize: 13, fontVariant: ["tabular-nums"] },
  tail: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 7,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    marginTop: -1,
  },
});
