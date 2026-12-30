import { describe, it, expect } from "vitest";
import path from "node:path";
import os from "node:os";
import { resolveDirectory, mergeTemplates } from "../src/utils.js";

describe("resolveDirectory", () => {
  it("resolves relative and absolute directories", () => {
    expect(resolveDirectory(".")).toBe(path.resolve("."));
    expect(resolveDirectory(os.tmpdir())).toBe(path.resolve(os.tmpdir()));
  });

  it("distinguishes missing paths and regular files", () => {
    expect(() => resolveDirectory("missing-directory-abc123")).toThrow(
      "Directory does not exist",
    );
    expect(() => resolveDirectory("package.json")).toThrow("Not a directory");
  });
});

describe("mergeTemplates", () => {
  const node = { name: "Node", content: "node_modules/\r\n\r\n" };
  it("names a single section and ends with one newline", () => {
    expect(mergeTemplates([node])).toBe("# ===== Node =====\nnode_modules/\n");
  });

  it("preserves patterns, namespaces and order", () => {
    const editor = { name: "Global/Editor", content: "  spaces\nignore\\ " };
    expect(mergeTemplates([node, editor])).toBe(
      "# ===== Node =====\nnode_modules/\n\n# ===== Global/Editor =====\n  spaces\nignore\\ \n",
    );
  });

  it("renders an empty list as an empty string", () => {
    expect(mergeTemplates([])).toBe("");
  });
});
