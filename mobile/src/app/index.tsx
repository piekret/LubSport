import { Redirect } from "expo-router";
import { useAuth } from "@/lib/auth";
import { appMode } from "@/lib/mode";

export default function Index() {
  const { ready, account } = useAuth();
  if (appMode() === "pinpad") return <Redirect href="/pinpad" />;
  if (!ready) return null;
  return <Redirect href={account ? "/(tabs)" : "/logowanie"} />;
}
