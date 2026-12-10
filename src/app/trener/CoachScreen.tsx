"use client";
// Karta klubu: stały kod na semestr i najbliższe treningi.
// Dane: GET /api/series?club= (A), GET /api/facilities (zamki, typ obiektu), GET /api/school-blocks (wydarzenia szkoły).
import Link from "next/link";
import { useEffect, useState } from "react";
import { FacilityPlan, facilityTheme } from "@/components/FacilityPlan";
import ResidentHeader from "@/components/ResidentHeader";
import { Icon } from "@/components/ui/Icon";
import { toDate } from "@/lib/codes";
import {
  upcomingSessions,
  weekdaysPlural,
  weeksLeft,
  type SchoolEvent,
  type Session,
} from "@/lib/coach";
import { addDays, parseDate } from "@/lib/slots";
import { useRole, useUserName } from "@/lib/use-browser-state";

// Kształt GET /api/series (bez sekretu obiektu).
interface Series {
  id: number;
  facilityId: string;
  facilityName: string;
  clubName: string;
  weekdays: number[];
  from: string;
  to: string;
  validFrom: string;
  validTo: string;
  pin: string;
}

interface Facility {
  id: string;
  type: string;
  school: string;
  locks: { id: string; name: string }[];
}

interface Loaded {
  club: string;
  series: Series[];
  facilities: Record<string, Facility>;
  events: (SchoolEvent & { facilityId: string })[];
}

const DEMO_CLUB = "KS Siatkarz";

const longDate = (date: string) =>
  parseDate(date).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function dayLabel(date: string, now: Date): string {
  const today = toDate(now);
  if (date === today) return "Dziś";
  if (date === addDays(today, 1)) return "Jutro";
  const d = parseDate(date);
  const wd = d.toLocaleDateString("pl-PL", { weekday: "long" });
  return `${wd[0].toUpperCase()}${wd.slice(1)}, ${d.toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}`;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export default function CoachScreen() {
  const role = useRole();
  const name = useUserName();
  // Po zalogowaniu jako trener nazwą klubu jest imię z ekranu startowego; inaczej klub z danych demo.
  const club = role === "trener" && name ? name : DEMO_CLUB;

  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<{ club: string } | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getJson<Series[]>("/api/series?club=" + encodeURIComponent(club)),
      getJson<Facility[]>("/api/facilities"),
      getJson<(SchoolEvent & { facilityId: string })[]>("/api/school-blocks"),
    ])
      .then(([series, facilities, blocks]) => {
        if (cancelled) return;
        setData({
          club,
          series,
          facilities: Object.fromEntries(facilities.map((f) => [f.id, f])),
          events: blocks.filter((b) => b.date !== null),
        });
        setNow(new Date());
      })
      .catch(() => {
        if (!cancelled) setError({ club });
      });
    // Zegar co minutę: „trwa teraz” przełącza się bez odświeżania strony.
    const tick = setInterval(() => setNow(new Date()), 60_000);
    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, [club]);

  const ready = data?.club === club && now !== null ? data : null;
  const failed = error?.club === club && !ready;

  return (
    <>
      <ResidentHeader home="/trener" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight sm:text-[40px]">
          {club}
        </h1>
        <p className="mt-2 max-w-xl text-[17px] text-ink-soft">
          Stały kod klubu na semestr. Działa tylko w Wasze dni i godziny, także
          gdy zamek nie ma zasięgu.
        </p>

        {failed && (
          <p
            role="alert"
            className="panel mt-8 flex items-center gap-2 border-danger p-4 text-danger"
          >
            <Icon name="alert" />
            Nie udało się wczytać kodu klubu. Odśwież stronę za chwilę.
          </p>
        )}

        {!ready && !failed && (
          <div
            className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
            aria-hidden
          >
            <div className="panel h-[420px] animate-pulse bg-subtle" />
            <div className="panel h-[320px] animate-pulse bg-subtle" />
          </div>
        )}

        {ready && ready.series.length === 0 && (
          <section className="panel mt-8 max-w-xl p-6">
            <h2 className="text-lg font-semibold">
              Klub nie ma jeszcze kodu na ten semestr
            </h2>
            <p className="mt-1 text-ink-soft">
              Kod wydaje operator po podpisaniu umowy na stałe godziny. Do tego
              czasu możecie rezerwować pojedyncze terminy.
            </p>
            <Link href="/obiekty" className="btn btn-primary mt-4">
              Zarezerwuj termin
            </Link>
          </section>
        )}

        {ready &&
          ready.series.map((s) => (
            <SeriesPass
              key={s.id}
              series={s}
              facility={ready.facilities[s.facilityId]}
              sessions={upcomingSessions(
                s,
                ready.events.filter((e) => e.facilityId === s.facilityId),
                now!,
              )}
              now={now!}
            />
          ))}
      </main>
    </>
  );
}

