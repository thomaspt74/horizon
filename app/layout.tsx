import type { Metadata } from "next";
import localFont from "next/font/local";

import "./globals.css";

// Inter (SIL Open Font License, app/fonts/OFL-Inter.txt), bundled so no font is fetched at runtime.
const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", variable: "--font-inter", display: "swap", weight: "100 900" });

export const metadata: Metadata = {
  title: "Horizon · Equity valuation and probabilistic forecasting",
  description: "Equity valuation and probabilistic forecasting.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
