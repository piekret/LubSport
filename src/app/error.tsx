"use client";
// Strona błędu: nieoczekiwany wyjątek przy renderowaniu ekranu. Bez szczegółów technicznych dla użytkownika
// (te idą do konsoli), z ponowieniem i drogą powrotu na start. Wygląd jak strona 404.
import Link from "next/link";
import { useEffect } from "react";
import { Logo } from "@/components/Logo";

export default function Blad({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-3 self-start text-[17px] font-bold tracking-tight">
        <Logo height={30} />
        LubSport
      </Link>
      <section className="panel p-5" role="alert">
        <h1 className="text-lg font-semibold">Coś poszło nie tak</h1>
        <p className="mt-1 text-ink-soft">
          Nie udało się wyświetlić tego ekranu. Spróbuj ponownie, a jeśli błąd wróci, odśwież stronę za chwilę.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => retry()}>
            Spróbuj ponownie
          </button>
          <Link href="/" className="btn btn-secondary">
            Wróć na start
          </Link>
        </div>
      </section>
    </main>
  );
}
