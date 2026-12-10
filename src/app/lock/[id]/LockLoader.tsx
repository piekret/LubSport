"use client";
// Symulator czyta localStorage już przy starcie, więc renderujemy go tylko w przeglądarce.
import dynamic from "next/dynamic";

const LockSimulator = dynamic(() => import("./LockSimulator"), {
  ssr: false,
  loading: () => <div className="min-h-screen bg-canvas" />,
});

export default function LockLoader({ lockId }: { lockId: string }) {
  return <LockSimulator lockId={lockId} />;
}
