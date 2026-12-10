// Panel dyspozytora MOSiR: /operator. Właściciel ekranu: C, dane: API osoby D.
import type { Metadata } from "next";
import RequireRole from "@/components/RequireRole";
import OperatorConsole from "./OperatorConsole";

export const metadata: Metadata = { title: "Centrum dyspozytorskie" };

export default function OperatorPage() {
  return (
    <RequireRole roles={["OPERATOR"]}>
      <OperatorConsole />
    </RequireRole>
  );
}
