import type { Metadata } from "next";
import { Suspense } from "react";
import { TogetherScreen } from "@/components/TogetherScreen";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: `Two people, one map | ${BRAND}`,
  description:
    "Add two Google Maps Timeline files to see both people's routes on one map, with the time they spent together in gold. Nothing is stored.",
};

export default function TogetherPage() {
  return (
    <Suspense>
      <TogetherScreen />
    </Suspense>
  );
}
