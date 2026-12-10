// Zamówienie z kilku terminów: /zamowienie/[id]. Właściciel: C.
// Płatność za wszystkie terminy naraz, odliczanie do wygaśnięcia, po zapłacie bilet z PIN-em dla każdego bloku.
import type { Metadata } from "next";
import { Suspense } from "react";
import OrderView from "./OrderView";

export const metadata: Metadata = { title: "Zamówienie" };

export default function OrderPage({ params }: PageProps<"/zamowienie/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <OrderFromParams params={params} />
    </Suspense>
  );
}

async function OrderFromParams({ params }: { params: PageProps<"/zamowienie/[id]">["params"] }) {
  const { id } = await params;
  return <OrderView id={id} />;
}
