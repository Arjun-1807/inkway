import type { Replay } from "@/replay/types";
import type { PrepareResult } from "./prepare.worker";

const API = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8008").replace(/\/$/, "");

export class UploadError extends Error {}

/** Free hosts put an idle server to sleep, so start waking it while people read the page. */
export function wakeServer(): void {
  fetch(`${API}/healthz`).catch(() => {});
}

function prepareInWorker(files: File[]): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./prepare.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<PrepareResult>) => {
      worker.terminate();
      if ("error" in data) reject(new UploadError(data.error));
      else resolve(data.body);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new UploadError("Your browser ran out of memory reading this file. Try again on a computer."));
    };
    worker.postMessage(files);
  });
}

export async function createReplay(files: File[], onStage: (s: "reading" | "drawing") => void): Promise<Replay> {
  onStage("reading");
  const body = await prepareInWorker(files);
  onStage("drawing");
  let response: Response;
  try {
    response = await fetch(`${API}/api/v1/replays`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" },
      body,
    });
  } catch {
    throw new UploadError("Can't reach the server. Check your connection, then try again.");
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new UploadError(problem?.error?.message ?? "The server couldn't draw this file. Try again in a minute.");
  }
  return response.json();
}
