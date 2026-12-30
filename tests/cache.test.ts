import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  cacheInfo,
  cachedTemplateNames,
  clearCache,
  getFromCache,
  saveToCache,
} from "../src/cache.js";

let home: string;
let dir: string;

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), "fg-cache-"));
  dir = path.join(home, ".fetch-gitignore-cache");
  vi.spyOn(os, "homedir").mockReturnValue(home);
  vi.stubEnv("FETCH_GITIGNORE_CACHE_TTL", "");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(home, { recursive: true, force: true });
});

describe("cache", () => {
  it("skips malformed entries when reconstructing names from disk", () => {
    saveToCache("Global/Node", "global");
    fs.writeFileSync(path.join(dir, "invalid%.gitignore"), "malformed");
    expect(cachedTemplateNames()).toEqual(["Global/Node"]);
    vi.stubEnv("FETCH_GITIGNORE_CACHE_TTL", "0");
    expect(cachedTemplateNames()).toEqual([]);
  });
  it("keeps cache reads, writes and cleanup inside the tool directory", () => {
    const target = path.join(home, "other");
    fs.mkdirSync(target);
    const file = path.join(target, "Node.gitignore");
    fs.writeFileSync(file, "keep");
    fs.symlinkSync(target, dir, "junction");
    saveToCache("Node", "ignored");
    expect(getFromCache("Node")).toBeNull();
    expect(() => clearCache()).toThrow("Invalid cache directory");
    expect(cachedTemplateNames()).toEqual([]);
    expect(fs.readFileSync(file, "utf8")).toBe("keep");
  });

  it("isolates namespaced and root entries and ignores unrelated files", () => {
    expect(clearCache()).toBe(0);
    saveToCache("Node", "root");
    saveToCache("Global/Node", "global");
    saveToCache("templates-list", '["Node"]', "json");
    fs.writeFileSync(path.join(dir, "notes.txt"), "keep");
    fs.writeFileSync(path.join(dir, ".gitignore"), "keep");
    expect(getFromCache("Node")).toBe("root");
    expect(getFromCache("Global/Node")).toBe("global");
    expect(getFromCache("templates-list", "json")).toBe('["Node"]');
    expect(cacheInfo()).toEqual({
      directory: dir,
      count: 3,
      ttl: 86400,
      bytes: 18,
    });
    expect(clearCache()).toBe(3);
    expect(clearCache()).toBe(0);
    expect(fs.readdirSync(dir).sort()).toEqual([".gitignore", "notes.txt"]);
  });

  it("never uses input as a directory path", () => {
    saveToCache("../outside", "content");
    expect(fs.existsSync(path.join(home, "outside.gitignore"))).toBe(false);
    expect(getFromCache("../outside")).toBe("content");
  });

  it("skips both reads and writes when TTL is zero", () => {
    saveToCache("Node", "old");
    vi.stubEnv("FETCH_GITIGNORE_CACHE_TTL", "0");
    saveToCache("Node", "new");
    expect(getFromCache("Node")).toBeNull();
    expect(fs.readFileSync(path.join(dir, "Node.gitignore"), "utf8")).toBe(
      "old",
    );
  });

  it.each(["-100", "notanumber", "   "])(
    "defaults invalid TTL %s to one day",
    (raw) => {
      vi.stubEnv("FETCH_GITIGNORE_CACHE_TTL", raw);
      expect(cacheInfo().ttl).toBe(86400);
    },
  );

  it("honors expiry and refreshes stale entries", () => {
    expect(getFromCache("unknown")).toBeNull();
    saveToCache("Node", "old");
    const past = new Date(Date.now() - 10000);
    fs.utimesSync(path.join(dir, "Node.gitignore"), past, past);
    expect(getFromCache("Node")).toBe("old");
    vi.stubEnv("FETCH_GITIGNORE_CACHE_TTL", "5");
    expect(getFromCache("Node")).toBeNull();
    saveToCache("Node", "new");
    expect(getFromCache("Node")).toBe("new");
  });

  it("tolerates a blocked cache and refuses to clear a non-directory", () => {
    fs.writeFileSync(dir, "keep");
    saveToCache("Node", "ignored");
    expect(getFromCache("Node")).toBeNull();
    expect(() => clearCache()).toThrow("Invalid cache directory");
    expect(fs.readFileSync(dir, "utf8")).toBe("keep");
  });
});
