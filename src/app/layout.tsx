import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Public_Sans } from "next/font/google";
import AuthProvider from "@/components/AuthProvider";
import "./globals.css";

// Public Sans: krój zaprojektowany dla serwisów publicznych, czytelny w gęstych tabelach.
const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin", "latin-ext"],
});

// IBM Plex Mono: tylko PIN-y i wyświetlacz kłódki.
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: { default: "LubSport", template: "%s · LubSport" },
  description: "Rezerwacja szkolnych obiektów sportowych po lekcjach i wejście na kod. MOSiR Lublin.",
};

export const viewport: Viewport = {
  themeColor: "#eceef0",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${publicSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
