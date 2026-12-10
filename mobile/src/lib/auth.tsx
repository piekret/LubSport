// Sesja mieszkańca: token w bezpiecznym magazynie telefonu (Keychain / Keystore).
import * as SecureStore from "expo-secure-store";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setAuthToken, type Account } from "./api";

const KEY = "lubsport.session";

interface AuthValue {
  ready: boolean;
  account: Account | null;
  signIn: (token: string, account: Account) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await SecureStore.getItemAsync(KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { token: string; account: Account };
          setAuthToken(saved.token);
          setAccount(saved.account);
        }
      } catch {
        // brak zapisanej sesji
      }
      setReady(true);
    })();
  }, []);

  const signIn = useCallback(async (token: string, acc: Account) => {
    setAuthToken(token);
    setAccount(acc);
    await SecureStore.setItemAsync(KEY, JSON.stringify({ token, account: acc }));
  }, []);

  const signOut = useCallback(async () => {
    api("/api/auth/logout", { method: "POST" }).catch(() => {});
    setAuthToken(null);
    setAccount(null);
    await SecureStore.deleteItemAsync(KEY);
  }, []);

  const value = useMemo(() => ({ ready, account, signIn, signOut }), [ready, account, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(AuthContext);
  if (!v) throw new Error("useAuth poza AuthProvider");
  return v;
}
