// Claude Code's PreToolUse hook (.claude/settings.json): refuses any change to a .env file, where the user keeps
// the secrets. A shell command can change a file in too many ways to tell from its text, so a command that names a
// .env file is refused too, even one that only reads it. Node's built-in modules only.

import { readFileSync } from 'node:fs'

// A path whose last part is .env, in any folder. Not .env.example or .envrc.
const ENV_FILE_PATH = /(^|[\\/])\.env$/i
// .env as a word of a shell command, alone or at the end of a path. Not process.env or .env.example.
const NAMES_ENV_FILE = /(^|[^\w.-])\.env(?![\w.-])/i

const ASK_THE_USER = 'Only the user changes .env files: tell them what to change, and leave the file to them.'

/** Why the tool call is refused, or undefined to let it run. */
function refusal({ tool_input: input = {} }) {
  const file = input.file_path ?? input.notebook_path
  if (typeof file === 'string' && ENV_FILE_PATH.test(file)) return `${file} is a .env file. ${ASK_THE_USER}`
  if (typeof input.command === 'string' && NAMES_ENV_FILE.test(input.command)) {
    return `This command names a .env file, and a command could change it. ${ASK_THE_USER}`
  }
}

const reason = refusal(JSON.parse(readFileSync(0, 'utf8')))
if (reason) {
  const decision = { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput: decision }))
}
