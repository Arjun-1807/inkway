import type { Metadata } from "next";
import { Suspense } from "react";
import { BRAND } from "@/lib/brand";
import { ReplayScreen } from "@/components/ReplayScreen";

export const metadata: Metadata = {
  title: `Your map | ${BRAND}`,
  // It depends on what's saved in the visitor's browser, so a search result would lead to an empty page.
  robots: { index: false },
};

export default function MapPage() {
  return (
    <Suspense>
      <ReplayScreen />
    </Suspense>
  );
}
