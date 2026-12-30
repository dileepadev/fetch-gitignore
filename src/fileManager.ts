import fs from "node:fs";
import path from "node:path";

type WriteOptions = {
  append?: boolean;
  force?: boolean;
};

export function planWrite(dir: string, options: WriteOptions) {
  const file = path.join(dir, ".gitignore");
  if (options.append && options.force) {
    throw new Error("Choose either --append or --force.");
  }
  const stats = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stats) return { file, action: "create" };
  if (!stats.isFile()) throw new Error(`Expected a regular file: ${file}`);
  if (options.append) return { file, action: "append" };
  if (options.force) return { file, action: "replace" };
  throw new Error(
    `Conflict: .gitignore already exists at ${file}. Use --append or --force.`,
  );
}

export function writeGitignore(
  content: string,
  dir: string,
  options: WriteOptions = {},
): void {
  const { file, action } = planWrite(dir, options);
  if (action === "append") {
    fs.appendFileSync(file, `\n${content}`);
  } else {
    fs.writeFileSync(file, content, { flag: action === "create" ? "wx" : "w" });
  }
}
