import type { Metadata } from "next";
import type { ReactNode } from "react";
import { HotRefresh } from "@/components/hotRefresh";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chess Two",
  description: "Chess where each player drafts their pieces' powers.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <HotRefresh />
        {children}
      </body>
    </html>
  );
}
