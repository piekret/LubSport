"use client";
// Sesja Auth.js w przeglądarce (useSession). basePath musi być taki sam jak w src/auth.ts.
import { SessionProvider } from "next-auth/react";

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  return <SessionProvider basePath="/api/staff-auth">{children}</SessionProvider>;
}
