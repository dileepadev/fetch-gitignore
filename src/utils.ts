import path from "node:path";
import fs from "node:fs";

export function resolveDirectory(dir: string): string {
  const resolved = path.resolve(dir);
  const stats = fs.statSync(resolved, { throwIfNoEntry: false });
  if (!stats) throw new Error(`Directory does not exist: ${resolved}`);
  if (!stats.isDirectory()) throw new Error(`Not a directory: ${resolved}`);
  return resolved;
}

export function mergeTemplates(
  sections: { name: string; content: string }[],
): string {
  return sections
    .map(({ name, content }) => {
      // Preserve leading spaces and escaped trailing spaces in Git patterns.
      const rules = content.replace(/[\r\n]+$/, "");
      return `# ===== ${name} =====\n${rules}\n`;
    })
    .join("\n");
}
