import { prepare, PrepareError } from "./prepare";

export type PrepareResult = { body: Blob } | { error: string };

async function run(files: File[]): Promise<PrepareResult> {
  const parsed: unknown[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = await file.text();
    } catch {
      return { error: `Your browser couldn't read ${file.name}. It may be too large to open here.` };
    }
    try {
      parsed.push(JSON.parse(text));
    } catch {
      return { error: `${file.name} isn't valid JSON. The export may not have finished. Export it again.` };
    }
  }
  try {
    const json = new Blob([JSON.stringify(prepare(parsed))]);
    const zipped = json.stream().pipeThrough(new CompressionStream("gzip"));
    return { body: await new Response(zipped).blob() };
  } catch (e) {
    if (e instanceof PrepareError) return { error: e.message };
    return { error: "This export is too large for your browser to prepare. Try again on a computer." };
  }
}

self.onmessage = async (e: MessageEvent<File[]>) => self.postMessage(await run(e.data));
