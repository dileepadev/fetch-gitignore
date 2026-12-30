import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const catalogFiles = new Set(["templates-list.json", "catalog-v2.json"]);

function cacheDirectory(): string {
  return path.join(os.homedir(), ".fetch-gitignore-cache");
}

function getCacheTTL(): number {
  const raw = process.env.FETCH_GITIGNORE_CACHE_TTL?.trim();
  const seconds = raw ? Number(raw) : NaN;
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.floor(seconds)
    : DEFAULT_TTL_SECONDS;
}

// Keep legacy root filenames and encode the Global namespace in one path segment.
function cachePath(name: string, extension: string): string {
  const key = encodeURIComponent(name).replaceAll("%2B", "+");
  return path.join(cacheDirectory(), `${key}.${extension}`);
}

export function saveToCache(
  name: string,
  content: string,
  extension: "gitignore" | "json" = "gitignore",
): void {
  if (getCacheTTL() === 0) return;
  const file = cachePath(name, extension);
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    fs.mkdirSync(cacheDirectory(), { recursive: true });
    if (!fs.lstatSync(cacheDirectory()).isDirectory()) return;
    fs.writeFileSync(temporary, content, { flag: "wx" });
    fs.renameSync(temporary, file);
  } catch {
    // A read-only or full cache must not prevent generating a project file.
    try {
      fs.rmSync(temporary, { force: true });
    } catch {
      // Best effort cleanup.
    }
  }
}

export function getFromCache(
  name: string,
  extension: "gitignore" | "json" = "gitignore",
): string | null {
  const ttl = getCacheTTL();
  if (ttl === 0) return null;
  const file = cachePath(name, extension);
  try {
    if (!fs.lstatSync(cacheDirectory()).isDirectory()) return null;
    const stats = fs.lstatSync(file);
    if (!stats.isFile() || Date.now() - stats.mtimeMs >= ttl * 1000)
      return null;
    return fs.readFileSync(file, "utf8") || null;
  } catch {
    return null;
  }
}

function cacheEntries(): string[] {
  const dir = cacheDirectory();
  const stats = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!stats) return [];
  if (!stats.isDirectory()) throw new Error(`Invalid cache directory: ${dir}`);
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        (catalogFiles.has(entry.name) || /^.+\.gitignore$/.test(entry.name)),
    )
    .map((entry) => path.join(dir, entry.name));
}

// Directory entries preserve the canonical spelling on case-insensitive filesystems.
export function cachedTemplateNames(): string[] {
  if (getCacheTTL() === 0) return [];
  let entries: string[];
  try {
    entries = cacheEntries();
  } catch {
    return [];
  }
  const names: string[] = [];
  for (const file of entries) {
    if (!file.endsWith(".gitignore")) continue;
    try {
      names.push(decodeURIComponent(path.basename(file, ".gitignore")));
    } catch {
      // Ignore files with invalid percent encoding.
    }
  }
  return names;
}

export function cacheInfo() {
  const files = cacheEntries();
  return {
    directory: cacheDirectory(),
    ttl: getCacheTTL(),
    count: files.length,
    bytes: files.reduce((sum, file) => sum + fs.statSync(file).size, 0),
  };
}

export function clearCache(): number {
  const files = cacheEntries();
  for (const file of files) fs.rmSync(file, { force: true });
  return files.length;
}
