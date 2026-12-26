import "./globals.css";
import type { ReactNode } from "react";
export const metadata = { title: "Sealed Health — Your Health Data, Your Permission", description: "Health data sovereignty: sleep, steps, HRV and glucose encrypted on your device. Share Yes/No claims with doctor or research, never raw data. ETHChiangmai Privacy & Data Sovereignty track." };
export default function RootLayout({ children }: { children: ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
