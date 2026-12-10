// Mapa Lublina: obiekty szkół z ceną za godzinę na pinezce i najbliższym wolnym terminem.
import { whenLabel } from "@shared/resident";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import MapView, { Marker, type Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PricePin } from "@/components/PricePin";
import { Button, Icon, Notice, s as ui, T } from "@/components/ui";
import { useFacilities, type FacilityWithNext } from "@/lib/useFacilities";
import { color, font, radius, typeOf, typeStyle, type FacilityType } from "@/lib/theme";

const LUBLIN: Region = { latitude: 51.2465, longitude: 22.5684, latitudeDelta: 0.085, longitudeDelta: 0.085 };
const FILTERS: (FacilityType | "all")[] = ["all", "orlik", "sala", "basen"];

// Wyciszona mapa Google (Android): bez punktów usług i reklam, żeby było widać tylko nasze ceny.
const MUTED_ANDROID = [
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", stylers: [{ saturation: -60 }] },
];

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { data, error, reload } = useFacilities();
  const [filter, setFilter] = useState<FacilityType | "all">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [tracks, setTracks] = useState(true);
  const map = useRef<MapView>(null);
  const list = useRef<FlatList<FacilityWithNext>>(null);

  const cardW = Math.min(width - 48, 420);
  const gap = 12;

  const shown = useMemo(
    () => (data ?? []).filter((f) => f.lat !== null && f.lng !== null && (filter === "all" || typeOf(f.type) === filter)),
    [data, filter],
  );

  // Po wczytaniu i zmianie filtra: kadr obejmuje wszystkie widoczne obiekty (nad kartami, pod nagłówkiem).
  useEffect(() => {
    if (!shown.length) return;
    const t = setTimeout(() => {
      map.current?.fitToCoordinates(
        shown.map((f) => ({ latitude: f.lat!, longitude: f.lng! })),
        { edgePadding: { top: insets.top + 150, right: 50, bottom: 190, left: 50 }, animated: true },
      );
    }, 300);
    return () => clearTimeout(t);
  }, [shown, insets.top]);

  // Własne widoki pinezek: po zmianie odświeżamy je przez chwilę, potem wyłączamy (wydajność).
  useEffect(() => {
    setTracks(true);
    const t = setTimeout(() => setTracks(false), 700);
    return () => clearTimeout(t);
  }, [shown, selected]);

  const focus = (f: FacilityWithNext, fromList: boolean) => {
    setSelected(f.id);
    map.current?.animateToRegion(
      { latitude: f.lat! - 0.006, longitude: f.lng!, latitudeDelta: 0.04, longitudeDelta: 0.04 },
      450,
    );
    if (!fromList) {
      const index = shown.findIndex((x) => x.id === f.id);
      if (index >= 0) list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={LUBLIN}
        mapType={Platform.OS === "ios" ? "mutedStandard" : "standard"}
        customMapStyle={Platform.OS === "android" ? MUTED_ANDROID : undefined}
        showsCompass={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        onPress={(e) => {
          if (e.nativeEvent.action !== "marker-press") setSelected(null);
        }}
      >
        {shown.map((f) => (
          <Marker
            key={f.id}
            coordinate={{ latitude: f.lat!, longitude: f.lng! }}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={tracks}
            zIndex={selected === f.id ? 10 : 1}
            onPress={() => focus(f, false)}
            accessibilityLabel={`${f.name}, ${f.pricePerHour} zł za godzinę`}
          >
            <PricePin type={f.type} price={f.pricePerHour} selected={selected === f.id} free={!!f.next} />
          </Marker>
        ))}
      </MapView>

      {/* Góra: nagłówek i filtr typów */}
      <View style={[st.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
        <View style={st.titleCard}>
          <T v="heading">Obiekty w Lublinie</T>
          <T v="small">
            {data ? `${shown.length} z ${data.length} · cena za godzinę` : "Wczytuję mapę…"}
          </T>
        </View>
        <View style={st.chips}>
          {FILTERS.map((f) => {
            const on = filter === f;
            const tint = f === "all" ? color.ink : typeStyle[f].fg;
            return (
              <Pressable
                key={f}
                onPress={() => {
                  setFilter(f);
                  setSelected(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[st.chip, on && { backgroundColor: tint, borderColor: tint }]}
              >
                {f !== "all" && <View style={[st.dot, { backgroundColor: on ? "#fff" : tint }]} />}
                <T style={[st.chipText, on && { color: "#fff" }]}>{f === "all" ? "Wszystkie" : typeStyle[f].plural}</T>
              </Pressable>
            );
          })}
        </View>
        {error && (
          <View style={{ marginTop: 8 }}>
            <Notice tone="danger">{`${error}. Sprawdź, czy serwer działa.`}</Notice>
            <Button title="Spróbuj ponownie" kind="secondary" icon="refresh" onPress={reload} style={{ marginTop: 8 }} />
          </View>
        )}
      </View>

      {/* Dół: karty obiektów, przewijane w bok, zsynchronizowane z pinezkami */}
      <FlatList
        ref={list}
        style={st.carousel}
        data={shown}
        horizontal
        keyExtractor={(f) => f.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + gap}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: (width - cardW) / 2, gap, paddingBottom: 12 }}
        getItemLayout={(_, i) => ({ length: cardW + gap, offset: (cardW + gap) * i, index: i })}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + gap));
          const f = shown[i];
          if (f && f.id !== selected) focus(f, true);
        }}
        renderItem={({ item }) => <FacilityCard f={item} width={cardW} active={item.id === selected} />}
      />
    </View>
  );
}

