// Ikony liniowe (24×24, obrys 1.75). Wspólne dla całej aplikacji, zamiast emoji.
// Ikona obok tekstu jest dekoracyjna (aria-hidden); sama ikona-przycisk potrzebuje aria-label na przycisku.
import type { SVGProps } from "react";

const PATHS = {
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="1.5" />
      <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="1.5" />
      <path d="M8 11V7.5a4 4 0 0 1 7.6-1.7" />
    </>
  ),
  signal: (
    <>
      <path d="M4 20v-3M9 20v-7M14 20v-11M19 20V5" />
    </>
  ),
  signalOff: (
    <>
      <path d="M4 20v-3M9 20v-7M14 20v-4" />
      <path d="m16 5 5 5M21 5l-5 5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 4 2.8 19.5h18.4L12 4Z" />
      <path d="M12 10v4.5M12 17.2v.3" />
    </>
  ),
  wrench: (
    <>
      <path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2Z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  external: (
    <>
      <path d="M14 5h5v5M19 5l-8 8" />
      <path d="M17 13.5V19H5V7h5.5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  school: (
    <>
      <path d="M3 9.5 12 5l9 4.5-9 4.5-9-4.5Z" />
      <path d="M7 11.5V16c1.5 1.3 3.2 2 5 2s3.5-.7 5-2v-4.5" />
    </>
  ),
  bolt: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}

/** Bateria z poziomem wypełnienia. */
export function BatteryIcon({ level, size = 16 }: { level: number; size?: number }) {
  const w = (Math.max(0, Math.min(100, level)) / 100) * 17; // wnętrze baterii ma 17 jednostek szerokości
  return (
    <svg width={size * 1.25} height={size} viewBox="0 0 30 24" fill="none" aria-hidden focusable="false">
      <rect x="1.5" y="6" width="23" height="12" rx="2" stroke="currentColor" strokeWidth="1.75" />
      <path d="M27.5 10v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="4.5" y="9" width={w} height="6" rx="0.75" fill="currentColor" />
    </svg>
  );
}
