// Stand-in for pandoc and typst in a render. argv: <pandoc|typst> ...the tool's args.
// Reads the scenario at $FAKE_RENDER_SCENARIO: { record, pandoc?, typst?, eval? }, each
// { stdout?, stderr?, exit?, pauseMs?, pages? }. typst writes a PDF with `pages` pages
// to its last arg; `typst eval` (the settings read) is its own tool, `eval`, printing
// `null` unless told otherwise; `typst fonts` is `fonts`, printing nothing unless told. Each run appends { tool, args, stdin } to `record`.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'

const [command, ...args] = process.argv.slice(2)
const tool = command === 'typst' && ['eval', 'fonts'].includes(args[0]) ? args[0] : command
const scenario = JSON.parse(readFileSync(process.env.FAKE_RENDER_SCENARIO, 'utf8'))
const step = scenario[tool] ?? {}

let stdin = ''
process.stdin.setEncoding('utf8')
for await (const chunk of process.stdin) stdin += chunk
appendFileSync(scenario.record, JSON.stringify({ tool, args, stdin }) + '\n')

if (step.pauseMs) await sleep(step.pauseMs)
if (step.stderr) process.stderr.write(step.stderr)
if (step.exit) process.exit(step.exit)

if (tool === 'eval') process.stdout.write(step.stdout ?? 'null')
else if (tool === 'fonts') process.stdout.write(step.stdout ?? '')
else if (tool === 'pandoc') process.stdout.write(step.stdout ?? `#typst(${JSON.stringify(stdin)})`)
else
    writeFileSync(
        args.at(-1),
        `%PDF-1.7\n1 0 obj\n<</Type/Pages/Count ${step.pages ?? 1}/Kids[]>>\nendobj\n`,
    )
