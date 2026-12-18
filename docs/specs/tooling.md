# Spec: Commands, hooks, subagents and CI

Part of the spec: [docs/spec.md](../spec.md) has the summary of the whole product and the index.

## Commands

- **`npm run dev`** starts a small launcher written with Node's built-in modules, so it works before anything is installed. The launcher:
  1. checks that Node.js 24 or later and uv are installed, and if not, says what to install and points to `docs/STATUS.md`;
  2. installs the npm packages and runs `uv sync` if either is missing or out of date;
  3. starts the backend, offline, which creates the database, brings its tables up to date and loads the sample data if the database is new;
  4. starts the frontend and opens the dashboard in the default browser (this works under WSL too).

  Ctrl+C stops both. If either server stops by itself, the launcher stops the other and says which one stopped. If a port is in use, the launcher stops and says which one is in use and how to choose another.
- **`npm run seed`** shows what's in the database ("This deletes your 24 organizations, 90 contacts, 75 deals and 210 activities, and puts back the sample data."), then asks "Type yes to continue:". Only `yes` goes ahead, in any case and ignoring spaces. Anything else, including no answer, prints "Nothing changed." The reset runs in one transaction, so it's safe while the app is running, and it ends by saying to refresh the browser. If no database exists yet, the command creates one with the sample data without asking, because nothing can be lost.
- **`npm test`** runs the backend tests, the frontend unit tests, the launcher tests and the end-to-end tests, in that order. The backend, frontend unit and launcher tests measure their coverage, and each of those parts fails if its tests cover less than 80% of its code. It runs every part even after one fails, ends with a summary that names the parts that failed, and fails if any test fails or a `test.only` is left in. One part at a time: `npm run test:backend`, `npm run test:frontend`, `npm run test:launcher`, `npm run test:e2e`, or `npm run test:unit` for the frontend and launcher tests together.
- **`npm run check`** runs every check, in this order: Prettier and ESLint for the frontend, with the recommended JavaScript, TypeScript, React Hooks and accessibility rules; ruff format and ruff check for the backend; tsc for the frontend's types and ty for the backend's; gitleaks across the git history and the repo folder, which allows the git-ignored `.env`; then `npm test`. ESLint and ruff allow a cyclomatic complexity of at most 15 per function. Like `npm test`, it runs every check even after one fails, ends with a summary that names the checks that failed, and fails if any check fails. `npm run check:quick` runs the same checks without the end-to-end tests.
- **`npm run format`** fixes the formatting: Prettier for the frontend, and ruff's import order and formatter for the backend.

## Hooks

- **Before each commit**, a git hook formats the staged files (Prettier for the frontend, ruff's import order and formatter for the backend) and stages the result. Then it lints them (ESLint, ruff check), checks the types (tsc, ty) and runs gitleaks on the staged changes. If any of these fails, the commit doesn't happen. Only what's staged is formatted and committed: changes that aren't staged stay as they were. The tests are left to `npm run check`, so that committing stays quick. lefthook runs the hook (`lefthook.yml`), and `npm install` sets it up.
- **Claude Code** has two hooks, in `.claude/settings.json`:
  - When Claude finishes a turn, `npm run check:quick` runs. If it fails, the hook stops Claude from finishing and sends it the output of the checks that failed, to fix. It does this once a turn: the next time Claude finishes, it lets it, so it can't loop. It skips the check when nothing has changed since the check last passed. The whole output is in `logs/stop-check.log`.
  - Before Claude edits or writes a file or runs a shell command, the hook refuses any change to a `.env` file, in any folder. It refuses a shell command that names a `.env` file even if the command only reads it, because a command's text can't show whether it changes the file.

## Subagents

Claude Code has two subagents for this project, in `.claude/agents/`. Both run on Sonnet, report what they find and change no code.

- **reviewer** reviews the changes on a branch against `docs/REVIEW.md`: the commits since `main` and the work not yet committed. It reports its findings by severity, Important first, then at most five nits. It reads files and runs only shell commands that read, such as `git diff`, `git log`, `git show` and `grep`. A hook of its own (`scripts/claude-read-only-bash.mjs`) refuses any other command: a program not on its list, a git command that changes the repo, a redirect to a file or a command run inside another.
- **ui-check** checks the running app (`npm run dev`) in the browser with the Playwright MCP server in `.mcp.json`. It opens each address in [Layout and navigation](common.md#layout-and-navigation), and a deal that doesn't exist, at 1440 x 900 in light and dark mode. For each one it takes a screenshot and checks it against the brand skill and this spec, and it reports anything broken, off-brand or different from the spec. Its screenshots go in `.playwright-mcp/`, which git ignores. It has no shell and can't edit files, and it doesn't save, delete or move any record.

## CI

GitHub Actions runs one job, `check` (`.github/workflows/ci.yml`), on each push to any branch. It installs gitleaks and scans the git history and the repo folder first, so that a leaked secret fails the run straight away. Then it installs Node 24 and the latest uv, and runs `npm ci` and `npm run check:quick`. It leaves out the end-to-end tests, which run only in `npm run check` on the developer's computer. It fails if `uv.lock` is out of date, as `npm ci` does for `package-lock.json`. It uses no secrets.
