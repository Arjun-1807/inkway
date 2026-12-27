import type { Metadata } from "next";
import { Suspense } from "react";
import { ReplayScreen } from "@/components/ReplayScreen";

export const metadata: Metadata = { title: "Your map | Timeline" };

export default function MapPage() {
  return (
    <Suspense>
      <ReplayScreen />
    </Suspense>
  );
}
