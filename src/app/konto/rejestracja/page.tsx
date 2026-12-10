// Rejestracja mieszkańca na stronie: /konto/rejestracja. Wzór: mobile/src/app/(auth)/rejestracja.tsx. Właściciel: B.
import type { Metadata } from "next";
import { Suspense } from "react";
import KontoShell from "../KontoShell";
import RegisterForm from "./RegisterForm";

export const metadata: Metadata = { title: "Załóż konto · LubSport" };

export default function Rejestracja() {
  return (
    <KontoShell title="Załóż konto" lead="Wystarczy e-mail i hasło. Wyślemy Ci kod, żeby potwierdzić adres.">
      <Suspense fallback={<p className="text-sm text-muted">Wczytywanie…</p>}>
        <RegisterForm />
      </Suspense>
    </KontoShell>
  );
}
