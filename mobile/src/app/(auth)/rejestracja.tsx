import { router } from "expo-router";
import { useRef, useState } from "react";
import { TextInput, type TextInputInstance, View } from "react-native";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field, Notice } from "@/components/ui";
import { api } from "@/lib/api";

export default function Register() {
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
      const r = await api<{ email: string }>("/api/auth/register", { body: { email, password } });
      router.push({ pathname: "/kod", params: { email: r.email } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Coś poszło nie tak");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Załóż konto" lead="Wystarczy e-mail i hasło. Wyślemy Ci kod, żeby potwierdzić adres.">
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
        <Button title="Wyślij kod na e-mail" icon="mail-outline" onPress={submit} loading={busy} disabled={!email || password.length < 8} />
        <Button title="Mam już konto" kind="ghost" onPress={() => router.back()} />
      </View>
    </AuthShell>
  );
}
