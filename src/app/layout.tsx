import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Blue Keep",
  description: "Build the manor. Take the towers. Claim the throne. A pixel board game for 2 to 4 players.",
  icons: { icon: "/art/crown.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1430" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
