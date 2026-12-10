// Moje rezerwacje mieszkańca: /moje. Właściciel: A.
// Strona jest statyczna, dane pobiera komponent kliencki z GET /api/me (konto z sesji strony).
import type { Metadata } from "next";
import MyReservations from "./MyReservations";

export const metadata: Metadata = { title: "Moje rezerwacje" };

export default function MyReservationsPage() {
  return <MyReservations />;
}
