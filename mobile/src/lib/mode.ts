// Jeden projekt, dwa urządzenia na prezentacji:
// iPad = pinpad kłódki, telefon / emulator = aplikacja mieszkańca.
// EXPO_PUBLIC_APP_MODE=pinpad|resident wymusza tryb (np. pinpad w symulatorze iPhone'a).
import { Platform } from "react-native";

export type AppMode = "pinpad" | "resident";

export function appMode(): AppMode {
  const forced = process.env.EXPO_PUBLIC_APP_MODE;
  if (forced === "pinpad" || forced === "resident") return forced;
  return Platform.OS === "ios" && Platform.isPad ? "pinpad" : "resident";
}
