// PreToolUse guard for Bash/PowerShell: blocks inline interpreter code (node -e, python -c)
// that shell quoting mangles, and long heredocs that Git Bash truncates. Backticks inside "..."
// run as commands in bash, so a scripted edit can silently write broken code. Exit 2 blocks the
// call and shows stderr to Claude.
import { readFileSync } from 'node:fs'
import process from 'node:process'

const MAX_LINES = 8
// Git Bash here cut heredocs off near 150 lines; stopping well short leaves commit messages alone
const MAX_HEREDOC_LINES = 60
const INLINE =
    /\b(?:node(?:\.exe)?\s+(?:-e|--eval|-p|--print)|tsx\s+(?:-e|--eval)|(?:python3?|py)(?:\.exe)?\s+(?:-\w+\s+)*-c)\b/
const HEREDOC = /<<-?\s*['"]?\w+/

let command = ''
try {
    command = JSON.parse(readFileSync(0, 'utf8'))?.tool_input?.command ?? ''
} catch {
    process.exit(0)
}

const lineCount = command.split('\n').length
if (HEREDOC.test(command) && lineCount > MAX_HEREDOC_LINES) {
    process.stderr.write(
        `Blocked: a heredoc command of ${lineCount} lines. Git Bash here cuts long heredocs off ` +
            'mid-script. Write the file or script to the scratchpad with Write and run it from there, ' +
            'or make the change with Edit.\n',
    )
    process.exit(2)
}

if (!INLINE.test(command)) process.exit(0)

const reasons = [
    command.includes('`') && 'a backtick',
    command.includes('${') && '`${`',
    lineCount > MAX_LINES && `more than ${MAX_LINES} lines`,
].filter(Boolean)

if (!reasons.length) process.exit(0)

process.stderr.write(
    `Blocked: inline interpreter code with ${reasons.join(', ')}. Shell quoting mangles it ` +
        '(backticks in "..." run as commands). Write the script to the scratchpad with Write and ' +
        'run `node <path>` (or `python -I <path>`), or make the change with Edit.\n',
)
process.exit(2)
