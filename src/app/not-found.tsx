// Strona 404: zły adres albo ekran, którego jeszcze nie ma. Zawsze z drogą powrotu na start. Właściciel: B.
import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NieZnaleziono() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4 sm:p-6">
      <Link href="/" className="flex items-center gap-3 self-start text-[17px] font-bold tracking-tight">
        <Logo height={30} />
        LubSport
      </Link>
      <section className="panel p-5">
        <h1 className="text-lg font-semibold">Nie ma takiej strony</h1>
        <p className="mt-1 text-ink-soft">Adres jest błędny albo ten ekran nie jest jeszcze gotowy.</p>
        <Link href="/" className="btn btn-primary mt-4">
          Wróć na start
        </Link>
      </section>
    </main>
  );
}
