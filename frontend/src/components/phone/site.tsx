import { HERO } from "@/lib/lettering";
import { Target, Text, Town, useMoment } from "./kit";
import styles from "./Phone.module.css";

const SIGN = "#0a6b4e";
const SIGN_TEXT = "#f6faf5";

/** This site, as it looks on a phone. */
export function Site({ width, top, bottom, drawing }: { width: number; top: number; bottom: number; drawing?: boolean }) {
  const { current } = useMoment();
  const left = 16;
  const w = width - left * 2;
  const h = drawing ? 216 : 236;
  const y = bottom - h - 22;
  const name = (w * 0.45) / HERO.box.width;
  return (
    <g style={{ fontFamily: "var(--font)" }}>
      <Town look="night" />
      {drawing && (
        <g className={`${styles.trails} ${current ? styles.drawing : ""}`} fill="none" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
          <path pathLength={1} d="M90 560V330H250V200l80-20V130" stroke="#4db5ff" />
          <path pathLength={1} d="M90 330L60 290 70 216 180 205 172 90H300" stroke="#5be49b" />
          <path pathLength={1} d="M250 330l12 110 68-10V230" stroke="#b983ff" />
        </g>
      )}
      <g
        transform={`translate(${left} ${y - 12 - HERO.box.height * name}) scale(${name}) translate(${-HERO.box.x} ${-HERO.box.y})`}
      >
        <path
          d={HERO.strokes.map((s) => s.d).join("")}
          fill="none"
          stroke={SIGN_TEXT}
          strokeWidth={HERO.weight}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={HERO.end.x} cy={HERO.end.y} r={46} fill="#ffc53d" />
      </g>
      <rect x={left} y={y} width={w} height={h} rx={14} fill={SIGN} />
      <rect x={left + 6} y={y + 6} width={w - 12} height={h - 12} rx={10} fill="none" stroke={SIGN_TEXT} strokeWidth={2} />
      <Text x={left + 26} y={y + 56} size={34} weight={700} fill={SIGN_TEXT}>
        See your year
      </Text>
      <Text x={left + 26} y={y + 92} size={34} weight={700} fill={SIGN_TEXT}>
        on a map
      </Text>
      {drawing ? (
        <>
          <path
            className={current ? styles.road : undefined}
            d={`M${left + 27} ${y + 130}H${left + w - 27}`}
            stroke={SIGN_TEXT}
            strokeWidth={6}
            strokeDasharray="24 16"
          />
          <Text x={left + 26} y={y + 170} size={18} weight={700} fill={SIGN_TEXT}>
            Drawing your map
          </Text>
        </>
      ) : (
        <Target id="choose" x={left + 24} y={y + 122} w={w - 48} h={54} r={8} touch={[left + w - 52, y + 156]}>
          <rect x={left + 24} y={y + 122} width={w - 48} height={54} rx={8} fill={SIGN_TEXT} />
          <Text x={width / 2} y={y + 155} size={18} weight={700} fill="#085840" anchor="middle">
            Choose Timeline file
          </Text>
        </Target>
      )}
      {!drawing && (
        <Text x={left + 26} y={y + 206} size={14} fill={SIGN_TEXT}>
          Or drop it anywhere on this page.
        </Text>
      )}
      <rect y={0} width={width} height={top} fill="#0c1430" />
    </g>
  );
}
