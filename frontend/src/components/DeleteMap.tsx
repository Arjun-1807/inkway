import { useState, type ReactNode } from "react";
import { Popup } from "./Popup";
import styles from "./Popup.module.css";

export function DeleteMap({ remove, onDeleted, onClose, children }: {
  /** Resolves to whether the browser confirmed it. */
  remove: () => Promise<boolean>;
  onDeleted: () => void;
  onClose: () => void;
  /** What it would take to get the map back. */
  children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  const confirm = async () => {
    if (await remove()) onDeleted();
    else setFailed(true);
  };

  return (
    <Popup title="Delete this map?" onClose={onClose}>
      <p>
        This removes the map from this browser for good. {children}
      </p>
      {failed && (
        <p role="alert">
          Your browser didn’t confirm that the map was deleted. To be sure, clear this site’s data in your browser
          settings.
        </p>
      )}
      <div className={styles.actions}>
        <button onClick={onClose}>Keep map</button>
        <button className={styles.danger} onClick={() => void confirm()}>
          Delete map
        </button>
      </div>
    </Popup>
  );
}
