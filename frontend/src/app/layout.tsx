import type { Metadata, Viewport } from "next";
import { Overpass } from "next/font/google";
import { connection } from "next/server";
import { Insights } from "@/components/Insights";
import { BRAND } from "@/lib/brand";
import { siteUrl } from "@/lib/site";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

// Overpass descends from Highway Gothic, the lettering on road signs. The landing page has its own.
const overpass = Overpass({ subsets: ["latin", "latin-ext"], variable: "--font-overpass" });

export const metadata: Metadata = {
  // Link previews need whole addresses for their picture, opengraph-image.png.
  metadataBase: new URL(siteUrl()),
  openGraph: { siteName: BRAND, type: "website" },
  twitter: { card: "summary_large_image" },
  title: `${BRAND}: see your year on a map`,
  description:
    "Upload your Google Maps Timeline and watch everywhere you've been draw itself on a map. Your file isn't stored.",
};

export const viewport: Viewport = { themeColor: "#0c1430" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Render per request, so scripts get the nonce that proxy.ts puts in the security policy.
  await connection();
  return (
    <html lang="en" data-scroll-behavior="smooth" className={overpass.variable}>
      <body>
        {children}
        <Insights />
      </body>
    </html>
  );
}
