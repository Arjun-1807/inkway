import { afterEach, expect, it, vi } from "vitest";
import { countStars } from "./stars";

afterEach(() => vi.unstubAllGlobals());

const answer = (fetch: () => Promise<Response>) => {
  const mock = vi.fn(fetch);
  vi.stubGlobal("fetch", mock);
  return mock;
};

it("reads the repo's stars", async () => {
  const mock = answer(async () => Response.json({ stargazers_count: 42 }));
  expect(await countStars()).toBe(42);
  expect(mock.mock.calls[0]).toEqual(["https://api.github.com/repos/Arjun-1807/timeline", expect.anything()]);
});

it.each([
  ["refuses", async () => Response.json({ message: "rate limit" }, { status: 403 })],
  ["changes its answer", async () => Response.json({})],
  ["can't be reached", async () => Promise.reject(new Error("offline"))],
])("has no count when GitHub %s", async (_, fetch) => {
  answer(fetch);
  expect(await countStars()).toBeNull();
});
