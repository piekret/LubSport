// Wspólny układ ekranów logowania: znak LubSport, tytuł, formularz.
import type { ReactNode } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { color, font } from "@/lib/theme";
import { T } from "./ui";

export function Brand() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      {/* Znak LubSport (wariant z obrysem, na jasne tło); nazwa obok jako tekst */}
      <Image source={require("../../assets/brand/logo-mark.png")} style={{ width: 61, height: 30 }} accessible={false} />
      <T style={{ fontFamily: font.bold, fontSize: 20, letterSpacing: -0.3 }}>LubSport</T>
    </View>
  );
}

export function AuthShell({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          paddingTop: insets.top + 28,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 24,
          maxWidth: 480,
          width: "100%",
          alignSelf: "center",
        }}
      >
        <Brand />
        <View style={{ marginTop: 40, marginBottom: 28, gap: 8 }}>
          <T v="title">{title}</T>
          {lead ? <T v="body" style={{ color: color.inkSoft }}>{lead}</T> : null}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
