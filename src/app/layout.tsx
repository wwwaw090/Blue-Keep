import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Blue Keep",
  description: "Build the manor. Take the towers. Claim the throne. A pixel board game for 2 to 4 players.",
  icons: { icon: "/art/crown.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1430" };

/** the commit this bundle was built from, so a stale tab is never a guessing game */
const build = process.env.build;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <span aria-hidden className="pointer-events-none fixed bottom-0.5 left-1 z-[60] text-[10px] uppercase tracking-[.2em] text-white/25">
          {build ? `build ${build}` : "build dev"}
        </span>
      </body>
    </html>
  );
}
