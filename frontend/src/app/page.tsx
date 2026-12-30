import { Bricolage_Grotesque } from "next/font/google";
import { headers } from "next/headers";
import { Landing } from "@/components/Landing";
import { phoneOf } from "@/lib/device";
import { countStars } from "@/lib/stars";
import styles from "./page.module.css";

// The optical size axis sharpens the ink traps as the letters get bigger.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  variable: "--font-bricolage",
});

export default async function Home() {
  const phone = phoneOf((await headers()).get("user-agent"));
  return (
    <div className={`${bricolage.variable} ${styles.page}`}>
      <Landing stars={countStars()} phone={phone} />
    </div>
  );
}
