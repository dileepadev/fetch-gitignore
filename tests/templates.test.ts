import { afterEach, beforeEach, it, expect, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { saveToCache } from "../src/cache.js";
import {
  catalog,
  loadTemplates,
  resolveName,
  resolveTemplates,
  searchTemplates,
} from "../src/templates.js";

let home: string;
const request = vi.fn(async (url: string) => {
  if (url.endsWith(".gitignore")) return new Response("rules");
  const name = url.endsWith("/Global") ? "macOS" : "Node";
  return Response.json([{ name: name + ".gitignore" }]);
});

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), "fg-templates-"));
  vi.spyOn(os, "homedir").mockReturnValue(home);
  vi.stubEnv("FETCH_GITIGNORE_CACHE_TTL", "86400");
  vi.stubGlobal("fetch", request);
  request.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fs.rmSync(home, { recursive: true, force: true });
});

it("prefers exact names and requires explicit selection for ambiguous matches", () => {
  const names = ["Java", "JAVA", "Global/macOS", "Python"];
  expect(resolveName("Java", names)).toBe("Java");
  expect(() => resolveName("java", names)).toThrow("Java, JAVA");
  expect(() => resolveName("Pythn", names)).toThrow("Did you mean Python?");
  expect(() => resolveName("macOS", names)).toThrow("Global/macOS");
  expect(() => resolveName("zzzzzzzzzzzzzzzz", names)).toThrow(
    /^Template ".+" not found\.$/,
  );
  expect(searchTemplates(names, "AV")).toEqual(["Java", "JAVA"]);
  expect(() => searchTemplates(names, " ")).toThrow("Enter a search term");
});

it.each(["{", "{}", "[]", '["../outside"]'])(
  "refreshes an invalid catalog %s",
  async (value) => {
    saveToCache("catalog-v2", value, "json");
    expect(await catalog(true)).toEqual(["Global/macOS", "Node"]);
    expect(request).toHaveBeenCalledTimes(2);
  },
);

it("reuses the catalog and canonical keys across commands and refreshes on demand", async () => {
  const names = await resolveTemplates(["NODE", "global/MacOS"], true);
  expect(names).toEqual(["Node", "Global/macOS"]);
  const sections = await loadTemplates(names, true);
  expect(request).toHaveBeenCalledTimes(4);
  expect(
    await loadTemplates(
      await resolveTemplates(["node", "GLOBAL/MACOS"], true),
      true,
    ),
  ).toEqual(sections);
  expect(request).toHaveBeenCalledTimes(4);
  await loadTemplates(await resolveTemplates(["Node"], false), false);
  expect(request).toHaveBeenCalledTimes(7);
});

it("supports canonical entries cached before the catalog was introduced", async () => {
  saveToCache("C++", "rules");
  saveToCache("Global/macOS", "global rules");
  expect(await resolveTemplates(["c++", "GLOBAL/MACOS"], true)).toEqual([
    "C++",
    "Global/macOS",
  ]);
  expect(request).not.toHaveBeenCalled();
});

it("uses the old root catalog offline and upgrades it on reconnection", async () => {
  saveToCache("templates-list", '["Node"]', "json");
  saveToCache("Node", "cached rules");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  expect(await catalog(true)).toEqual(["Node"]);
  const names = await resolveTemplates(["node"], true);
  expect(await loadTemplates(names, true)).toEqual([
    { name: "Node", content: "cached rules" },
  ]);
  await expect(catalog(false)).rejects.toThrow("offline");
  vi.stubGlobal("fetch", request);
  expect(await catalog(true)).toEqual(["Global/macOS", "Node"]);
});
