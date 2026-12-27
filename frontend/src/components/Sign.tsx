import type { ReactNode } from "react";
import styles from "./Sign.module.css";

/** A road sign plate: green for places, yellow for warnings. */
export function Sign({ tone = "place", className = "", children, ...rest }: {
  tone?: "place" | "warning";
  className?: string;
  children: ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`${styles.sign} ${styles[tone]} ${className}`} {...rest}>
      {children}
    </div>
  );
}
