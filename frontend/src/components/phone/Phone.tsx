import { galaxy } from "./galaxy";
import { iphone } from "./iphone";
import { MomentContext, type Device } from "./kit";
import { layersAt, type Frame, type PlatformId } from "./script";
import styles from "./Phone.module.css";

export const DEVICES: Record<PlatformId, Device> = { android: galaxy, iphone };

const INKS = { light: "#ffffff", dark: "#17181c" };

/**
 * A phone showing one frame of the script. It's an illustration: the written steps beside it
 * say the same thing, so screen readers skip it.
 */
export function Phone({ platform, frames, index, run }: {
  platform: PlatformId;
  frames: Frame[];
  index: number;
  run: number;
}) {
  const device = DEVICES[platform];
  const { width, height, font, screens, Chrome } = device;
  const layers = layersAt(frames, index);
  const { bar, foot = bar } = screens[frames[index].screen];
  const viewBox = `0 0 ${width} ${height}`;

  return (
    <div className={`${styles.phone} ${styles[platform]}`} aria-hidden>
      <div className={styles.screen} style={{ aspectRatio: `${width} / ${height}` }}>
        {/* A new run cuts to its first screen. Otherwise every layer slides from where it was. */}
        <div key={run} className={styles.reel}>
          {layers.map(({ screen, state, frame }, i) => {
            const { enter, Body } = screens[screen];
            const above = layers[i + 1];
            const covered = state === "behind" && above && screens[above.screen].enter === "push";
            const moment = {
              target: frame.target,
              pressed: frame.pressed,
              scroll: frame.scroll,
              current: state === "current",
            };
            return (
              <div key={screen} className={styles.slot} data-state={state}>
                {(enter === "sheet" || enter === "pop") && <div className={styles.scrim} />}
                <div className={`${styles.layer} ${styles[enter]} ${covered ? styles.covered : ""}`}>
                  <svg viewBox={viewBox} fontFamily={font}>
                    <MomentContext value={moment}>
                      <Body />
                    </MomentContext>
                  </svg>
                </div>
              </div>
            );
          })}
        </div>
        <svg className={styles.overlay} viewBox={viewBox} fontFamily={font}>
          <Chrome color={INKS[bar]} foot={INKS[foot]} />
        </svg>
      </div>
    </div>
  );
}
