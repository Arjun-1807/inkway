/**
 * The name in the hero, as the centre lines of its strokes, so it can be drawn like a route.
 * Capitals stand on y = 720 and reach up to 0; small letters reach up to 232.
 */
export const HERO = {
  weight: 52,
  /** Room for the round ends on every side, and for the dot at the bottom. */
  box: { x: -26, y: -26, width: 2792, height: 976 },
  /** `at` is when each one starts, in milliseconds. Strokes that branch off wait for the one they leave. */
  strokes: [
    // I
    { at: 0, d: "M0 0V720" },
    // n
    { at: 110, d: "M184 232V720" },
    { at: 330, d: "M184 420C184 306 268 232 372 232C484 232 550 304 550 420V720" },
    // k
    { at: 330, d: "M740 0V720" },
    { at: 520, d: "M1040 232L740 520" },
    { at: 780, d: "M852 412L1062 720" },
    // w
    { at: 680, d: "M1174 232L1324 720L1474 232L1624 720L1774 232" },
    // a
    { at: 900, d: "M1882 330C1912 268 1972 232 2052 232C2162 232 2218 292 2218 392V720" },
    { at: 1230, d: "M2218 452H2052C1932 452 1862 500 1862 586C1862 668 1928 720 2022 720C2132 720 2218 650 2218 552" },
    // y
    { at: 1120, d: "M2328 232L2534 712" },
    { at: 1290, d: "M2740 232L2504 784C2474 856 2428 896 2348 896" },
  ],
  /** Where the tail of the y ends up. */
  end: { x: 2322, y: 896, at: 1880 },
};
