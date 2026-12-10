// Potwierdzenie adresu kodem z maila: /konto/kod?email=… Wzór: mobile/src/app/(auth)/kod.tsx. Właściciel: B.
import type { Metadata } from "next";
import { Suspense } from "react";
import KontoShell from "../KontoShell";
import CodeForm from "./CodeForm";

export const metadata: Metadata = { title: "Kod z maila · LubSport" };

export default function Kod() {
  return (
    <KontoShell title="Sprawdź skrzynkę" lead="Wpisz 6-cyfrowy kod, który wysłaliśmy na Twój adres e-mail.">
      <Suspense fallback={<p className="text-sm text-muted">Wczytywanie…</p>}>
        <CodeForm />
      </Suspense>
    </KontoShell>
  );
}
