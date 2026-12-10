import { IBMPlexMono_500Medium, IBMPlexMono_600SemiBold } from "@expo-google-fonts/ibm-plex-mono";
import {
  PublicSans_400Regular,
  PublicSans_500Medium,
  PublicSans_600SemiBold,
  PublicSans_700Bold,
  useFonts,
} from "@expo-google-fonts/public-sans";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/lib/auth";
import { appMode } from "@/lib/mode";
import { color } from "@/lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PublicSans_400Regular,
    PublicSans_500Medium,
    PublicSans_600SemiBold,
    PublicSans_700Bold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);

  if (!loaded && !error) return null;

  const pinpad = appMode() === "pinpad";
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style={pinpad ? "light" : "dark"} hidden={pinpad} />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: pinpad ? color.housingEdge : color.canvas } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
          <Stack.Screen name="obiekt/[id]" options={{ animation: "slide_from_right" }} />
          <Stack.Screen name="zamowienie/[id]" options={{ animation: "slide_from_bottom", gestureEnabled: false }} />
          <Stack.Screen name="odwolaj/[id]" options={{ presentation: "modal" }} />
          <Stack.Screen name="pinpad" options={{ animation: "none" }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
