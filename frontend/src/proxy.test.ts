import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "./proxy";

const policy = () => proxy(new NextRequest("http://localhost:3000/")).headers.get("Content-Security-Policy") ?? "";
const rule = (name: string) => policy().split("; ").find((r) => r.startsWith(`${name} `));

it("only runs scripts that carry this request's nonce", () => {
  expect(rule("script-src")).toMatch(/'nonce-[\w+/=]{20,}'/);
  expect(rule("script-src")).not.toContain("unsafe");
  expect(rule("script-src")).not.toBe(rule("script-src"));
});

it("only sends data to the API and the map tiles", () => {
  expect(rule("connect-src")).toBe("connect-src 'self' http://localhost:8008/ https://tiles.openfreemap.org/");
});
