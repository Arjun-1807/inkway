import type { Metadata } from "next";
import { RoomScreen } from "@/components/RoomScreen";
import { BRAND } from "@/lib/brand";

// Also what a chat app shows when someone shares a room's link. The picture comes from the root layout,
// and an openGraph of its own here would replace that.
export const metadata: Metadata = {
  title: `Where were we together? | ${BRAND}`,
  description: "A room for friends. Everyone adds their Google Maps Timeline, and the places you shared turn gold.",
  robots: { index: false },
};

export default function RoomPage() {
  return <RoomScreen />;
}
