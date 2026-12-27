import type { Metadata, Viewport } from "next";
import { Overpass } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

// Overpass descends from Highway Gothic, the lettering on road signs.
const overpass = Overpass({ subsets: ["latin", "latin-ext"], variable: "--font-overpass" });

export const metadata: Metadata = {
  title: "Timeline: see your year on a map",
  description:
    "Upload your Google Maps Timeline and watch everywhere you've been draw itself on a map. Nothing is stored.",
};

export const viewport: Viewport = { themeColor: "#0c1430" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={overpass.variable}>
      <body>{children}</body>
    </html>
  );
}
