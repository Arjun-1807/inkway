import { REPO_URL } from "./brand";

const API = REPO_URL.replace("github.com", "api.github.com/repos");
const TEN_MINUTES = 600;

/**
 * Stars on GitHub, or null if it can't say. Asked from the server, so visitors never contact GitHub
 * and everyone shares one answer: GitHub allows 60 of these an hour.
 */
export async function countStars(): Promise<number | null> {
  try {
    const response = await fetch(API, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: TEN_MINUTES },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const { stargazers_count: stars } = await response.json();
    return typeof stars === "number" ? stars : null;
  } catch {
    return null;
  }
}
