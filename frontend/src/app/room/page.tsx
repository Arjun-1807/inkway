import type { Metadata } from "next";
import { RoomScreen } from "@/components/RoomScreen";
import { BRAND } from "@/lib/brand";

// Also what a chat app shows when someone shares a room's link.
const title = `Where were we together? | ${BRAND}`;
const description = "A room for friends. Everyone adds their Google Maps Timeline, and the places you shared turn gold.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description },
  robots: { index: false },
};

export default function RoomPage() {
  return <RoomScreen />;
}
