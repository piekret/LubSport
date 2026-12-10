// Ekran trenera: /trener. Stały kod klubu na semestr (S4). Właściciel: B (wygląd i logika: C).
import type { Metadata } from "next";
import CoachScreen from "./CoachScreen";

export const metadata: Metadata = { title: "Kod klubu" };

export default function TrenerPage() {
  return <CoachScreen />;
}
