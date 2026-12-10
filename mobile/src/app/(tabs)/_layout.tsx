import { Redirect, Tabs } from "expo-router";
import { Icon } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { color, font } from "@/lib/theme";

export default function TabsLayout() {
  const { ready, account } = useAuth();
  if (ready && !account) return <Redirect href="/logowanie" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.ink,
        tabBarInactiveTintColor: color.muted,
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 11 },
        tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.line },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Mapa", tabBarIcon: ({ color: c, focused }) => <Icon name={focused ? "map" : "map-outline"} tint={String(c)} size={22} /> }}
      />
      <Tabs.Screen
        name="rezerwacje"
        options={{
          title: "Rezerwacje",
          tabBarIcon: ({ color: c, focused }) => <Icon name={focused ? "ticket" : "ticket-outline"} tint={String(c)} size={22} />,
        }}
      />
      <Tabs.Screen
        name="konto"
        options={{
          title: "Konto",
          tabBarIcon: ({ color: c, focused }) => <Icon name={focused ? "person-circle" : "person-circle-outline"} tint={String(c)} size={22} />,
        }}
      />
    </Tabs>
  );
}
