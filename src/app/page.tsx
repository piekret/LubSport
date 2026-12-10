// Strona startowa: dla jury (czym jest LubSport, w 20 sekund), wejście mieszkańca i logowanie personelu. Właściciel: B.
// Mieszkaniec rezerwuje w aplikacji na telefonie albo na stronie (/konto, /obiekty); personel ma tu swoje panele.
import { connection } from "next/server";
import { Suspense } from "react";
import { quickLoginEnabled } from "@/auth";
import { FacilityPlan } from "@/components/FacilityPlan";
import { Icon, type IconName } from "@/components/ui/Icon";
import ResidentEntry from "./ResidentEntry";
import StaffLogin from "./StaffLogin";
import { Logo } from "@/components/Logo";

// To naprawdę sekwencja (rezerwacja → płatność → wejście), stąd numery.
const KROKI = [
  { tytul: "Rezerwujesz", opis: "W telefonie albo na stronie: wolne godziny orlików, sal i basenów po lekcjach." },
  { tytul: "Płacisz i dostajesz kod", opis: "Sześć cyfr, ważne tylko w Twoim terminie." },
  { tytul: "Wchodzisz kodem", opis: "Zamek sprawdza kod sam, nawet bez zasięgu." },
];

const PANELE: { ikona: IconName; kto: string; co: string }[] = [
  { ikona: "school", kto: "Dyrektor szkoły", co: "zamyka obiekt na wydarzenia szkolne i widzi odwołane rezerwacje" },
  { ikona: "headset", kto: "Operator MOSiR", co: "widzi zamki na mapie Lublina, alerty i wydaje kody serwisowe" },
  { ikona: "whistle", kto: "Trener klubu", co: "ma stały kod wejścia na cały semestr treningów" },
];

export default function Start() {
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 items-start gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:gap-16 lg:py-12">
      <section>
        <p className="flex items-center gap-3">
          <Logo height={40} priority />
          <span className="text-[17px] font-bold tracking-tight">LubSport</span>
          <span className="text-sm text-muted">MOSiR Lublin</span>
        </p>
        <h1 className="mt-6 text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
          Szkolne boiska po dzwonku.
        </h1>
        <p className="mt-4 max-w-lg text-lg text-ink-soft">
          Orliki, sale i baseny lubelskich szkół stoją wieczorami puste. Mieszkańcy rezerwują godzinę w telefonie
          i wchodzą kodem, bez woźnego i bez kluczy.
        </p>

        {/* Na rzutniku (1280×720) ta informacja ma być widoczna bez przewijania, stąd zaraz pod wstępem. */}
        <div className="panel mt-6 flex items-start gap-4 p-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-subtle text-ink-soft">
            <Icon name="user" size={19} />
          </span>
          <div>
            <p className="font-semibold">Mieszkaniec: w telefonie albo w przeglądarce</p>
            <p className="mt-0.5 text-sm text-ink-soft">
              Rezerwacja, płatność i bilet z kodem są w aplikacji mobilnej LubSport i na tej stronie, na tym samym
              koncie. Na prezentacji pokazujemy aplikację na telefonie, a zamek na iPadzie.
            </p>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-[var(--radius-panel)] border border-turf/25 bg-turf-bg">
          <FacilityPlan type="orlik" className="block h-20 w-full sm:h-24" />
        </div>

        <ol className="mt-6 grid gap-5 sm:grid-cols-3">
          {KROKI.map((k, i) => (
            <li key={k.tytul} className="border-t-2 border-ink pt-3">
              <span className="font-mono text-sm text-muted">{i + 1}</span>
              <p className="mt-1 font-semibold">{k.tytul}</p>
              <p className="mt-1 text-sm text-muted">{k.opis}</p>
            </li>
          ))}
        </ol>

        <h2 className="mt-10 text-base font-semibold">Panele dla szkoły i MOSiR</h2>
        <ul className="mt-3 flex flex-col gap-3">
          {PANELE.map((p) => (
            <li key={p.kto} className="flex items-start gap-3">
              <Icon name={p.ikona} size={18} className="mt-0.5 shrink-0 text-muted" />
              <p>
                <span className="font-semibold">{p.kto}</span> <span className="text-ink-soft">{p.co}.</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-4">
        <ResidentEntry />
        <Suspense fallback={<StaffLogin quickLogin={false} />}>
          <LoginAtRequestTime />
        </Suspense>
      </div>
    </main>
  );
}

// DEMO_QUICK_LOGIN czytamy przy żądaniu, nie przy buildzie: na VPS można go wyłączyć bez przebudowy.
async function LoginAtRequestTime() {
  await connection();
  return <StaffLogin quickLogin={quickLoginEnabled()} />;
}
