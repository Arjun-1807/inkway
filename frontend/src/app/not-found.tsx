import type { Metadata } from "next";
import { HomeLink } from "@/components/HomeLink";
import { Sign } from "@/components/Sign";
import { BRAND } from "@/lib/brand";
import styles from "@/components/TogetherSetup.module.css";

export const metadata: Metadata = { title: `Page not found | ${BRAND}` };

export default function NotFound() {
  return (
    <main className={styles.page}>
      <HomeLink />
      <Sign className={styles.sign}>
        <h1>Off the map</h1>
        <p>There’s no page at this address.</p>
      </Sign>
    </main>
  );
}
