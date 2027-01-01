import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

async function addApplication({ page }: TestApp, title: string) {
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Add an application' })
    await dialog.getByLabel('Job title').fill(title)
    await dialog.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(dialog).toBeHidden()
}

/** Agrees to the restore and lets the app quit by itself. */
async function restoreAndQuit(app: TestApp) {
    // A quit before this one would call the restore off
    const closed = app.page.waitForEvent('close')
    await app.page.getByRole('button', { name: 'Restore and restart' }).click()
    await closed
    // Lets go of the debugger that holds the process open, and checks the exit code
    await app.quit()
}

// covers SET-105, SET-106
test('a restored backup brings the original data back', async ({ app, userData }) => {
    const { page } = app
    const main = page.getByRole('main')
    const zip = path.join(userData, 'backup.zip')
    const sharing = { name: 'Share anonymous usage data' }

    await test.step('back up', async () => {
        await app.goTo('Applications')
        await addApplication(app, 'Baker')
        await expect(main.getByRole('button', { name: /^Baker/ })).toBeVisible()
        await app.goTo('Settings')
        await app.answerSaveDialog(zip)
        await main.getByRole('button', { name: 'Back up now…' }).click()
        await expect(main.getByText('Backup saved.')).toBeVisible()
        expect(existsSync(zip)).toBe(true)
    })

    await test.step('change data', async () => {
        // On in the backup; a restore leaves this install's own choice alone
        await expect(main.getByRole('switch', sharing)).toBeChecked()
        await main.getByRole('switch', sharing).click()
        await expect(main.getByRole('switch', sharing)).not.toBeChecked()

        await app.goTo('Applications')
        await main.getByRole('button', { name: 'Delete', exact: true }).click()
        await main
            .getByRole('alertdialog', { name: /^Delete this application/ })
            .getByRole('button', { name: 'Delete' })
            .click()
        await expect(main.getByText('No applications yet.')).toBeVisible()
        await addApplication(app, 'Welder')
        await expect(main.getByRole('button', { name: /^Welder/ })).toBeVisible()
    })

    await test.step('restore', async () => {
        await app.goTo('Settings')
        await app.answerOpenDialog([zip])
        await main.getByRole('button', { name: 'Restore from file…' }).click()
        await expect(page.getByRole('dialog', { name: 'Restore this backup?' })).toBeVisible()
        await restoreAndQuit(app)
    })

    await test.step('the original data is back', async () => {
        await app.launch()
        // Only now, as Windows can hold an emptied temporary copy until the next start
        expect(readdirSync(path.join(userData, 'backups'))).toEqual([
            expect.stringMatching(/^before-restore-.+\.zip$/),
        ])
        const restored = app.page.getByRole('main')
        await app.goTo('Applications')
        await expect(restored.getByRole('button', { name: /^Baker/ })).toBeVisible()
        await expect(restored.getByRole('button', { name: /^Welder/ })).toBeHidden()
        await app.goTo('Settings')
        await expect(restored.getByRole('switch', sharing)).not.toBeChecked()
    })
})
