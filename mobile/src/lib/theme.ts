// Te same tokeny co w aplikacji webowej (src/app/globals.css): beton, murawa, parkiet, woda.
export const color = {
  canvas: "#eceef0",
  surface: "#ffffff",
  subtle: "#f5f6f7",
  line: "#d6dade",
  lineStrong: "#b9bfc6",
  ink: "#16191d",
  inkSoft: "#3a4048",
  muted: "#5f6873",
  ok: "#1f7a4d",
  okBg: "#e6f2ec",
  warn: "#a15c07",
  warnBg: "#fbf0dc",
  danger: "#b42318",
  dangerBg: "#fbe9e7",
  info: "#2558a8",
  infoBg: "#e7eef9",
  turf: "#1f6b45",
  turfBg: "#e3efe7",
  wood: "#8a5512",
  woodBg: "#f5ead6",
  pool: "#1b5d8c",
  poolBg: "#e1edf5",
  // urządzenie (kłódka)
  housing: "#2b2f34",
  housingEdge: "#1d2024",
  key: "#3a3f45",
  keyEdge: "#24282c",
  lcd: "#c4cdb8",
  lcdInk: "#1f2a1c",
  lcdDim: "#4b5544",
} as const;

export const font = {
  regular: "PublicSans_400Regular",
  medium: "PublicSans_500Medium",
  semibold: "PublicSans_600SemiBold",
  bold: "PublicSans_700Bold",
  mono: "IBMPlexMono_500Medium",
  monoBold: "IBMPlexMono_600SemiBold",
} as const;

export const radius = { control: 8, panel: 12, sheet: 20 } as const;

export type FacilityType = "orlik" | "sala" | "basen";

export const typeStyle: Record<FacilityType, { fg: string; bg: string; label: string; plural: string }> = {
  orlik: { fg: color.turf, bg: color.turfBg, label: "Orlik", plural: "Orliki" },
  sala: { fg: color.wood, bg: color.woodBg, label: "Sala", plural: "Sale" },
  basen: { fg: color.pool, bg: color.poolBg, label: "Basen", plural: "Baseny" },
};

export const typeOf = (t: string): FacilityType => (t === "sala" || t === "basen" ? t : "orlik");
