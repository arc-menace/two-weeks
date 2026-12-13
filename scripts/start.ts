// `npm start` variants that need env vars. A Node script, since npm runs package.json
// scripts through cmd.exe on Windows, where `VAR=x cmd`, `$PWD` and `mkdir -p` don't work.
//   <name>    a dev profile in profiles/<name>/: its own db and userData, unseeded, onboarding on.
//             npm can't match `start:<name>`, but it passes words after the script name through.
//   --no-hmr  the renderer keeps its page while you edit
// With no name (or `demo`) it's the plain dev run: profiles/demo/, seeded, main's default.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { DEMO_PROFILE, devProfileDir } from '../src/rpc/paths'

const argv = process.argv.slice(2)
const flags = new Set(argv.filter((a) => a.startsWith('-')))
const names = argv.filter((a) => !a.startsWith('-'))
const env = { ...process.env }

if (names.length > 1) {
    console.error(`One profile at a time, got: ${names.join(' ')}`)
    process.exit(1)
}
const [name] = names
if (name && name !== DEMO_PROFILE) {
    // Keeps the name a single folder under profiles/, not a path out of it.
    if (!/^[\w-]+$/.test(name)) {
        console.error(`Profile names are letters, digits, - and _: "${name}"`)
        process.exit(1)
    }
    const profile = devProfileDir(process.cwd(), name)
    mkdirSync(profile, { recursive: true })
    console.log(`Profile "${name}" in ${profile}`)
    Object.assign(env, {
        TWOWEEKS_SEED: 'off',
        VITE_TWOWEEKS_ONBOARDING: 'on',
        TWOWEEKS_USER_DATA: profile,
    })
}
if (flags.has('--no-hmr')) env.TWOWEEKS_HMR = 'off'

// Forge's own entry, run by this node: spawning the .cmd shim would need a shell.
const forge = createRequire(import.meta.url).resolve('@electron-forge/cli/dist/electron-forge.js')
const child = spawn(process.execPath, [forge, 'start'], { stdio: 'inherit', env })
child.on('exit', (code, signal) => process.exit(signal ? 1 : (code ?? 0)))
