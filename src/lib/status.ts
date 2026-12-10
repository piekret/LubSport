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

/** Kto odwołał rezerwację (`Reservation.cancelledBy`). Starsze odwołania bez wartości to szkoła. */
export const CANCELLED_BY = {
  SZKOLA: "SZKOLA",
  MIESZKANIEC: "MIESZKANIEC",
} as const;

export type CancelledBy = (typeof CANCELLED_BY)[keyof typeof CANCELLED_BY];
