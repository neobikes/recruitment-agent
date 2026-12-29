import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed } from "next/font/google";
import { connection } from "next/server";
import { candidate } from "../candidate/index.ts";
import { screenLanguage } from "../components/screen-language.ts";
import "./style.css";

// The build fetches it from Google and the app serves it from its own address, which the pages' policy asks for. Only its
// class is used: its `style` would be blocked.
const font = Barlow_Semi_Condensed({
  weight: ["500", "600"],
  subsets: ["latin", "latin-ext"],
  fallback: ["system-ui", "sans-serif"],
});

// The pages that speak both languages set a title of their own.
export const metadata: Metadata = {
  title: candidate.texts.title.pl,
  robots: { index: false },
};

export const viewport: Viewport = {
  // The on-screen keyboard makes the page lower, so the field stays above it.
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Only a page rendered per request carries the nonce of the proxy's policy; a static one would have its scripts blocked.
  await connection();
  return (
    <html lang={await screenLanguage()}>
      <body className={font.className}>{children}</body>
    </html>
  );
}
