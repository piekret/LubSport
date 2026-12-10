// Panel dyspozytora MOSiR: /operator. Właściciel ekranu: C, dane: API osoby D.
import type { Metadata } from "next";
import OperatorConsole from "./OperatorConsole";

export const metadata: Metadata = { title: "Centrum dyspozytorskie" };

export default function OperatorPage() {
  return <OperatorConsole />;
}
