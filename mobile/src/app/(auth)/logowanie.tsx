import { Link, router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, TextInput, type TextInputInstance, View } from "react-native";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, Notice, T } from "@/components/ui";
import { api, ApiError, setAuthToken, type Account } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { color, font } from "@/lib/theme";

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ token: string; account: Account }>("/api/auth/login", { body: { email, password } });
      // Aplikacja jest dla mieszkańców. Personel (dyrektor, operator, trener) ma panele na stronie.
      if (r.account.role && r.account.role !== "MIESZKANIEC") {
        setAuthToken(r.token);
        await api("/api/auth/logout", { method: "POST" }).catch(() => {});
        setAuthToken(null);
        setError("To konto szkoły lub MOSiR. Zaloguj się na stronie LubSport w przeglądarce.");
        return;
      }
      await signIn(r.token, r.account);
      router.replace("/(tabs)");
    } catch (e) {
      if (e instanceof ApiError && e.body.needsVerification) {
        router.push({ pathname: "/kod", params: { email: String(e.body.email ?? email) } });
      } else {
        setError(e instanceof Error ? e.message : "Coś poszło nie tak");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Zaloguj się" lead="Rezerwuj orliki, sale i baseny szkół w Lublinie. Wchodzisz kodem, bez kluczy.">
      <View style={{ gap: 18 }}>
        <Field
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <Field
          ref={passwordRef}
          label="Hasło"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {error && <Notice tone="danger">{error}</Notice>}
        <Button title="Zaloguj się" onPress={submit} loading={busy} disabled={!email || !password} />
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 32 }}>
        <T v="body" style={{ color: color.muted }}>
          Nie masz konta?
        </T>
        <Link href="/rejestracja" asChild>
          <Pressable accessibilityRole="link" hitSlop={10}>
            <T v="body" style={{ fontFamily: font.semibold, textDecorationLine: "underline" }}>
              Załóż konto
            </T>
          </Pressable>
        </Link>
      </View>
    </AuthShell>
  );
}
