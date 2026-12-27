import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import styles from "./Phone.module.css";

/** What a screen needs to know about the moment being shown. */
export interface Moment {
  target?: string;
  pressed: boolean;
  scroll: number;
  /** False while the screen waits to enter, or once something covers it. */
  current: boolean;
}

export const MomentContext = createContext<Moment>({ pressed: false, scroll: 0, current: false });
export const useMoment = () => useContext(MomentContext);

export interface Screen {
  /** open: an app from its icon. push: the next page. sheet: up from the bottom. */
  enter: "open" | "push" | "sheet" | "pop" | "fade";
  /** Colour of the clock and battery on top of this screen. */
  bar: "light" | "dark";
  /** Colour of whatever sits at the bottom edge, when that differs. */
  foot?: "light" | "dark";
  Body: ComponentType;
}

export interface Device {
  width: number;
  height: number;
  font: string;
  screens: Record<string, Screen>;
  /** Clock, battery, camera cutout and navigation, which stay put while screens change. */
  Chrome: ComponentType<{ color: string; foot: string }>;
}

export function Text({ x, y, size = 16, weight = 400, fill = "#111318", anchor, children }: {
  x: number;
  y: number;
  size?: number;
  weight?: number;
  fill?: string;
  anchor?: "middle" | "end";
  children: string;
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={weight} fill={fill} textAnchor={anchor}>
      {children}
    </text>
  );
}

/** Stands in for words that don't matter here, so the ones that do stand out. */
export function Bar({ x, y, w, h = 9, fill = "#d9dce3" }: { x: number; y: number; w: number; h?: number; fill?: string }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />;
}

/**
 * Something that gets tapped. It draws its own touch, so the finger always lands on it: right of
 * centre by default, where it doesn't hide the words.
 */
export function Target({ id, x, y, w, h, r = 0, top = r, bottom = r, touch = [x + w * 0.8, y + h * 0.62], children }: {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius, or separate ones for a row at the top or bottom of a card. */
  r?: number;
  top?: number;
  bottom?: number;
  touch?: [x: number, y: number];
  children: ReactNode;
}) {
  const { target, pressed, current } = useMoment();
  const on = current && pressed && target === id;
  const corner = (radius: number, dx: number, dy: number) => `a${radius} ${radius} 0 0 1 ${dx * radius} ${dy * radius}`;
  const shape = [
    `M${x} ${y + top}${corner(top, 1, -1)}H${x + w - top}${corner(top, 1, 1)}`,
    `V${y + h - bottom}${corner(bottom, -1, 1)}H${x + bottom}${corner(bottom, -1, -1)}z`,
  ].join("");
  return (
    <g data-target={id}>
      {children}
      <path className={styles.press} d={shape} fill="#0b1020" opacity={on ? 0.1 : 0} />
      <circle
        className={`${styles.touch} ${on ? styles.touching : ""}`}
        data-touch={on ? "" : undefined}
        cx={touch[0]}
        cy={touch[1]}
        r={22}
        fill="#1b2440"
        fillOpacity={0.32}
        stroke="#ffffff"
        strokeWidth={2.5}
        opacity={on ? 1 : 0}
      />
    </g>
  );
}

