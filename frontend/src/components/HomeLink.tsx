import Link from "next/link";
import styles from "./HomeLink.module.css";

/** The way back to the landing page, from everywhere else. */
export function HomeLink({ onMap = false }: {
  /** Pinned to the corner of the map, instead of sitting at the top of a page. */
  onMap?: boolean;
}) {
  return (
    <Link href="/" className={`${styles.home} ${onMap ? styles.onMap : ""}`} title="Home">
      <svg viewBox="0 0 24 24" aria-hidden>
        <path
          d="M4 11.2 12 4.5l8 6.7M6.2 9.6V19h4v-5h3.6v5h4V9.6"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>Home</span>
    </Link>
  );
}
