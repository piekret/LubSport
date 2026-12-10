"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

// Kształt odpowiedzi GET /api/facilities (endpoint od A, bez `secret`).
type Obiekt = {
  id: string;
  name: string;
  type: string; // "orlik" | "sala" | "basen"
  school: string;
  pricePerHour: number;
  locks: { id: string; name: string }[];
};

// Ładna nazwa typu obiektu do wyświetlenia na karcie.
const TYPY: Record<string, string> = {
  orlik: "Orlik",
  sala: "Sala gimnastyczna",
  basen: "Basen",
};

export default function ListaObiektow() {
  const [obiekty, setObiekty] = useState<Obiekt[]>([]);
  const [ladowanie, setLadowanie] = useState(true);
  const [blad, setBlad] = useState(false);

  // Po wejściu na stronę pobieramy listę obiektów z API.
  useEffect(() => {
    fetch("/api/facilities")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((dane: Obiekt[]) => setObiekty(dane))
      .catch(() => setBlad(true))
      .finally(() => setLadowanie(false));
  }, []);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 p-4 sm:p-6">
      <Link href="/" className="btn btn-quiet -ml-3">
        ← Zmień rolę
      </Link>

      <h1 className="mt-2 mb-4 text-2xl font-bold">Obiekty sportowe</h1>

      {ladowanie && <p className="text-muted">Wczytywanie obiektów…</p>}

      {blad && (
        <p className="panel p-4 text-danger">
          Nie udało się wczytać obiektów. Odśwież stronę za chwilę.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {obiekty.map((o) => (
          <Link key={o.id} href={"/obiekty/" + o.id} className="panel block p-4 hover:border-line-strong hover:bg-subtle">
            <p className="text-sm text-muted">{TYPY[o.type] ?? o.type}</p>
            <h2 className="text-lg font-semibold">{o.name}</h2>
            <p className="text-sm text-ink-soft">{o.school}</p>
            <p className="mt-2 font-semibold">{o.pricePerHour} zł / godz.</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
