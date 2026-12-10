// Potwierdzenie adresu: 6-cyfrowy kod z maila.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, TextInput, type TextInputInstance, View } from "react-native";
import { AuthShell } from "@/components/AuthShell";
import { Button, Notice, T } from "@/components/ui";
import { api, type Account } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { color, font, radius } from "@/lib/theme";

const LEN = 6;
const COOLDOWN = 30;

export default function VerifyCode() {
  const { email = "" } = useLocalSearchParams<{ email: string }>();
  const { signIn } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(COOLDOWN);
  const input = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async (value: string) => {
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ token: string; account: Account }>("/api/auth/verify", { body: { email, code: value } });
      await signIn(r.token, r.account);
      router.dismissAll();
      router.replace("/(tabs)");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Coś poszło nie tak");
      setCode("");
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, LEN);
    setCode(digits);
    if (digits.length === LEN) verify(digits);
  };

  const resend = async () => {
    setError(null);
    try {
      await api("/api/auth/resend", { body: { email } });
      setInfo("Wysłaliśmy nowy kod");
      setWait(COOLDOWN);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się wysłać kodu");
    }
  };

  return (
    <AuthShell title="Sprawdź skrzynkę" lead={`Wpisz 6-cyfrowy kod, który wysłaliśmy na ${email}.`}>
      <View style={st.row}>
        {Array.from({ length: LEN }, (_, i) => {
          const active = i === code.length && !busy;
          return (
            <View key={i} style={[st.box, i === 3 && { marginLeft: 10 }, active && st.boxActive, error ? st.boxError : null]}>
              <T style={st.digit}>{code[i] ?? ""}</T>
            </View>
          );
        })}
        <TextInput
          ref={input}
          value={code}
          onChangeText={onChange}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          autoFocus
          maxLength={LEN}
          style={st.overlay}
          caretHidden
          accessibilityLabel="Kod z maila"
        />
      </View>

      <View style={{ gap: 14, marginTop: 24 }}>
        {error && <Notice tone="danger">{error}</Notice>}
        {!error && info && <Notice tone="ok">{info}</Notice>}
        <Button title="Potwierdź" onPress={() => verify(code)} loading={busy} disabled={code.length !== LEN} />
        <Button
          title={wait > 0 ? `Wyślij kod ponownie (${wait} s)` : "Wyślij kod ponownie"}
          kind="ghost"
          onPress={resend}
          disabled={wait > 0}
        />
      </View>
      <T v="small" style={{ marginTop: 16, textAlign: "center" }}>
        Nie widzisz maila? Zajrzyj do folderu Spam.
      </T>
    </AuthShell>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, justifyContent: "center" },
  box: {
    width: 46,
    height: 58,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  boxActive: { borderColor: color.ink, borderWidth: 2 },
  boxError: { borderColor: color.danger },
  digit: { fontFamily: font.monoBold, fontSize: 26, color: color.ink },
  // Prawdziwe pole leży na kratkach: dotyk, wklejanie i autouzupełnianie kodu z SMS/maila trafiają w nie.
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.02, color: "transparent", fontSize: 1 },
});
