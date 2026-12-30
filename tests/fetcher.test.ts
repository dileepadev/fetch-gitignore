import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTemplate, listTemplates } from "../src/fetcher.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockResponse(status: number, headers: Record<string, string> = {}) {
  vi.stubGlobal("fetch", async () => new Response("", { status, headers }));
}

describe("fetchTemplate", () => {
  it.each(["Node", "Global/macOS", "C++"])(
    "fetches %s from the correct path",
    async (name) => {
      const request = vi.fn().mockResolvedValue(new Response("*.log\n"));
      vi.stubGlobal("fetch", request);
      expect(await fetchTemplate(name)).toBe("*.log\n");
      expect(request.mock.calls[0][0]).toBe(
        `https://raw.githubusercontent.com/github/gitignore/main/${name.replaceAll("+", "%2B")}.gitignore`,
      );
    },
  );

  it.each([
    [404, 'Template "Node" not found.'],
    [403, "denied access"],
    [401, "denied access"],
    [500, "HTTP 500"],
    [429, "rate limit exceeded"],
    [200, "Empty template"],
  ] as const)("handles HTTP %i", async (status, message) => {
    mockResponse(status);
    await expect(fetchTemplate("Node")).rejects.toThrow(message);
  });

  it("distinguishes permission errors from rate limits with quota remaining", async () => {
    mockResponse(403, {
      "x-ratelimit-remaining": "12",
      "x-ratelimit-reset": "1234",
    });
    await expect(fetchTemplate("Node")).rejects.toThrow("denied access");
  });

  it("reports a valid reset time or Retry-After", async () => {
    const reset = String(Math.ceil(Date.now() / 1000) + 90);
    mockResponse(403, {
      "x-ratelimit-reset": reset,
      "x-ratelimit-remaining": "0",
    });
    await expect(fetchTemplate("Node")).rejects.toThrow("in 2 minute");
    mockResponse(429, { "retry-after": "30" });
    await expect(fetchTemplate("Node")).rejects.toThrow("in 1 minute");
  });

  it.each(["invalid", "0", "100"])(
    "omits unusable retry timing %s",
    async (reset) => {
      mockResponse(429, { "x-ratelimit-reset": reset });
      await expect(fetchTemplate("Node")).rejects.toThrow(
        /^GitHub API rate limit exceeded\.$/,
      );
    },
  );

  it("reports network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(fetchTemplate("Node")).rejects.toThrow(
      "Network error contacting GitHub: offline",
    );
  });

  it("rejects path segments outside the catalog", async () => {
    await expect(fetchTemplate("../Node")).rejects.toThrow(
      "Invalid template name",
    );
  });
});

describe("listTemplates", () => {
  it("combines sorted root and Global file names and skips duplicates and invalid entries", async () => {
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(
        url.endsWith("/Global")
          ? [{ name: "macOS.gitignore" }, { name: "Node.gitignore" }]
          : [
              { name: "Node.gitignore" },
              { name: "Node.gitignore" },
              { name: "C++.gitignore" },
              { name: "README.md" },
              { name: "../x.gitignore" },
              { name: "Global" },
              null,
            ],
      ),
    );
    expect(await listTemplates()).toEqual([
      "C++",
      "Global/Node",
      "Global/macOS",
      "Node",
    ]);
  });

  it("reports malformed responses", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}));
    await expect(listTemplates()).rejects.toThrow("Unexpected response format");
  });

  it("propagates catalog request failures", async () => {
    mockResponse(503);
    await expect(listTemplates()).rejects.toThrow("HTTP 503");
  });
});
