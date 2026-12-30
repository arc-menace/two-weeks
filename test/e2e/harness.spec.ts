// What the other suites take for granted from testApp.ts and fixtures.ts. If these fail, look here first.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from './fixtures'

test.describe('a blank profile', () => {
    test.use({ start: 'blank' })

    test('opens at onboarding', async ({ app }) => {
        await expect(app.onboarding).toHaveText('Step 1 of 4')
    })
})

test('a fresh profile stays past onboarding after a relaunch', async ({ app }) => {
    // Asked for anew each time, since a relaunch opens another window
    const search = () => app.sidebar.getByRole('button', { name: /^\w{3} \d{4} search/ })
    await expect(search()).toBeVisible()
    await app.relaunch()
    await expect(search()).toBeVisible()
})

test('the app reaches a served page and nothing beyond this machine', async ({ app, site }) => {
    const url = site.serve('/jobs/1', '<h1>Baker</h1>')
    const read = (target: string) =>
        app.main.evaluate(async (_electron, address) => (await fetch(address)).text(), target)
    expect(await read(url)).toBe('<h1>Baker</h1>')
    await expect(read('https://example.com/')).rejects.toThrow('fetch failed')
})

test('file dialogs answer as told, and links are recorded rather than opened', async ({
    app,
    userData,
}) => {
    const file = path.join(userData, 'a.pdf')
    await app.answerSaveDialog(file)
    await app.answerOpenDialog([])
    const answers = await app.main.evaluate(async ({ dialog, shell }) => {
        await shell.openExternal('https://example.com/')
        return [await dialog.showSaveDialog({}), await dialog.showOpenDialog({})]
    })
    expect(answers).toEqual([
        { canceled: false, filePath: file },
        { canceled: true, filePaths: [] },
    ])
    expect(await app.opened()).toEqual(['https://example.com/'])
})

test('no AI tool on this machine is found', async ({ app, userData }) => {
    // Planted first on PATH, so this checks the same thing where none is installed
    const bin = path.join(userData, 'bin')
    mkdirSync(bin)
    for (const name of ['claude', 'codex', 'agy', 'copilot'])
        for (const ext of ['', '.exe']) writeFileSync(path.join(bin, name + ext), '')
    await app.main.evaluate((_electron, folder) => {
        process.env.PATH = folder
    }, bin)

    await app.goTo('Settings')
    await app.page.getByRole('switch', { name: 'AI features', exact: true }).click()
    await expect(app.page.getByText('No supported AI tools found.')).toBeVisible()
    await expect(app.page.getByText("Claude Code isn't installed.")).toBeVisible()
})

test('starting any program but the bundled tools fails a test', async ({ app, userData }) => {
    const claude = path.join(userData, 'claude.exe')
    const started = app.main.evaluate((_electron, file) => {
        const { spawn, spawnSync } = process.getBuiltinModule('node:child_process')
        const blocked = (start: () => unknown) => {
            try {
                start()
                return false
            } catch {
                return true
            }
        }
        return [blocked(() => spawn(file)), blocked(() => spawnSync(file))]
    }, claude)
    expect(await started).toEqual([true, true])
    await expect(app.finish()).rejects.toThrow(/blocked from starting .*claude\.exe/)
    app.allowError(/blocked from starting/)
})

test('an error logged by either side fails a test unless it is allowed', async ({ app }) => {
    await app.page.evaluate(() => console.error('from the window'))
    await app.main.evaluate(() => console.error('from main'))
    await expect(app.finish()).rejects.toThrow(
        /from (main|the window)[\s\S]*from (main|the window)/,
    )
    app.allowError(/from main|from the window/)
})
