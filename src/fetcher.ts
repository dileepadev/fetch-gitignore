const RAW_BASE = "https://raw.githubusercontent.com/github/gitignore/main";
const API_BASE = "https://api.github.com/repos/github/gitignore/contents";

export class NetworkError extends Error {}

async function request(url: string, name?: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new NetworkError(`Network error contacting GitHub: ${reason}`);
  }
  if (response.ok) return response;

  const { status, headers } = response;
  const remaining = headers.get("x-ratelimit-remaining");
  const retry = headers.get("retry-after");
  const reset = headers.get("x-ratelimit-reset");
  const limited = remaining === "0" || retry || (!remaining && reset);
  if (status === 429 || (status === 403 && limited)) {
    const seconds = retry ? Number(retry) : Number(reset) - Date.now() / 1000;
    const hint =
      Number.isFinite(seconds) && seconds > 0
        ? ` Try again in ${Math.ceil(seconds / 60)} minute(s).`
        : "";
    throw new Error(`GitHub API rate limit exceeded.${hint}`);
  }
  if (status === 401 || status === 403) {
    throw new Error(`GitHub denied access (HTTP ${status}).`);
  }
  if (status === 404 && name) throw new Error(`Template "${name}" not found.`);
  throw new Error(`GitHub request failed (HTTP ${status}).`);
}

export function isTemplateName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    /^(Global\/)?[a-zA-Z0-9][a-zA-Z0-9+. _-]*$/.test(name)
  );
}

export async function fetchTemplate(name: string): Promise<string> {
  if (!isTemplateName(name)) throw new Error(`Invalid template name: ${name}`);
  const encoded = name.split("/").map(encodeURIComponent).join("/");
  const response = await request(`${RAW_BASE}/${encoded}.gitignore`, name);
  const content = await response.text();
  if (!content.trim()) throw new Error(`Empty template: ${name}`);
  return content;
}

async function listDirectory(directory: "" | "Global"): Promise<string[]> {
  const url = directory ? `${API_BASE}/${directory}` : API_BASE;
  const data: unknown = await (await request(url)).json();
  if (!Array.isArray(data))
    throw new Error("Unexpected response format from GitHub API.");
  const names: string[] = [];
  for (const item of data) {
    if (typeof item?.name !== "string" || !item.name.endsWith(".gitignore"))
      continue;
    const name = item.name.slice(0, -".gitignore".length);
    if (isTemplateName(name) && !name.includes("/")) {
      names.push(directory ? `${directory}/${name}` : name);
    }
  }
  return names;
}

export async function listTemplates(): Promise<string[]> {
  const [root, global] = await Promise.all([
    listDirectory(""),
    listDirectory("Global"),
  ]);
  return [...new Set([...root, ...global])].sort();
}
