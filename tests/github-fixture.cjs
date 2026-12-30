// Preload in CLI subprocesses so the compiled package runs without the network.
const os = require("node:os");
os.homedir = () => process.cwd();

const files = {
  Node: "node_modules/\n",
  Python: "*.pyc\n",
  "Global/macOS": ".DS_Store\n",
  "Global/VisualStudioCode": ".vscode/\n",
};

globalThis.fetch = async (url) => {
  if (process.env.FIXTURE_OFFLINE) throw new Error("offline");
  const base = "https://api.github.com/repos/github/gitignore/contents";
  if (url === base || url === base + "/Global") {
    const global = url !== base;
    const names = Object.keys(files).filter(
      (name) => name.startsWith("Global/") === global,
    );
    return new Response(
      JSON.stringify(
        names.map((name) => ({
          name: name.replace(/^Global\//, "") + ".gitignore",
        })),
      ),
    );
  }
  const root = "https://raw.githubusercontent.com/github/gitignore/main/";
  if (!url.startsWith(root)) throw new Error("Unexpected URL: " + url);
  const key = url.slice(root.length).replace(/\.gitignore$/, "");
  if (process.env.FIXTURE_FAILURE === key)
    return new Response("", { status: 503 });
  return files[key]
    ? new Response(files[key])
    : new Response("", { status: 404 });
};
