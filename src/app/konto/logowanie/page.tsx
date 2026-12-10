// Logowanie mieszkańca na stronie: /konto/logowanie (opcjonalnie ?next=/obiekty/... i ?potwierdzone=1&email=...).
// `searchParams` czytamy w komponencie klienckim w <Suspense> (wymóg cacheComponents). Właściciel: B.
import type { Metadata } from "next";
import { Suspense } from "react";
import KontoShell from "../KontoShell";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Zaloguj się · LubSport" };

export default function Logowanie() {
  return (
    <KontoShell title="Zaloguj się" lead="Rezerwuj orliki, sale i baseny szkół w Lublinie. Wchodzisz kodem, bez kluczy.">
      <Suspense fallback={<p className="text-sm text-muted">Wczytywanie…</p>}>
        <LoginForm />
      </Suspense>
    </KontoShell>
  );
}
