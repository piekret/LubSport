import { router } from "expo-router";
import { useRef, useState } from "react";
import { TextInput, type TextInputInstance, View } from "react-native";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, Notice } from "@/components/ui";
import { api, type Account } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function Register() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const short = password.length > 0 && password.length < 8;

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ email: string; needsVerification?: boolean; token?: string; account?: Account }>(
        "/api/auth/register",
        { body: { email, password } },
      );
      // Serwer bez potwierdzania maili: konto aktywne i zalogowane od razu, bez ekranu kodu.
      if (r.token && r.account) {
        await signIn(r.token, r.account);
        router.dismissAll();
        router.replace("/(tabs)");
        return;
      }
      router.push({ pathname: "/kod", params: { email: r.email } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Coś poszło nie tak");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Załóż konto" lead="Wystarczy e-mail i hasło.">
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
          hint="Co najmniej 8 znaków"
          error={short ? "Jeszcze " + (8 - password.length) + " znaków" : null}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        {error && <Notice tone="danger">{error}</Notice>}
        <Button title="Załóż konto" icon="person-add-outline" onPress={submit} loading={busy} disabled={!email || password.length < 8} />
        <Button title="Mam już konto" kind="ghost" onPress={() => router.back()} />
      </View>
    </AuthShell>
  );
}
