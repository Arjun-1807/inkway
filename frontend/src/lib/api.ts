import type { Replay } from "@/replay/types";
import { API_URL } from "./config";
import type { PrepareResult } from "./prepare.worker";

/** The message is for the visitor. */
export class UploadError extends Error {
  constructor(message: string, readonly code: string | null = null) {
    super(message);
  }
}

/** Ask the API for something, or throw an UploadError that says what went wrong. */
export async function call(
  path: string,
  init?: RequestInit,
  otherwise = "The server couldn't do that. Try again in a minute.",
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new UploadError("Can't reach the server. Check your connection, then try again.", "offline");
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    throw new UploadError(problem?.error?.message ?? otherwise, problem?.error?.code);
  }
  return response;
}

/** Free hosts put an idle server to sleep, so start waking it while people read the page. */
export function wakeServer(): void {
  fetch(`${API_URL}/healthz`).catch(() => {});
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
  const response = await call(
    "/api/v1/replays",
    { method: "POST", headers: { "Content-Type": "application/json", "Content-Encoding": "gzip" }, body },
    "The server couldn't draw this file. Try again in a minute.",
  );
  return response.json();
}
