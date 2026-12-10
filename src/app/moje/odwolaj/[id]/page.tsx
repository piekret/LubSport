// Odwołanie opłaconej rezerwacji: /moje/odwolaj/[id]. Wzór: mobile/src/app/odwolaj/[id].tsx. Właściciel: B.
// `params` czytamy w <Suspense> (wymóg cacheComponents), a ekran jest komponentem klienckim.
import type { Metadata } from "next";
import { Suspense } from "react";
import CancelView from "./CancelView";

export const metadata: Metadata = { title: "Odwołanie rezerwacji · LubSport" };

export default function Odwolaj({ params }: PageProps<"/moje/odwolaj/[id]">) {
  return (
    <Suspense fallback={null}>
      <ZParams params={params} />
    </Suspense>
  );
}

async function ZParams({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CancelView id={id} />;
}
