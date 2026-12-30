import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";

const cli = path.resolve("dist/bin/index.js");
const fixture = path.resolve("tests/github-fixture.cjs");
let dir: string;
let file: string;

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "fg-cli-")));
  file = path.join(dir, ".gitignore");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

function run(args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(
    process.execPath,
    ["--require", fixture, cli, ...args],
    {
      cwd: dir,
      encoding: "utf8",
      timeout: 10000,
      env: {
        ...process.env,
        FORCE_COLOR: "0",
        FETCH_GITIGNORE_CACHE_TTL: "86400",
        ...env,
      },
    },
  );
  if (result.error) throw result.error;
  return result;
}

const offline = { FIXTURE_OFFLINE: "1" };
const node = "# ===== Node =====\nnode_modules/\n";
const mixed = node + "\n# ===== Global/macOS =====\n.DS_Store\n";

describe("compiled CLI", () => {
  it("reports the package version and command help", () => {
    const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
    expect(run(["--version"]).stdout.trim()).toBe(version);
    const help = run(["--help"]).stdout;
    for (const cmd of ["list", "add", "preview", "search", "cache"])
      expect(help).toContain(cmd);
    for (const cmd of ["add", "list", "search", "preview"]) {
      const result = run([cmd, "--help"]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain("--no-cache");
    }
  });

  it("lists, filters and searches offline, distinguishing an empty result from failure", () => {
    expect(run(["list"]).stdout).toContain("Total templates: 4");
    expect(run(["search", "vIS"], offline).stdout).toBe(
      "Global/VisualStudioCode\n",
    );
    const empty = run(["search", "not-found"], offline);
    expect(empty.status).toBe(0);
    expect(empty.stdout).toBe("");
    expect(empty.stderr).toContain("No matching templates");
    const failed = run(["list", "--no-cache"], offline);
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("offline");
  });

  it("renders identical preview, stdout and file content across cache hits", () => {
    const preview = run(["preview", "node", "GLOBAL/macos"]);
    expect(preview.stdout).toBe(mixed);
    expect(fs.existsSync(file)).toBe(false);
    expect(
      run(["add", "NODE", "Global/macOS", "--stdout"], offline).stdout,
    ).toBe(mixed);
    expect(fs.existsSync(file)).toBe(false);
    expect(run(["add", "Node", "Global/macOS"], offline).status).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe(mixed);
    expect(run(["preview", "Node"]).stdout).toBe(node);
    expect(run(["add", "Node", "--stdout"]).stdout).toBe(node);
    expect(fs.readFileSync(file, "utf8")).toBe(mixed);
  });

  it("checks create, conflict, append and replace in dry runs and actual writes", () => {
    expect(run(["add", "node", "--dry-run"]).stdout).toContain(
      `Would create ${file} using Node`,
    );
    expect(fs.existsSync(file)).toBe(false);
    fs.writeFileSync(file, "existing");
    for (const args of [[], ["--dry-run"]]) {
      const conflict = run(["add", "Node", ...args]);
      expect(conflict.status).toBe(1);
      expect(conflict.stderr).toContain("Conflict");
    }
    expect(run(["add", "Node", "--dry-run", "-a"]).stdout).toContain(
      "Would append",
    );
    expect(run(["add", "Node", "--dry-run", "-f"]).stdout).toContain(
      "Would replace",
    );
    expect(fs.readFileSync(file, "utf8")).toBe("existing");
    expect(run(["add", "Node", "-a"]).status).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe("existing\n" + node);
    expect(run(["add", "Node", "-f"]).status).toBe(0);
    expect(fs.readFileSync(file, "utf8")).toBe(node);
  });

  it("validates flags and destinations before network access", () => {
    fs.writeFileSync(file, "original");
    for (const flags of [
      ["-f", "-a"],
      ["--stdout", "-a"],
      ["--stdout", "-f"],
      ["--stdout", "--dry-run"],
      ["--stdout", "-d", "."],
    ]) {
      const result = run(["add", "Node", ...flags], offline);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("cannot be used");
    }
    const missing = run(["add", "Node", "-d", "missing"], offline);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain("Directory does not exist");
    expect(run(["add", "Node", "-d", file], offline).stderr).toContain(
      "Not a directory",
    );
    expect(fs.readFileSync(file, "utf8")).toBe("original");
  });

  it("reports typos and fetch failures without partial output or file changes", () => {
    fs.writeFileSync(file, "keep");
    expect(run(["add", "Pythn", "-f"]).stderr).toContain(
      "Did you mean Python?",
    );
    for (const args of [["preview"], ["add", "--stdout"], ["add", "-f"]]) {
      const result = run([...args, "Node", "Python"], {
        FIXTURE_FAILURE: "Python",
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("HTTP 503");
      expect(result.stdout).toBe("");
    }
    expect(fs.readFileSync(file, "utf8")).toBe("keep");
  });

  it("manages a local cache and respects zero TTL", () => {
    expect(run(["cache", "clear"], offline).stdout).toContain("Cleared 0");
    expect(
      run(["preview", "Node"], { FETCH_GITIGNORE_CACHE_TTL: "0" }).stdout,
    ).toBe(node);
    expect(fs.existsSync(path.join(dir, ".fetch-gitignore-cache"))).toBe(false);
    expect(run(["preview", "Global/macOS", "Node"]).status).toBe(0);
    expect(run(["cache", "info"], offline).stdout).toContain("Entries: 3");
    expect(run(["cache", "clear"], offline).stdout).toContain("Cleared 3");
    expect(run(["cache", "info"], offline).stdout).toContain("Entries: 0");
  });
});
