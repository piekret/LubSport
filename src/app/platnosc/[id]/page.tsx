// Strona płatności (mock): /platnosc/[id]. Właściciel: A.
// Odliczanie do expiresAt, „Zapłać” / „Porzuć”, odpytywanie co 2 s, po zapłacie bilet z PIN-em.
import type { Metadata } from "next";
import { Suspense } from "react";
import PaymentView from "./PaymentView";

export const metadata: Metadata = { title: "Płatność" };

export default function PaymentPage({ params }: PageProps<"/platnosc/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <PaymentFromParams params={params} />
    </Suspense>
  );
}

async function PaymentFromParams({ params }: { params: PageProps<"/platnosc/[id]">["params"] }) {
  const { id } = await params;
  return <PaymentView id={id} />;
}
