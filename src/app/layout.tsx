import type { Metadata } from "next";
import type { ReactNode } from "react";
import { HotRefresh } from "@/components/hotRefresh";
import "./globals.css";

const title = "Chess Two";
const description =
  "Chess where both players secretly pick a power for every piece. Play a friend by link, with no sign-up.";

// The preview picture is opengraph-image.png in this folder.
export const metadata: Metadata = {
  metadataBase: new URL("https://joeis.here"),
  title: { default: title, template: `%s | ${title}` },
  description,
  openGraph: { type: "website", siteName: title, title, description },
  twitter: { card: "summary_large_image" },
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
