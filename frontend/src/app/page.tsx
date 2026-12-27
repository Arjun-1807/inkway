import { Bricolage_Grotesque } from "next/font/google";
import { Landing } from "@/components/Landing";
import { countStars } from "@/lib/stars";
import styles from "./page.module.css";

// The optical size axis sharpens the ink traps as the letters get bigger.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  variable: "--font-bricolage",
});

export default function Home() {
  return (
    <div className={`${bricolage.variable} ${styles.page}`}>
      <Landing stars={countStars()} />
    </div>
  );
}
