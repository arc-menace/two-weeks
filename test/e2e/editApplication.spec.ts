import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

/** The details of the one application, whose card is clicked. Made anew each call, as a relaunch needs. */
function details(app: TestApp) {
    const main = app.page.getByRole('main')
    const title = (name: string) => main.getByRole('heading', { name, level: 1 })
    return {
        title,
        overview: main.getByRole('region', { name: 'Overview' }),
        notes: main.getByRole('textbox', { name: 'Notes', exact: true }),
        save: main.getByRole('button', { name: 'Save', exact: true }),
        revert: main.getByRole('button', { name: 'Revert' }),
        open: async (name: string) => {
            await main.getByRole('button', { name: `${name} Harbor Kitchen` }).click()
            await expect(title(name)).toBeVisible()
        },
        editTitle: async (to: string) => {
            await main.getByRole('button', { name: 'Edit job title' }).click()
            await main.getByRole('textbox', { name: 'Job title' }).fill(to)
            await main.getByRole('textbox', { name: 'Job title' }).press('Enter')
            await expect(title(to)).toBeVisible()
        },
    }
}

test.beforeEach(async ({ app }) => {
    await app.cli('apps', 'add', '--title', 'Line Cook', '--company', 'Harbor Kitchen')
    await app.goTo('Applications')
    await details(app).open('Line Cook')
})

// covers APPS-DET-2, APPS-DET-8, APPS-DET-10, APPS-DET-15
test('a saved title, pay and notes are still there after a relaunch', async ({ app }) => {
    const main = app.page.getByRole('main')
    const { editTitle, overview, notes, save, revert } = details(app)
    await expect(save).toBeDisabled()
    await expect(revert).toBeDisabled()

    await editTitle('Sous Chef')
    await main.getByRole('button', { name: 'Edit details' }).click()
    await main.getByRole('button', { name: 'Add pay' }).click()
    await main.getByLabel('Base pay low end').fill('70k')
    await main.getByLabel('Base pay high end').fill('82k')
    await main.getByRole('button', { name: 'Done' }).click()
    await expect(overview).toContainText('Pay 70K–82K/yr')
    await notes.fill('Ask about **weekend** shifts')
    await save.click()
    await expect(save).toBeDisabled()
    await expect(revert).toBeDisabled()

    await app.relaunch()
    await app.goTo('Applications')
    const saved = details(app)
    await saved.open('Sous Chef')
    await expect(saved.overview).toContainText('Pay 70K–82K/yr')
    // Rendered, so the markdown's asterisks are gone
    await expect(app.page.getByText('Ask about weekend shifts')).toBeVisible()
})

// covers APPS-DET-1, APPS-DET-15
test('Revert puts back the title, pay and notes', async ({ app }) => {
    const main = app.page.getByRole('main')
    const { title, editTitle, overview, notes, save, revert } = details(app)
    await editTitle('Sous Chef')
    await notes.fill('Ask about weekend shifts')
    await main.getByRole('button', { name: 'Edit details' }).click()
    await main.getByRole('button', { name: 'Add pay' }).click()
    await main.getByLabel('Base pay low end').fill('70k')
    await expect(save).toBeEnabled()

    await revert.click()
    await expect(title('Line Cook')).toBeVisible()
    await expect(overview).toBeVisible()
    await expect(overview).not.toContainText('Pay')
    await expect(notes).toHaveValue('')
    await expect(save).toBeDisabled()
    await expect(revert).toBeDisabled()
})

// covers APPS-TAB-7, APPS-TAB-20
test('closing a tab with unsaved edits asks first', async ({ app }) => {
    const { page } = app
    const { open, title, editTitle } = details(app)
    const prompt = page.getByRole('dialog', { name: 'Save your changes?' })
    const answer = async (name: 'Cancel' | 'Discard' | 'Save') => {
        await page.getByRole('button', { name: 'Close (unsaved edits)' }).click()
        await prompt.getByRole('button', { name, exact: true }).click()
        await expect(prompt).toBeHidden()
    }
    const closed = page.getByText('Nothing is open')

    await editTitle('Sous Chef')
    await answer('Cancel')
    await expect(title('Sous Chef')).toBeVisible()

    await answer('Discard')
    await expect(closed).toBeVisible()
    await open('Line Cook')

    await editTitle('Pastry Chef')
    await answer('Save')
    await expect(closed).toBeVisible()
    await open('Pastry Chef')
})
