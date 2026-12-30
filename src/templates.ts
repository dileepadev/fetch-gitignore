import { cachedTemplateNames, getFromCache, saveToCache } from "./cache.js";
import {
  fetchTemplate,
  isTemplateName,
  listTemplates,
  NetworkError,
} from "./fetcher.js";

const catalogKey = "catalog-v2";

function cachedCatalog(key: string): string[] | null {
  const raw = getFromCache(key, "json");
  if (!raw) return null;
  try {
    const names: unknown = JSON.parse(raw);
    if (Array.isArray(names) && names.length && names.every(isTemplateName)) {
      return [...new Set(names)].sort();
    }
  } catch {
    // Rebuild an unreadable catalog on the next request.
  }
  return null;
}

export async function catalog(
  cache: boolean,
  inputs: string[] = [],
): Promise<string[]> {
  const cached = cache && cachedCatalog(catalogKey);
  if (cached) return cached;
  // Older versions could cache individual templates without ever running list.
  if (cache && inputs.length) {
    const available = cachedTemplateNames().filter(isTemplateName);
    const allCached = inputs.every((input) =>
      available.some(
        (name) =>
          name.toLowerCase() === input.toLowerCase() && getFromCache(name),
      ),
    );
    if (allCached) return available;
  }
  let names: string[];
  try {
    names = await listTemplates();
  } catch (error) {
    // v1.0 lists contain only root templates. Prefer a complete catalog online.
    const legacy =
      cache && error instanceof NetworkError && cachedCatalog("templates-list");
    if (legacy) return legacy;
    throw error;
  }
  saveToCache(catalogKey, JSON.stringify(names), "json");
  return names;
}

export function searchTemplates(names: string[], query: string): string[] {
  const term = query.trim().toLowerCase();
  if (!term) throw new Error("Enter a search term.");
  return names.filter((name) => name.toLowerCase().includes(term));
}

// Levenshtein distance with one row of storage for the short catalog name.
function distance(input: string, name: string): number {
  const row = Array.from({ length: name.length + 1 }, (_, i) => i);
  for (let i = 0; i < input.length; i++) {
    let diagonal = row[0];
    row[0] = i + 1;
    for (let j = 1; j <= name.length; j++) {
      const previous = row[j];
      row[j] =
        input[i] === name[j - 1]
          ? diagonal
          : 1 + Math.min(diagonal, previous, row[j - 1]);
      diagonal = previous;
    }
  }
  return row[name.length];
}

export function resolveName(input: string, names: string[]): string {
  if (names.includes(input)) return input;
  const term = input.toLowerCase();
  const matches = names.filter((name) => name.toLowerCase() === term);
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new Error(
      `Ambiguous template "${input}". Choose one of: ${matches.join(", ")}.`,
    );
  }

  const limit = Math.min(3, Math.ceil(term.length / 3));
  const suggestions = names
    .map((name) => {
      const candidate = name.toLowerCase();
      const key = term.includes("/")
        ? candidate
        : candidate.replace(/^global\//, "");
      const score =
        Math.abs(key.length - term.length) > limit
          ? Infinity
          : distance(term, key);
      return { name, score };
    })
    .filter((match) => match.score <= limit)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((match) => match.name);
  const hint = suggestions.length
    ? ` Did you mean ${suggestions.join(", ")}?`
    : "";
  throw new Error(`Template "${input}" not found.${hint}`);
}

export async function resolveTemplates(
  inputs: string[],
  cache: boolean,
): Promise<string[]> {
  const names = await catalog(cache, inputs);
  return inputs.map((input) => resolveName(input, names));
}

export async function loadTemplates(names: string[], cache: boolean) {
  const sections = [];
  for (const name of names) {
    let content = cache ? getFromCache(name) : null;
    if (!content) {
      content = await fetchTemplate(name);
      saveToCache(name, content);
    }
    sections.push({ name, content });
  }
  return sections;
}
