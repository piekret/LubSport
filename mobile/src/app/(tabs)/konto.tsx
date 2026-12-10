import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Brand } from "@/components/AuthShell";
import { Button, Icon, s as ui, T } from "@/components/ui";
import { API_BASE } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { color } from "@/lib/theme";

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { account, signOut } = useAuth();
  return (
    <View style={{ flex: 1, padding: 20, paddingTop: insets.top + 16, gap: 16, backgroundColor: color.canvas }}>
      <T v="title">Konto</T>
      <View style={[ui.panel, { padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }]}>
        <Icon name="person-circle-outline" size={36} tint={color.inkSoft} />
        <View style={{ flex: 1 }}>
          <T v="caption">Zalogowano jako</T>
          <T v="label" numberOfLines={1}>
            {account?.email}
          </T>
        </View>
        <Icon name="checkmark-circle" size={20} tint={color.ok} />
      </View>
      <Button
        title="Wyloguj się"
        kind="danger"
        icon="log-out-outline"
        onPress={async () => {
          await signOut();
          router.replace("/logowanie");
        }}
      />
      <View style={{ flex: 1 }} />
      <View style={{ alignItems: "center", gap: 6 }}>
        <Brand />
        <T v="caption">Obiekty sportowe szkół w Lublinie · serwer {API_BASE.replace(/^https?:\/\//, "")}</T>
      </View>
    </View>
  );
}
