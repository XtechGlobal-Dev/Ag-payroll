import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import "./leave-times.css";

// Same type as Accountant Genie: Plus Jakarta Sans for the interface (the variable font, read from the repo),
// Geist for figures because it has true tabular numerals (`.num` in globals.css).
const sans = localFont({ src: "./fonts/PlusJakartaSans.woff2", weight: "200 800", variable: "--font-jakarta", display: "swap" });
const figures = Geist({ subsets: ["latin"], variable: "--font-geist-sans", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Accountant Genie Payroll", template: "%s · Accountant Genie Payroll" },
  description: "Accountant Genie Payroll: gross pay for each employee under the General Retail Industry Award 2020.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-AU" className={`${sans.variable} ${figures.variable}`}>
      <body>{children}</body>
    </html>
  );
}
