#!/usr/bin/env node

import { Command, Option } from "commander";
import chalk from "chalk";
import ora from "ora";
import fs from "node:fs";
import { cacheInfo, clearCache } from "../src/cache.js";
import { planWrite, writeGitignore } from "../src/fileManager.js";
import { logSuccess, logError, logInfo } from "../src/logger.js";
import {
  catalog,
  loadTemplates,
  resolveTemplates,
  searchTemplates,
} from "../src/templates.js";
import { resolveDirectory, mergeTemplates } from "../src/utils.js";

const manifest = new URL("../../package.json", import.meta.url);
const packageJson = JSON.parse(fs.readFileSync(manifest, "utf8"));

const program = new Command()
  .name("fetch-gitignore")
  .description(
    "Fetch GitHub .gitignore templates by name, including Global/<name>",
  )
  .version(packageJson.version);

function templateCommand(command: string, description: string) {
  return program
    .command(command)
    .description(description)
    .option("--no-cache", "Bypass cache reads and refresh from GitHub");
}

async function withProgress<T>(
  message: string,
  work: () => Promise<T>,
): Promise<T> {
  const spinner = process.stderr.isTTY ? ora(message).start() : undefined;
  try {
    return await work();
  } finally {
    spinner?.stop();
  }
}

templateCommand("list", "List root and Global templates").action(
  async ({ cache }) => {
    const names = await withProgress("Fetching templates...", () =>
      catalog(cache),
    );
    for (const name of names) console.log(chalk.green(name));
    logSuccess(`Total templates: ${names.length}`);
  },
);

templateCommand(
  "search <query>",
  "Find template names containing a case-insensitive term",
).action(async (query: string, { cache }) => {
  const matches = searchTemplates(await catalog(cache), query);
  for (const name of matches) console.log(name);
  if (!matches.length) console.error("No matching templates.");
});

async function render(inputs: string[], cache: boolean): Promise<string> {
  const names = await resolveTemplates(inputs, cache);
  return mergeTemplates(await loadTemplates(names, cache));
}

templateCommand(
  "preview <templates...>",
  "Print combined rules without writing a project file",
).action(async (inputs: string[], { cache }) => {
  process.stdout.write(await render(inputs, cache));
});

type AddOptions = {
  dir?: string;
  force?: boolean;
  append?: boolean;
  stdout?: boolean;
  dryRun?: boolean;
  cache: boolean;
};

templateCommand("add <templates...>", "Combine templates in the given order")
  .option("-d, --dir <path>", "Target directory (default: current directory)")
  .option("-a, --append", "Append to an existing file")
  .addOption(
    new Option("-f, --force", "Replace an existing file").conflicts("append"),
  )
  .option("--dry-run", "Check the destination and show the planned operation")
  .addOption(
    new Option(
      "--stdout",
      "Print only the generated rules for piping",
    ).conflicts(["append", "force", "dir", "dryRun"]),
  )
  .action(async (inputs: string[], options: AddOptions) => {
    if (options.stdout) {
      process.stdout.write(await render(inputs, options.cache));
      return;
    }
    const dir = resolveDirectory(options.dir ?? process.cwd());
    const plan = planWrite(dir, options);
    if (options.dryRun) {
      const names = await resolveTemplates(inputs, options.cache);
      logInfo(`Would ${plan.action} ${plan.file} using ${names.join(", ")}`);
      return;
    }
    const content = await withProgress("Fetching templates...", () =>
      render(inputs, options.cache),
    );
    writeGitignore(content, dir, options);
    logSuccess(`.gitignore saved in ${dir}`);
  });

const cache = program
  .command("cache")
  .description("Manage cached templates and catalog");
cache
  .command("info")
  .description("Show cache location, TTL, entry count and size")
  .action(() => {
    const { directory, ttl, count, bytes } = cacheInfo();
    console.log(
      `Directory: ${directory}\nTTL: ${ttl} seconds\nEntries: ${count}\nSize: ${bytes} bytes`,
    );
  });
cache
  .command("clear")
  .description("Remove cached templates and catalog")
  .action(() => logSuccess(`Cleared ${clearCache()} cache entries.`));

try {
  await program.parseAsync();
} catch (error) {
  logError(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
