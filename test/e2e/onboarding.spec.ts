import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

test.use({ start: 'blank' })

async function acceptTerms({ page }: TestApp) {
    await page.getByRole('button', { name: 'Get started' }).click()
    const next = page.getByRole('button', { name: 'Next' })
    await expect(next).toBeDisabled()
    // The kit's checkboxes are hidden inside their label, which is what a user clicks
    await page.getByText('I accept the terms').click()
    await next.click()
}

// covers ONB-2, ONB-5, ONB-6, ONB-9, APP-3, NAV-11, SET-29
test('onboarding saves the goal and the search, and stays done', async ({ app }) => {
    const { page } = app
    const next = page.getByRole('button', { name: 'Next' })

    await test.step('terms block Next', () => acceptTerms(app))

    await test.step('set a start date and a goal', async () => {
        await expect(app.onboarding).toHaveText('Step 3 of 4')
        const started = page.getByLabel('I started looking on')
        await started.fill('2999-01-01')
        await expect(next).toBeDisabled()
        await started.fill('2026-03-02')
        await expect(next).toBeEnabled()

        const goal = page.getByRole('switch', { name: 'Set an application goal' })
        const count = page.getByLabel("I'm aiming to send")
        await goal.click()
        await expect(count).toBeHidden()
        await goal.click()
        await expect(count).toHaveValue('10')
        await count.fill('1000')
        await expect(next).toBeDisabled()
        await count.fill('5')
        await page.getByLabel('Goal period').click()
        await page.getByRole('option', { name: 'week' }).click()
        await next.click()
    })

    await test.step('Finish lands on Home', async () => {
        await page.getByRole('button', { name: 'Finish' }).click()
        await page.getByRole('button', { name: 'Not now' }).click()
        await expect(
            page.getByRole('main').getByRole('heading', { name: 'Home', level: 1 }),
        ).toBeAttached()
    })

    const expectSaved = async () => {
        await expect(app.sidebar.getByRole('button', { name: /^Mar 2026 search/ })).toBeVisible()
        await expect(app.sidebar.getByText('This week')).toBeVisible()
        await expect(app.sidebar.getByText('0/5')).toBeVisible()
    }
    await expectSaved()

    await test.step('kept after a relaunch', async () => {
        await app.relaunch()
        await expect(app.onboarding).toBeHidden()
        await expectSaved()
        await app.goTo('Settings')
        const settings = app.page.getByRole('main')
        await expect(settings.getByLabel("I'm aiming to send")).toHaveValue('5')
        await expect(settings.getByLabel('Goal period')).toHaveText('week')
        // The search's name holds only the month
        await settings
            .getByRole('listitem')
            .filter({ hasText: 'Mar 2026 search' })
            .getByRole('button', { name: 'Edit' })
            .click()
        await expect(settings.getByLabel('Started')).toHaveValue('2026-03-02')
    })
})

// covers APP-3, ONB-3
test('quitting partway brings onboarding back', async ({ app }) => {
    await acceptTerms(app)
    await expect(app.onboarding).toHaveText('Step 3 of 4')

    await app.relaunch()
    await expect(app.onboarding).toHaveText('Step 1 of 4')
    await expect(app.sidebar).toBeHidden()

    // Accepted before the quit, so they don't block a second time
    await app.page.getByRole('button', { name: 'Get started' }).click()
    await expect(app.page.getByRole('checkbox', { name: 'I accept the terms' })).toBeChecked()
    await expect(app.page.getByRole('button', { name: 'Next' })).toBeEnabled()
})
