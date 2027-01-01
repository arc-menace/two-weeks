import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

const TITLE = 'Line Cook'
const COMPANY = 'Harbor Kitchen'

/** Runs a CLI command that makes something, and returns its id. */
const idFrom = async (app: TestApp, ...args: string[]) =>
    (JSON.parse(await app.cli(...args, '--json')) as { data: { id: string } }).data.id

const addApplication = (app: TestApp) =>
    idFrom(app, 'apps', 'add', '--title', TITLE, '--company', COMPANY, '--applied')

const card = (app: TestApp) =>
    app.page.getByRole('main').getByRole('button', { name: `${TITLE} ${COMPANY}` })

/** Waits for it to finish too: a press while one is still running does nothing. */
async function press(app: TestApp, action: 'Undo' | 'Redo') {
    await app.page.keyboard.press(action === 'Undo' ? 'ControlOrMeta+z' : 'ControlOrMeta+Shift+z')
    await expect(app.page.getByRole('status').getByText(action, { exact: true })).toBeAttached()
}

// covers APPS-DET-3, UNDO-1, UNDO-2
test('undo brings back a deleted application with its steps, person and tab', async ({ app }) => {
    const application = await addApplication(app)
    const contact = await idFrom(app, 'contacts', 'add', '--first', 'Rosa', '--last', 'Lind')
    await app.cli('apps', 'contacts', 'add', application, contact)
    await app.goTo('Applications')
    const main = app.page.getByRole('main')
    const tab = app.page.getByRole('tab', { name: TITLE })
    await card(app).click()
    await expect(main.getByRole('button', { name: 'Rosa Lind' })).toBeVisible()

    await main.getByRole('button', { name: 'Delete', exact: true }).click()
    const prompt = app.page.getByRole('alertdialog', { name: /^Delete this application/ })
    await prompt.getByRole('button', { name: 'Delete' }).click()
    await expect(main.getByText('No applications yet.')).toBeVisible()
    await expect(tab).toBeHidden()

    await press(app, 'Undo')
    await expect(tab).toBeVisible()
    await press(app, 'Redo')
    await expect(main.getByText('No applications yet.')).toBeVisible()
    await expect(tab).toBeHidden()
    await press(app, 'Undo')

    const expectWhole = async () => {
        const page = app.page.getByRole('main')
        await expect(card(app)).toBeVisible()
        await expect(page.getByRole('button', { name: /^Saved \w{3} \d/ })).toBeVisible()
        await expect(page.getByRole('button', { name: /^Applied \w{3} \d/ })).toBeVisible()
        await expect(page.getByRole('button', { name: 'Rosa Lind' })).toBeVisible()
    }
    await expectWhole()
    // The database has it back too, not only the window
    await app.relaunch()
    await app.goTo('Applications')
    await expectWhole()
})

// covers CO-25, UNDO-1, UNDO-2
test('undo brings back a deleted company on its application', async ({ app }) => {
    await addApplication(app)
    const { page } = app
    const main = page.getByRole('main')
    const company = main.getByRole('button', { name: COMPANY })
    await app.goTo('Companies')
    await company.click()

    await main.getByRole('button', { name: 'Delete company' }).click()
    const dialog = page.getByRole('dialog', { name: `Delete ${COMPANY}?` })
    await expect(dialog.getByText(`${COMPANY} has 1 open application.`)).toBeVisible()
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(main.getByText('No companies yet.')).toBeVisible()

    await app.goTo('Applications')
    await expect(main.getByRole('button', { name: `${TITLE} Unknown company` })).toBeVisible()

    // Each page has its own history, and the delete is in this one's
    await app.goTo('Companies')
    await press(app, 'Undo')
    await company.click()
    await expect(card(app)).toBeVisible()

    await app.goTo('Applications')
    await expect(card(app)).toBeVisible()
})
