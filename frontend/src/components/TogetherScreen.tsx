"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { loadPair, loadSamplePair, type Pair } from "@/lib/store";
import { GroupStage } from "./GroupStage";
import { FALLBACK_NAMES, TogetherSetup } from "./TogetherSetup";
import styles from "./ReplayScreen.module.css";

type Loaded = { state: "loading" } | { state: "setup" } | { state: "ready"; pair: Pair };

export function TogetherScreen() {
  const router = useRouter();
  const sample = useSearchParams().has("sample");
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let stale = false;
    (sample ? loadSamplePair() : loadPair())
      .catch(() => null)
      .then((pair) => {
        if (!stale) setLoaded(pair ? { state: "ready", pair } : { state: "setup" });
      });
    return () => {
      stale = true;
    };
  }, [sample]);

  if (loaded.state === "loading") return <main className={styles.screen} />;
  if (loaded.state === "setup") return <TogetherSetup onReady={(pair) => setLoaded({ state: "ready", pair })} />;
  const [a, b] = loaded.pair;
  return (
    <GroupStage
      people={loaded.pair}
      names={loaded.pair.map((p, i) => p.name || FALLBACK_NAMES[i])}
      title={`${a.name || "You"} and ${b.name || "your friend"}`}
      deletable={!sample}
      onNew={() => {
        setLoaded({ state: "setup" });
        if (sample) router.replace("/together");
      }}
    />
  );
}
