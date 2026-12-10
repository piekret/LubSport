// Symulator kłódki: /lock/[id], np. /lock/orlik-husarska-brama. Właściciel: C.
// Otwierany na tablecie w pełnym ekranie, „udaje” urządzenie na stole.
import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import LockLoader from "./LockLoader";

// „Dodaj do ekranu początkowego” na iPadzie otwiera kłódkę bez paska przeglądarki.
export const metadata: Metadata = {
  title: "Kłódka",
  appleWebApp: { capable: true, title: "Kłódka", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#1d2024" };

export default function LockPage({ params }: PageProps<"/lock/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <LockFromParams params={params} />
    </Suspense>
  );
}

async function LockFromParams({ params }: { params: PageProps<"/lock/[id]">["params"] }) {
  const { id } = await params;
  return <LockLoader lockId={id} />;
}
