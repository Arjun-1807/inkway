"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { withoutHash } from "@/lib/insights";

/** Vercel's page view counts and load timings. They only report when the site runs on Vercel. */
export function Insights() {
  return (
    <>
      <Analytics beforeSend={withoutHash} />
      <SpeedInsights beforeSend={withoutHash} />
    </>
  );
}
