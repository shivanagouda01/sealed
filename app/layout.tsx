import "./globals.css";
import type { ReactNode } from "react";
export const metadata = { title: "Sealed — Prove Without Revealing", description: "Private credential & data vault. Share a proof of one fact, never the raw data. ETHChiangmai Privacy & Data Sovereignty track." };
export default function RootLayout({ children }: { children: ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
