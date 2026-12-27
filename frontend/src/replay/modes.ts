export interface Mode {
  label: string;
  color: string;
}

/** Same order as MODES in backend/app/replay.py. */
export const MODES: Mode[] = [
  { label: "On foot", color: "#5be49b" },
  { label: "Bicycle", color: "#c3e64a" },
  { label: "Motorbike", color: "#ffb020" },
  { label: "Car", color: "#4db5ff" },
  { label: "Bus", color: "#ff6b81" },
  { label: "Metro", color: "#b983ff" },
  { label: "Train", color: "#2fe0d0" },
  { label: "Ferry", color: "#7c93ff" },
  { label: "Flight", color: "#ffffff" },
];

export const FLIGHT = 8;
export const STILL = -1;