function FacilityCard({ f, width, active }: { f: FacilityWithNext; width: number; active: boolean }) {
  const t = typeStyle[typeOf(f.type)];
  return (
    <Pressable
      onPress={() => router.push(`/obiekt/${f.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${f.name}, ${f.pricePerHour} zł za godzinę. Wybierz godzinę`}
      style={({ pressed }) => [ui.panel, st.card, { width }, active && st.cardActive, pressed && { opacity: 0.92 }]}
    >
      <View style={[st.stripe, { backgroundColor: t.fg }]} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={[st.typeTag, { backgroundColor: t.bg }]}>
            <T style={[st.typeText, { color: t.fg }]}>{t.label}</T>
          </View>
          <T v="caption" numberOfLines={1} style={{ flexShrink: 1 }}>
            {f.district ?? "Lublin"}
          </T>
        </View>
        <T v="label" numberOfLines={1} style={{ fontSize: 17, marginTop: 4 }}>
          {f.name}
        </T>
        <T v="small" numberOfLines={1}>
          {f.school}
        </T>
        <View style={st.cardFoot}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
            <View style={[st.freeDot, { backgroundColor: f.next ? color.ok : color.lineStrong }]} />
            <T v="small" numberOfLines={1} style={{ color: f.next ? color.ok : color.muted, fontFamily: font.semibold }}>
              {f.next ? `Wolne ${whenLabel(f.next, new Date())}` : "Brak wolnych w tym tygodniu"}
            </T>
          </View>
          <T style={st.price}>
            {f.pricePerHour} zł<T v="small"> /h</T>
          </T>
        </View>
      </View>
      <Icon name="chevron-forward" size={18} tint={color.muted} />
    </Pressable>
  );
}

const st = StyleSheet.create({
  top: { position: "absolute", left: 0, right: 0, top: 0, paddingHorizontal: 16, gap: 10 },
  titleCard: {
    alignSelf: "flex-start",
    backgroundColor: color.surface,
    borderRadius: radius.panel,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.line,
    elevation: 2,
  },
  chipText: { fontFamily: font.semibold, fontSize: 14, color: color.ink },
  dot: { width: 8, height: 8, borderRadius: 4 },
  carousel: { position: "absolute", left: 0, right: 0, bottom: 4, flexGrow: 0 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    paddingLeft: 0,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  cardActive: { borderColor: color.ink, borderWidth: 1.5 },
  stripe: { width: 5, alignSelf: "stretch", borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  typeTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 4 },
  typeText: { fontFamily: font.bold, fontSize: 11 },
  cardFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, gap: 8 },
  freeDot: { width: 8, height: 8, borderRadius: 4 },
  price: { fontFamily: font.bold, fontSize: 18, color: color.ink, fontVariant: ["tabular-nums"] },
});