function SeriesPass({
  series: s,
  facility,
  sessions,
  now,
}: {
  series: Series;
  facility: Facility | undefined;
  sessions: Session[];
  now: Date;
}) {
  const theme = facilityTheme(facility?.type ?? "sala");
  const running = sessions[0]?.state === "trwa";
  const next = sessions.find((x) => x.state !== "odwolany");
  const expired = toDate(now) > s.validTo;
  const weeks = weeksLeft(s.validTo, now);

  return (
    <section
      className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]"
      aria-label={`Kod klubu: ${s.facilityName}`}
    >
      {/* Karta klubu */}
      <article className="panel overflow-hidden">
        <div className={"relative h-28 border-b border-line " + theme.bg}>
          <FacilityPlan
            type={facility?.type ?? "sala"}
            className="h-full w-full"
          />
          <span
            className={
              "absolute top-4 right-4 badge " +
              (expired
                ? "badge-neutral"
                : running
                  ? "badge-ok"
                  : "bg-surface text-ink")
            }
          >
            <Icon
              name={running ? "unlock" : expired ? "clock" : "calendar"}
              size={13}
            />
            {expired
              ? "Kod wygasł"
              : running
                ? "Trening trwa, kod działa"
                : next
                  ? `Następny trening: ${dayLabel(next.date, now).toLowerCase()}, ${next.from}`
                  : "Brak treningów do końca semestru"}
          </span>
        </div>

        <div className="grid gap-8 p-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-7">
          <div>
            <p className="text-sm font-medium text-ink-soft">Kod klubu</p>
            <p
              className={
                "mt-1 text-[56px] leading-none font-bold tracking-[0.08em] tabular-nums " +
                (expired ? "text-muted line-through" : "")
              }
              aria-label={"Kod klubu: " + s.pin.split("").join(" ")}
            >
              {s.pin.slice(0, 3)}
              <span className="inline-block w-[0.3em]" aria-hidden />
              {s.pin.slice(3)}
            </p>
            <p className="mt-3 max-w-[16rem] text-[13px] text-muted">
              Ten sam kod przez cały semestr. Przekaż go tylko zawodnikom,
              którzy otwierają salę.
            </p>
          </div>

          <dl className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-6 gap-y-2.5 text-[15px]">
            <dt className="text-muted">Obiekt</dt>
            <dd>
              <span className="font-semibold">{s.facilityName}</span>
              {facility && (
                <span className="block text-sm text-muted">
                  {facility.school}
                </span>
              )}
            </dd>
            <dt className="text-muted">Kiedy</dt>
            <dd>
              <span className="font-semibold">
                {weekdaysPlural(s.weekdays)}
              </span>
              ,{" "}
              <span className="whitespace-nowrap tabular-nums">
                {s.from}–{s.to}
              </span>
            </dd>
            <dt className="text-muted">Ważny</dt>
            <dd>
              <span className="whitespace-nowrap">{longDate(s.validFrom)}</span>{" "}
              – <span className="whitespace-nowrap">{longDate(s.validTo)}</span>
              {!expired && (
                <span className="block text-sm text-muted">
                  {weeks > 0
                    ? `jeszcze ${weeks} ${weeks === 1 ? "tydzień" : weeks < 5 ? "tygodnie" : "tygodni"}`
                    : "kończy się w tym tygodniu"}
                </span>
              )}
            </dd>
            {facility && facility.locks.length > 0 && (
              <>
                <dt className="text-muted">Otwiera</dt>
                <dd>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1">
                    {facility.locks.map((l) => (
                      <li key={l.id} className="flex items-center gap-1.5">
                        <Icon name="lock" size={14} className="text-muted" />
                        {l.name}
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
          </dl>
        </div>

        <p className="flex gap-2 border-t border-line bg-subtle px-6 py-3 text-[13px] text-ink-soft sm:px-7">
          <Icon name="key" size={15} className="mt-px shrink-0 text-muted" />
          Wpisz kod na klawiaturze zamka i zatwierdź OK. Poza Waszymi godzinami
          i w czasie lekcji zamek go odrzuci.
        </p>
      </article>

      {/* Najbliższe treningi */}
      <aside className="panel">
        <h2 className="border-b border-line px-5 py-4 text-[17px] font-semibold">
          Najbliższe treningi
        </h2>
        {sessions.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted">
            Do końca ważności kodu nie ma już treningów.
          </p>
        ) : (
          <ol>
            {sessions.map((x) => (
              <li
                key={x.date}
                className={
                  "flex items-start gap-4 border-b border-line px-5 py-3.5 last:border-b-0 " +
                  (x.state === "trwa" ? "bg-ok-bg" : "")
                }
              >
                <span
                  className={
                    "mt-1 size-2.5 shrink-0 rounded-full " +
                    (x.state === "trwa"
                      ? "bg-ok"
                      : x.state === "odwolany"
                        ? "bg-danger"
                        : "bg-line-strong")
                  }
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={
                      "font-semibold " +
                      (x.state === "odwolany" ? "text-muted line-through" : "")
                    }
                  >
                    {dayLabel(x.date, now)}
                  </p>
                  <p className="text-sm text-ink-soft tabular-nums">
                    {x.from}–{x.to}
                  </p>
                  {x.state === "odwolany" && (
                    <p className="mt-1 text-sm text-danger">
                      Szkoła zajęła salę: {x.reason}. Kod w tym czasie nie
                      zadziała.
                    </p>
                  )}
                </div>
                {x.state === "trwa" && (
                  <span className="badge badge-ok shrink-0">Trwa</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </aside>
    </section>
  );
}
