// Stand-in for pandoc or typst. argv: <scenario json> --version, where the scenario
// is { stdout?, stderr?, exit? }. Anything but a trailing --version exits 9.
import process from 'node:process'

const [scenarioJson, ...rest] = process.argv.slice(2)
if (rest.length !== 1 || rest[0] !== '--version') {
    process.stderr.write(`expected --version, got ${JSON.stringify(rest)}`)
    process.exit(9)
}
const scenario = JSON.parse(scenarioJson)
if (scenario.stdout) process.stdout.write(scenario.stdout)
if (scenario.stderr) process.stderr.write(scenario.stderr)
process.exitCode = scenario.exit ?? 0