/** Line icons on a 24 by 24 grid. */
const GLYPHS = {
  alert: "M12 5l8 14H4zM12 10.5v3.8M12 16.6v.01",
  arrow: "M19 12H5M11 6l-6 6 6 6",
  back: "M14.5 5.5L8 12l6.5 6.5",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5zM10.5 19.5h3",
  bookmark: "M7 4h10v16l-5-4-5 4z",
  brush: "M6 18.5c.3-3 1.6-4.3 4-4.5l8-9-6.5 10.5c-.3 2-2.5 3-5.5 3z",
  calendar: "M5 6h14v13H5zM5 10h14M9 4v3M15 4v3",
  camera: "M4 8h4l1.5-2.5h5L16 8h4v11H4zM12 10.3a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 1 0 0-6.4z",
  chat: "M4 5h16v11H10l-4 4v-4H4z",
  check: "M5 12.5l4.5 4.5L19 7",
  clock: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 7.5V12l3 2",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  cloud: "M7.5 18a4 4 0 0 1-.5-8a5.5 5.5 0 0 1 10.5 1.2A3.5 3.5 0 0 1 17 18z",
  compass: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM15.5 8.5l-2 5-5 2 2-5z",
  copy: "M8 8h11v12H8zM5 16V4h11",
  devices: "M4 6h11v9H4zM17.5 9H20v9h-6.5v-.5",
  dots: "M6 12v.01M12 12v.01M18 12v.01",
  download: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14",
  file: "M7 3.5h7l4 4V20.5H7zM14 3.5v4h4",
  folder: "M4 7h6l2 2h8v10H4z",
  forward: "M9.5 5.5L16 12l-6.5 6.5",
  globe: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM4 12h16M12 4c-4.5 5-4.5 11 0 16c4.5-5 4.5-11 0-16z",
  heart: "M12 19S5 15 5 10a3.7 3.7 0 0 1 7-1.7A3.7 3.7 0 0 1 19 10c0 5-7 9-7 9z",
  home: "M5 11l7-6 7 6v8H5z",
  image: "M5 5h14v14H5zM5 16l4.5-4.5L14 16l2-2 3 3",
  lock: "M7 11h10v8H7zM9 11V8.5a3 3 0 0 1 6 0V11",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  menu: "M4 7h16M4 12h16M4 17h16",
  mic: "M12 4a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0v-5A2.5 2.5 0 0 1 12 4zM6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3",
  moon: "M19 14.5A8 8 0 1 1 9.5 5a6.5 6.5 0 0 0 9.5 9.5z",
  more: "M12 5.5v.01M12 12v.01M12 18.5v.01",
  note: "M6 4h12v11l-5 5H6zM13 20v-5h5M9 8.5h6M9 12h4",
  music: "M9 17V6l9-2v11M9 17a2.5 2 0 1 1-5 0a2.5 2 0 1 1 5 0zM18 15a2.5 2 0 1 1-5 0a2.5 2 0 1 1 5 0z",
  people: "M9 6a3 3 0 1 0 0 6a3 3 0 1 0 0-6zM3.5 18.5c.5-3 2.5-4.3 5.5-4.3s5 1.3 5.5 4.3M15.5 6.5a2.7 2.7 0 0 1 0 5M17 14.5c2 .4 3.2 1.7 3.5 4",
  phone: "M6 4h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2L20 15v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z",
  pin: "M12 20.5s6.5-5.8 6.5-11a6.5 6.5 0 0 0-13 0c0 5.2 6.5 11 6.5 11zM12 7.3a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4z",
  plus: "M12 5v14M5 12h14",
  route: "M6 16.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM18 3.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM8 18.5h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  search: "M10.5 5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11zM14.7 14.7L19.5 19.5",
  share: "M12 15V4M8 7.5l4-4 4 4M8 10.5H5.5v9.5h13v-9.5H16",
  shield: "M12 4l7 2.5V12c0 4-3 6.5-7 8-4-1.5-7-4-7-8V6.5z",
  sound: "M5 10v4h3l4 3.5v-11L8 10zM15.5 9a4.2 4.2 0 0 1 0 6",
  star: "M12 4.5l2.2 4.8 5.2.6-3.9 3.5 1.1 5.1-4.6-2.6-4.6 2.6 1.1-5.1-3.9-3.5 5.2-.6z",
  sun: "M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM12 4v1.2M12 18.8V20M4 12h1.2M18.8 12H20M6.3 6.3l.9.9M16.8 16.8l.9.9M6.3 17.7l.9-.9M16.8 7.2l.9-.9",
  tabs: "M8 8h12v12H8zM4 16V4h12",
  user: "M12 5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7zM5 19.5c.8-3.5 3.5-5 7-5s6.2 1.5 7 5",
  wifi: "M4 10a12 12 0 0 1 16 0M7 13.5a7.5 7.5 0 0 1 10 0M10 17a3 3 0 0 1 4 0",
};

export type GlyphName = keyof typeof GLYPHS | "gear";

/** An icon centred on x, y. */
export function Glyph({ name, x, y, size = 24, color = "#3c4043", stroke = 1.9 }: {
  name: GlyphName;
  x: number;
  y: number;
  size?: number;
  color?: string;
  stroke?: number;
}) {
  const place = `translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`;
  if (name === "gear") {
    // Eight teeth: a dashed ring around a solid one.
    return (
      <g transform={place} fill="none" stroke={color}>
        <circle cx={12} cy={12} r={5.4} strokeWidth={3.6} />
        <circle cx={12} cy={12} r={8.6} strokeWidth={3} strokeDasharray="3.377 3.377" strokeDashoffset={1.7} />
      </g>
    );
  }
  const dotted = name === "dots" || name === "more";
  return (
    <path
      transform={place}
      d={GLYPHS[name]}
      fill="none"
      stroke={color}
      strokeWidth={dotted ? 3.4 : stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

const MAPS = {
  day: { land: "#f3f2ee", green: "#d2efd6", water: "#a5dcee", road: "#ffffff", major: "#c3cedb" },
  night: { land: "#17213f", green: "#18264a", water: "#0c1430", road: "#25325a", major: "#2f3e6c" },
};

/** An invented town by a bay, 400 by 860. */
export function Town({ look }: { look: keyof typeof MAPS }) {
  const c = MAPS[look];
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect width={400} height={860} fill={c.land} />
      <path d="M250 150c50-20 110 0 160-10v150c-60 20-110 10-150-20-30-30-50-100-10-120z" fill={c.green} />
      <path d="M-10 420c40-10 70 10 80 50s-20 80-80 70z" fill={c.green} />
      <path d="M-10 640c70-20 100 30 180 20s130-70 240-40v250H-10z" fill={c.water} />
      <path
        d="M-10 90h420M-10 210l420-30M-10 330h270M90-10v650M170-10l20 660M330 130v490M190 420l220-30M-10 560l420-50M250 330l20 310"
        stroke={c.road}
        strokeWidth={6}
      />
      <path d="M-10 270c90-10 160 20 230 70s110 90 190 100M50-10c10 150 60 260 80 420s20 170 10 240" stroke={c.major} strokeWidth={9} />
    </g>
  );
}
