// Symulator kłódki: /lock/[id], np. /lock/orlik-husarska-brama. Właściciel: C.
// Otwierany na tablecie w pełnym ekranie, „udaje” urządzenie na stole.
import { Suspense } from "react";
import LockLoader from "./LockLoader";

export default function LockPage({ params }: PageProps<"/lock/[id]">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-neutral-950" />}>
      <LockFromParams params={params} />
    </Suspense>
  );
}

async function LockFromParams({ params }: { params: PageProps<"/lock/[id]">["params"] }) {
  const { id } = await params;
  return <LockLoader lockId={id} />;
}
