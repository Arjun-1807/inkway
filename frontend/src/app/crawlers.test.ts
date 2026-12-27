import { afterEach, expect, it, vi } from "vitest";
import { config } from "@/proxy";
import { GET } from "./llms.txt/route";
import robots from "./robots";
import sitemap from "./sitemap";

afterEach(() => vi.unstubAllEnvs());

it("uses the production address on Vercel, unless another is set", () => {
  vi.stubEnv("SITE_URL", "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "inkway.example");
  expect(robots().sitemap).toBe("https://inkway.example/sitemap.xml");
  expect(sitemap()).toEqual([{ url: "https://inkway.example/" }]);
  vi.stubEnv("SITE_URL", "https://other.example/");
  expect(sitemap()).toEqual([{ url: "https://other.example/" }]);
});

it("gives assistants working links and the written export steps", async () => {
  vi.stubEnv("SITE_URL", "https://inkway.example");
  const text = await GET().text();
  expect(text).toMatch(/^# Inkway\n\n> /);
  expect(text).toContain("(https://inkway.example/map?sample)");
  expect(text).toContain("3. Tap Export Timeline data and save the file.");
  expect(text).not.toMatch(/undefined|localhost/);
});

it("serves them without going through the proxy", () => {
  const matched = (path: string) => new RegExp(`^${config.matcher}$`).test(path);
  expect(["/robots.txt", "/sitemap.xml", "/llms.txt"].filter(matched)).toEqual([]);
  expect(["/", "/map"].filter(matched)).toEqual(["/", "/map"]);
});
