// Terminy obiektu: /obiekty/[id], np. /obiekty/orlik-husarska. Właściciel: B.
// Ten sam układ co /zamowienie/[id]: `params` czytamy w <Suspense>, a siatka jest komponentem klienckim.
import type { Metadata } from "next";
import { Suspense } from "react";
import WeekGrid from "./WeekGrid";

export const metadata: Metadata = { title: "Terminy" };

export default function FacilityPage({ params }: PageProps<"/obiekty/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <GridFromParams params={params} />
    </Suspense>
  );
}

async function GridFromParams({ params }: { params: PageProps<"/obiekty/[id]">["params"] }) {
  const { id } = await params;
  return <WeekGrid id={id} />;
}
