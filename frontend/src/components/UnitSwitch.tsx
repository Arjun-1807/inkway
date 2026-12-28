import { useUnit } from "./useUnit";
import styles from "./UnitSwitch.module.css";

export function UnitSwitch() {
  const [unit, setUnit] = useUnit();
  return (
    <div className={styles.units} role="group" aria-label="Distances in">
      <button aria-pressed={unit === "km"} aria-label="Kilometres" onClick={() => setUnit("km")}>
        km
      </button>
      <button aria-pressed={unit === "mi"} aria-label="Miles" onClick={() => setUnit("mi")}>
        mi
      </button>
    </div>
  );
}
