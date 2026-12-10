// Rysunek linii obiektu (boisko, parkiet, tory basenu) i kolory typów obiektów.
// To jedyny „ozdobny” element strony mieszkańca: od razu mówi, jaki to obiekt, bez zdjęć.

export type FacilityType = "orlik" | "sala" | "basen";

export const FACILITY_TYPES: Record<
  FacilityType,
  {
    label: string;
    plural: string;
    text: string;
    bg: string;
    border: string;
    swatch: string;
  }
> = {
  orlik: {
    label: "Orlik",
    plural: "Orliki",
    text: "text-turf",
    bg: "bg-turf-bg",
    border: "border-turf",
    swatch: "bg-turf",
  },
  sala: {
    label: "Sala gimnastyczna",
    plural: "Sale",
    text: "text-wood",
    bg: "bg-wood-bg",
    border: "border-wood",
    swatch: "bg-wood",
  },
  basen: {
    label: "Basen",
    plural: "Baseny",
    text: "text-pool",
    bg: "bg-pool-bg",
    border: "border-pool",
    swatch: "bg-pool",
  },
};

export function facilityTheme(type: string) {
  return FACILITY_TYPES[type as FacilityType] ?? FACILITY_TYPES.sala;
}

/** Nazwa typu do pokazania nad nazwą obiektu, albo null, gdy nazwa już ją zawiera („Orlik 2”, „Basen”). */
export function typeLabelFor(name: string, type: string): string | null {
  const label = facilityTheme(type).label;
  const first = label.split(" ")[0].toLowerCase();
  return name.toLowerCase().includes(first) ? null : label;
}

/** Linie boiska piłkarskiego: środek, pola karne, bramki. */
function Pitch() {
  return (
    <>
      <rect x="24" y="14" width="272" height="92" />
      <path d="M160 14v92" />
      <circle cx="160" cy="60" r="17" />
      <circle cx="160" cy="60" r="1.6" fill="currentColor" />
      <rect x="24" y="34" width="38" height="52" />
      <rect x="258" y="34" width="38" height="52" />
      <rect x="24" y="47" width="14" height="26" />
      <rect x="282" y="47" width="14" height="26" />
      <rect x="17" y="51" width="7" height="18" />
      <rect x="296" y="51" width="7" height="18" />
    </>
  );
}

/** Linie boiska do koszykówki na parkiecie: trumny, łuki za 3 pkt, koło środkowe. */
function Court() {
  return (
    <>
      <rect x="24" y="14" width="272" height="92" />
      <path d="M160 14v92" />
      <circle cx="160" cy="60" r="14" />
      <rect x="24" y="44" width="46" height="32" />
      <rect x="250" y="44" width="46" height="32" />
      <path d="M24 22h22a40 40 0 0 1 0 76H24" />
      <path d="M296 22h-22a40 40 0 0 0 0 76h22" />
      <circle cx="70" cy="60" r="10" />
      <circle cx="250" cy="60" r="10" />
    </>
  );
}

/** Tory basenu: liny torów przerywane, linie dna z „T” na końcach. */
function Pool() {
  const ropes = [32, 50, 68, 86];
  const lanes = [23, 41, 59, 77, 95];
  return (
    <>
      <rect x="14" y="14" width="292" height="92" />
      {ropes.map((y) => (
        <path key={y} d={`M14 ${y}h292`} strokeDasharray="2 5" />
      ))}
      {lanes.map((y) => (
        <path key={y} d={`M44 ${y}h232M44 ${y - 4}v8M276 ${y - 4}v8`} />
      ))}
    </>
  );
}

/**
 * Rysunek obiektu w kolorze jego typu. `className` ustala rozmiar i tło (np. "h-24 w-full bg-turf-bg").
 * Dekoracyjny: nazwa obiektu i tak jest w tekście obok.
 */
export function FacilityPlan({
  type,
  className = "",
}: {
  type: string;
  className?: string;
}) {
  const theme = facilityTheme(type);
  return (
    <svg
      viewBox="0 0 320 120"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden
      focusable="false"
      className={`${theme.text} ${className}`}
    >
      {type === "orlik" ? <Pitch /> : type === "basen" ? <Pool /> : <Court />}
    </svg>
  );
}
