import type { Metadata } from "next";
import { Suspense } from "react";
import { BRAND } from "@/lib/brand";
import { ReplayScreen } from "@/components/ReplayScreen";

export const metadata: Metadata = { title: `Your map | ${BRAND}` };

export default function MapPage() {
  return (
    <Suspense>
      <ReplayScreen />
    </Suspense>
  );
}
