// Statusy rezerwacji (String w bazie, bez enumów Prisma). Właściciel: A.
export const RES = {
  OCZEKUJE: "OCZEKUJE",
  OPLACONA: "OPLACONA",
  WYGASLA: "WYGASLA",
  ANULOWANA: "ANULOWANA",
  ZAKONCZONA: "ZAKONCZONA",
} as const;

export type ReservationStatus = (typeof RES)[keyof typeof RES];

/** Rezerwacje, które zajmują slot (kolidują z nowymi). */
export const ACTIVE_STATUSES: ReservationStatus[] = [RES.OCZEKUJE, RES.OPLACONA];
