import { useRef, useState } from "react";
import { MAX_NAME } from "@/lib/rooms";
import type { Replay } from "@/replay/types";
import styles from "./TogetherSetup.module.css";

/** What someone chose: files still to upload, or the map this browser already has. */
export type Choice = { files: File[] } | { replay: Replay };

/** One person: their name, and a file for them. */
export function Slot({ label, color, placeholder, name, choice, saved, disabled, onName, onChoose }: {
  /** For screen readers. */
  label: string;
  color: string;
  placeholder: string;
  name: string;
  choice: Choice | null;
  /** The map already in this browser, offered instead of a file. */
  saved: Replay | null;
  disabled: boolean;
  onName: (name: string) => void;
  onChoose: (choice: Choice | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (list: FileList | null | undefined) => {
    const files = [...(list ?? [])];
    if (files.length && !disabled) onChoose({ files });
  };
  const chosen = !choice
    ? null
    : "files" in choice
      ? choice.files.length === 1 ? choice.files[0].name : `${choice.files.length} files`
      : "The map saved in this browser";

  return (
    <fieldset
      className={`${styles.slot} ${over ? styles.over : ""}`}
      style={{ "--person": color } as React.CSSProperties}
      disabled={disabled}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files);
      }}
    >
      <legend className={styles.hidden}>{label}</legend>
      <label>
        <i aria-hidden />
        <span className={styles.hidden}>Name</span>
        <input
          type="text"
          value={name}
          placeholder={placeholder}
          maxLength={MAX_NAME}
          autoComplete="off"
          onChange={(e) => onName(e.target.value)}
        />
      </label>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      <p className={chosen ? styles.chosen : styles.empty}>{chosen ?? "No file yet"}</p>
      <div className={styles.pick}>
        <button type="button" onClick={() => input.current?.click()}>
          {chosen ? "Change file" : "Choose file"}
        </button>
        {saved && !choice && (
          <button type="button" onClick={() => onChoose({ replay: saved })}>
            Use my saved map
          </button>
        )}
      </div>
    </fieldset>
  );
}

export function Working({ label, slow }: { label: string; slow: boolean }) {
  return (
    <div className={styles.working}>
      <div className={styles.road} aria-hidden />
      <p>{label}</p>
      {slow && <p className={styles.note}>The server naps when nobody’s around. Waking it can take a minute.</p>}
    </div>
  );
}

/** A file dropped beside a slot would otherwise replace the page. */
export function ignoreDrops(): () => void {
  const ignore = (e: DragEvent) => e.preventDefault();
  window.addEventListener("dragover", ignore);
  window.addEventListener("drop", ignore);
  return () => {
    window.removeEventListener("dragover", ignore);
    window.removeEventListener("drop", ignore);
  };
}
