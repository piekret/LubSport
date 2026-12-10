"use client";
// Zalogowane konto na stronie (Auth.js). Zastępuje dawne „Zaloguj jako…” z localStorage.
import { signOut, useSession } from "next-auth/react";

export function useAccount() {
  const { data, status } = useSession();
  // status: "loading" | "authenticated" | "unauthenticated"
  return { status, user: data?.user ?? null };
}

/** Wylogowanie: usuwa ciasteczko sesji i wraca na stronę startową. */
export function logout() {
  return signOut({ redirectTo: "/" });
}
