import type { PlatformId } from "@/components/phone/script";

/**
 * Whose steps to show first, from the browser's User-Agent header. Computers get Android.
 * Safari on a recent iPad says it's a Mac, so that counts as a computer.
 */
export function phoneOf(userAgent: string | null): PlatformId {
  return /iPhone|iPad|iPod/.test(userAgent ?? "") ? "iphone" : "android";
}
