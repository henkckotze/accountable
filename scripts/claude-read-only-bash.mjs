// Claude Code's PreToolUse hook for the reviewer subagent (.claude/agents/reviewer.md), which reads and never
// changes anything. A shell command goes through only if every program in it is one that only reads. Anything the
// hook can't be sure of is refused: a redirect to a file, a command run inside another, a variable set for a command.
// Node's built-in modules only.

import { readFileSync } from 'node:fs'

// Programs that only read, each with the options that would make it write a file or run another program.
// An option is refused however it goes on: -exec also covers -execdir, --output also covers --output=file.
const READERS = new Map([
  ['cat', []],
  ['cd', []],
  ['diff', []],
  ['find', ['-delete', '-exec', '-ok', '-fls', '-fprint']],
  ['git', ['--output', '-O', '--open-files-in-pager']],
  ['grep', []],
  ['head', []],
  ['ls', []],
  ['pwd', []],
  ['tail', []],
  ['wc', []],
])
const GIT_READS = new Set([
  'blame',
  'cat-file',
  'describe',
  'diff',
  'diff-tree',
  'grep',
  'log',
  'ls-files',
  'ls-tree',
  'merge-base',
  'name-rev',
  'rev-list',
  'rev-parse',
  'shortlog',
  'show',
  'show-ref',
  'status',
])
// git branch also creates, renames and deletes branches, so only the options that list them are allowed.
const GIT_BRANCH_LISTING = new Set(['--show-current', '--list', '-a', '--all', '-r', '--remotes', '-v', '-vv'])

const ALLOWED = `${[...READERS.keys()].join(', ')}; git ${[...GIT_READS].join(', ')} and branch --show-current`
const BLANK = /^[^\S\n]+/
const SEPARATOR = /^(&&|\|\||[|;&\n])/
// Output thrown away or sent to the other stream, which changes no file: >/dev/null, 2>/dev/null, 2>&1.
const HARMLESS_REDIRECT = /^\d?>>?(\s*\/dev\/null|&\d)(?=$|[\s;&|])/
const WORD_END = /[\s;&|<>]/

class Refusal extends Error {}

/** The words of each simple command, split at pipes, chains and new lines, with their quotes taken off. */
function simpleCommands(command) {
  const commands = [[]]
  let rest = command
  while (rest) {
    const skipped = rest.match(BLANK) ?? rest.match(HARMLESS_REDIRECT)
    const separator = rest.match(SEPARATOR)
    if (skipped) {
      rest = rest.slice(skipped[0].length)
    } else if (separator) {
      commands.push([])
      rest = rest.slice(separator[0].length)
    } else if (rest[0] === '<' || rest[0] === '>') {
      throw new Refusal('It redirects to or from a file: only >/dev/null, 2>/dev/null and 2>&1 are allowed.')
    } else {
      const [word, length] = readWord(rest)
      commands.at(-1).push(word)
      rest = rest.slice(length)
    }
  }
  return commands.filter((words) => words.length > 0)
}

/** The word at the start of text, without its quotes, and how many characters it takes up. */
function readWord(text) {
  let word = ''
  let quote = ''
  let index = 0
  for (; index < text.length; index++) {
    const char = text[index]
    if (quote !== "'" && (char === '`' || text.startsWith('$(', index))) {
      throw new Refusal('It runs a command inside another, which could do anything.')
    }
    if (char === quote) quote = ''
    else if (!quote && (char === "'" || char === '"')) quote = char
    else if (char === '\\' && quote !== "'") word += text[++index] ?? ''
    else if (!quote && WORD_END.test(char)) break
    else word += char
  }
  if (quote) throw new Refusal('It leaves a quote open.')
  return [word, index]
}

/** Why one simple command could change something, or undefined if it only reads. */
function programRefusal([program, ...args]) {
  if (!READERS.has(program)) return `${program} isn't one of the programs that only read.`
  const option = args.find((arg) => READERS.get(program).some((risky) => arg.startsWith(risky)))
  if (option) return `${program} ${option} can write a file or run another program.`
  if (program === 'git') return gitRefusal(args)
}

function gitRefusal(args) {
  let start = 0
  while (args[start] === '--no-pager' || args[start] === '-C') start += args[start] === '-C' ? 2 : 1
  const [subcommand = '', ...rest] = args.slice(start)
  if (subcommand === 'branch') {
    const change = rest.find((arg) => !GIT_BRANCH_LISTING.has(arg))
    if (change !== undefined) return `git branch ${change} can change a branch.`
  } else if (!GIT_READS.has(subcommand)) {
    return `git ${subcommand} isn't one of git's commands that only read.`
  }
}

/** Why the command could change something, or undefined if every part of it only reads. */
function commandRefusal(command) {
  try {
    return simpleCommands(command).map(programRefusal).find(Boolean)
  } catch (error) {
    if (error instanceof Refusal) return error.message
    throw error
  }
}

/** Why the tool call is refused, or undefined to let it run. */
function refusal({ tool_input: input = {} }) {
  if (typeof input.command !== 'string') return
  const reason = commandRefusal(input.command)
  if (reason) return `${reason} The reviewer only runs commands that read: ${ALLOWED}.`
}

const reason = refusal(JSON.parse(readFileSync(0, 'utf8')))
if (reason) {
  const decision = { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput: decision }))
}
