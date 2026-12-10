// Panel dyrektora: /dyrektor. Właściciel: B (zbudował C na prośbę zespołu).
// Dyrektor blokuje obiekt na wydarzenie szkolne (S3); kolidujące rezerwacje są odwoływane.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import RequireRole from "@/components/RequireRole";
import DirectorPanel from "./DirectorPanel";

export const metadata: Metadata = { title: "Plan szkoły" };

export default function DirectorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <PanelAtRequestTime />
    </Suspense>
  );
}

// Panel liczy „dziś” i domyślną sobotę, więc renderujemy go przy żądaniu, a nie przy buildzie.
async function PanelAtRequestTime() {
  await connection();
  return (
    <RequireRole roles={["DYREKTOR"]}>
      <DirectorPanel />
    </RequireRole>
  );
}
