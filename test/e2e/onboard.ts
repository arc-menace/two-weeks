// Apart from TestApp, since the packaged check (test/packaged) has only a page.
import type { Page } from '@playwright/test'

/** Through every step with the least it takes, and past the tour's offer. */
export async function finishOnboarding(page: Page) {
    await page.getByRole('button', { name: 'Get started' }).click()
    // The kit's checkboxes are hidden inside their label, which is what a user clicks
    await page.getByText('I accept the terms').click()
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByLabel('I started looking on').waitFor()
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('button', { name: 'Finish' }).click()
    await page.getByRole('button', { name: 'Not now' }).click()
}
