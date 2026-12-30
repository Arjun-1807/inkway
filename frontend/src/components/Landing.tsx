"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createReplay, UploadError, wakeServer } from "@/lib/api";
import { deleteReplay, KEEP_DAYS, loadPair, loadReplay, replayExpiry, saveReplay } from "@/lib/store";
import type { Replay } from "@/replay/types";
import { DeleteMap } from "./DeleteMap";
import { DemoMap } from "./DemoMap";
import { ExportGuide } from "./ExportGuide";
import { Footer } from "./Footer";
import { SavedMap, WithFriends } from "./HeroActions";
import { HeroName } from "./HeroName";
import { Sign } from "./Sign";
import type { PlatformId } from "./phone/script";
import styles from "./Landing.module.css";

type Status =
  | { step: "idle" }
  | { step: "reading" | "drawing"; slow: boolean }
  | { step: "failed"; message: string };

export function Landing({ stars, phone }: {
  stars: Promise<number | null>;
  /** The visitor's own, if they're on one. */
  phone: PlatformId;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [status, setStatus] = useState<Status>({ step: "idle" });
  const [dragging, setDragging] = useState(false);
  const [saved, setSaved] = useState<{ replay: Replay; expires: number } | null>(null);
  const [hasPair, setHasPair] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    wakeServer();
    void loadReplay().then((replay) => setSaved(replay && { replay, expires: replayExpiry()! }));
    // Opening it deletes it if it has expired, even if nobody goes back to it.
    void loadPair().then((pair) => setHasPair(pair !== null));
  }, []);

  const upload = useCallback(
    async (files: File[]) => {
      if (!files.length || busy.current) return;
      busy.current = true;
      const slow = setTimeout(
        () => setStatus((s) => (s.step === "drawing" ? { ...s, slow: true } : s)),
        8000,
      );
      try {
        const replay = await createReplay(files, (step) => setStatus({ step, slow: false }));
        await saveReplay(replay);
        router.push("/map");
      } catch (e) {
        const message = e instanceof UploadError ? e.message : "Something went wrong reading this file. Try again.";
        setStatus({ step: "failed", message });
      } finally {
        clearTimeout(slow);
        busy.current = false;
      }
    },
    [router],
  );

  // The whole page takes a dropped file, so there's no small target to hit.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => {
      if (hasFiles(e) && ++depth === 1) setDragging(true);
    };
    const leave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) {
        depth = 0;
        setDragging(false);
      }
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      void upload([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [upload]);

  const working = status.step === "reading" || status.step === "drawing";

  return (
    <>
      <main>
        <section className={styles.hero}>
          <DemoMap panel={panel} />
          <div ref={panel} className={styles.panel}>
            <HeroName />
            {saved && !working && <SavedMap {...saved} onDelete={() => setDeleting(true)} />}
            <Sign className={styles.sign}>
              <h1>See your year on a map</h1>
              <p>Upload your Google Maps Timeline and watch everywhere you’ve been draw itself.</p>
              <input
                ref={input}
                type="file"
                accept=".json,application/json"
                multiple
                hidden
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = "";
                  void upload(files);
                }}
              />
              <div aria-live="polite">
                {working ? (
                  <div className={styles.working}>
                    <div className={styles.road} aria-hidden />
                    <p>{status.step === "reading" ? "Reading your file" : "Drawing your map"}</p>
                    {status.slow && (
                      <p className={styles.small}>
                        The server naps when nobody’s around. Waking it can take a minute.
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    <button className={styles.choose} onClick={() => input.current?.click()}>
                      Choose Timeline file
                    </button>
                    <p className={styles.small}>
                      <span>Or drop it anywhere on this page. </span>
                      <a href="#export">Where do I get the file?</a>
                    </p>
                  </>
                )}
              </div>
            </Sign>
            {status.step === "failed" && (
              <Sign tone="warning" className={styles.warning} role="alert">
                <p>{status.message}</p>
              </Sign>
            )}
            <WithFriends hasPair={hasPair} />
            <p className={styles.caption}>
              The map behind this is a made-up year in Lisbon.{" "}
              <Link href="/map?sample">Explore the sample</Link>
            </p>
          </div>
          {dragging && (
            <div className={styles.drop}>
              <Sign className={styles.dropSign}>Drop your Timeline file</Sign>
            </div>
          )}
        </section>

        <section id="export" className={styles.guide}>
          <h2>Get your Timeline file</h2>
          <p className={styles.lead}>
            Google keeps your Timeline on your phone, so that’s where you export it. Timeline has to have been
            switched on; it can’t show days it didn’t record.
          </p>
          <ExportGuide phone={phone} />
          <p className={styles.note}>
            Have an old Google Takeout? Select all the monthly files in Semantic Location History at once.
          </p>

          <h2>What happens to your file</h2>
          <ul className={styles.privacy}>
            <li>
              <strong>Most of it never leaves your device.</strong> Your browser first strips out Wi-Fi scans,
              sensor readings and Google’s guesses about your habits.
            </li>
            <li>
              <strong>Your file isn’t stored on the server.</strong> Your visits, trips and routes are sent over an
              encrypted connection, turned into a map in memory, then dropped.
            </li>
            <li>
              <strong>The finished map stays in this browser.</strong> There’s no account, and nobody else can
              open it unless you add it to a room. You can delete it at any time. After {KEEP_DAYS} days it expires, and is
              deleted the next time you open this site.
            </li>
            <li>
              <strong>Rooms are the one exception.</strong> If you add your map to a room, your browser encrypts
              it and the server keeps it for up to 7 days. The key is only in the room’s link, so the server
              can’t read what it’s keeping, but anyone with the link can. You can take your map out at any time.
            </li>
            <li>
              <strong>Map tiles come from OpenFreeMap.</strong> Like any online map, it can tell which areas
              you’re looking at, but not whose trips they are.
            </li>
          </ul>
        </section>
      </main>
      <Footer stars={stars} />
      {deleting && (
        <DeleteMap
          remove={deleteReplay}
          onDeleted={() => {
            setSaved(null);
            setDeleting(false);
          }}
          onClose={() => setDeleting(false)}
        >
          To see it again, you’d have to upload your Timeline file again.
        </DeleteMap>
      )}
    </>
  );
}
