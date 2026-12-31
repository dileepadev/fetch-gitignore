# Changelog

All notable changes to this project are documented in this file.

Changes are organized into the following categories:

- **Added:** New features or functionality introduced to the project.
- **Changed:** Modifications to existing functionality that do not add new features.
- **Fixed:** Bug fixes that resolve issues or correct unintended behavior.
- **Removed:** Features or components that have been removed from the project.

## [Unreleased]

- Changes for the next release are available in development branches.

## [v1.1.0] - 2026-12-31

### Added - v1.1.0

- Search the catalog with `search`, preview combined rules with `preview`, and include editor and OS templates with `Global/<name>`.
- Resolve names case-insensitively and suggest close matches for typos.
- Use `add --stdout` for pipelines and `add --dry-run` to check the planned operation.
- Inspect or clear cached data with `cache info` and `cache clear`.

### Changed - v1.1.0

- Generated sections now identify each template by its canonical name in input order.
- Scripts can detect failures through a nonzero exit status. Errors go to stderr.

### Fixed - v1.1.0

- Restore default cache reads, refresh on `--no-cache`, and skip reads and writes when the TTL is zero.
- Distinguish missing templates, rate limits, permission failures, HTTP errors and network failures.
- Reject conflicting flags and invalid destinations before writing.
- Restore Node.js 18 runtime compatibility and align the scoped package and lockfile metadata.

## [v1.0.2] - 2026-02-21

### Fixed - v1.0.2

- Read CLI version dynamically from `package.json` instead of using a hardcoded string.

## [v1.0.1] - 2026-02-21

### Fixed - v1.0.1

- Bump version to 1.0.1 for safe republishing after accidental npm unpublish of v1.0.0.

## [v1.0.0] - 2026-02-21

### Added - v1.0.0

- Built a Node.js CLI tool called `fetch-gitignore` using TypeScript.
- Support fetching `.gitignore` templates by name from [github/gitignore](https://github.com/github/gitignore).
- Save the fetched template as `.gitignore` in the current directory.
- Save the fetched template as `.gitignore` in a selected directory via `--dir` / `-d`.
- Option to append to an existing `.gitignore` instead of overwriting via `--append` / `-a`.
- **`fetch-gitignore list`** command to show all available templates.
- **`fetch-gitignore add <templates...>`** command to fetch and save one or more templates.
- Clear terminal feedback with colorized output using [Chalk](https://github.com/chalk/chalk).
- Made the CLI globally executable via npm (`npm install -g @dileepadev/fetch-gitignore`).
- Template validation — throws a clear error when a template name is not found.
- `--force` / `-f` flag to overwrite an existing `.gitignore` file.
- Multiple templates support — combine several templates into a single `.gitignore` with numbered section headers.
- Spinner feedback using [Ora](https://github.com/sindresorhus/ora) while fetching templates.
- Rate-limit handling — detects GitHub API 403/429 responses and reports how long to wait before retrying.
- `--no-cache` option to bypass local cache and fetch directly from GitHub.
- Local caching of templates and template list (default TTL: 24 hours) with `FETCH_GITIGNORE_CACHE_TTL` environment variable support.
- Full Vitest unit and integration test suite covering all modules and the CLI binary.

<!-- e.g., -->
<!-- Unreleased -->
<!-- v2.0.0 -->
<!-- v1.1.0 -->
<!-- v1.0.2 -->
<!-- v1.0.1 -->
<!-- v1.0.0 -->
<!-- v0.0.1 -->

[Unreleased]: https://github.com/dileepadev/fetch-gitignore/branches
[v1.0.0]: https://github.com/dileepadev/fetch-gitignore/releases/tag/v1.0.0
[v1.0.1]: https://github.com/dileepadev/fetch-gitignore/releases/tag/v1.0.1
[v1.0.2]: https://github.com/dileepadev/fetch-gitignore/releases/tag/v1.0.2
[v1.1.0]: https://github.com/dileepadev/fetch-gitignore/releases/tag/v1.1.0
