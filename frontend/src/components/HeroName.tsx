import { BRAND } from "@/lib/brand";
import { HERO } from "@/lib/lettering";
import styles from "./HeroName.module.css";

const { box, weight, strokes, end } = HERO;
const after = (ms: number) => ({ animationDelay: `${ms}ms` });

/** The name, drawn like a route when the page opens, with a dot where it arrives. */
export function HeroName() {
  return (
    <svg className={styles.name} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} role="img" aria-label={BRAND}>
      <g fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
        {strokes.map(({ d, at }) => (
          <path key={d} className={styles.stroke} style={after(at)} d={d} pathLength={1} />
        ))}
      </g>
      <circle className={styles.ring} style={after(end.at + 150)} cx={end.x} cy={end.y} r={46} />
      <circle className={styles.dot} style={after(end.at)} cx={end.x} cy={end.y} r={46} />
    </svg>
  );
}
