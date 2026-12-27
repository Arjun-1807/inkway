import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./Popup.module.css";

/** A modal question. Escape closes it, and the browser keeps focus inside. */
export function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal();
  }, []);
  return (
    <dialog ref={dialog} className={styles.popup} aria-labelledby={heading} onClose={onClose}>
      <h2 id={heading}>{title}</h2>
      {children}
    </dialog>
  );
}
