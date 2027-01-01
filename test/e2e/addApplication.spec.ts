import type { Locator } from '@playwright/test'
import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

// The page's own, which these files' types, being node's, leave out
type PageGlobals = { InputEvent: new (type: string, init: object) => object }

async function openAdd(app: TestApp) {
    await app.goTo('Applications')
    await app.page.getByRole('main').getByRole('button', { name: 'Add', exact: true }).click()
    const dialog = app.page.getByRole('dialog', { name: 'Add an application' })
    await expect(dialog).toBeVisible()
    return dialog
}

/** Puts `url` in the field as a paste does. A real one would go through the clipboard, which belongs
 *  to whoever is using the machine and is shared with the test running beside this one. */
async function pasteUrl(dialog: Locator, url: string) {
    const field = dialog.getByLabel('Listing URL')
    await field.fill(url)
    await field.evaluate((input) => {
        const { InputEvent } = globalThis as unknown as PageGlobals
        const target = input as unknown as { dispatchEvent(event: object): void }
        target.dispatchEvent(
            new InputEvent('input', { inputType: 'insertFromPaste', bubbles: true }),
        )
    })
}

/** A listing as job boards mark one up. */
function listing(title: string, company: string, [minValue, maxValue]: [number, number]) {
    const posting = {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title,
        hiringOrganization: { '@type': 'Organization', name: company },
        baseSalary: {
            '@type': 'MonetaryAmount',
            currency: 'USD',
            value: { '@type': 'QuantitativeValue', minValue, maxValue, unitText: 'YEAR' },
        },
    }
    return `<html><head><script type="application/ld+json">${JSON.stringify(posting)}</script></head>
        <body><h1>${title}</h1></body></html>`
}

// covers APPS-ADD-8, APPS-ADD-9, APPS-ADD-10, APPS-ADD-26, APPS-ADD-27
test('an application added as Applied gets both steps, its pay and a new company', async ({
    app,
}) => {
    const { page } = app
    const main = page.getByRole('main')
    const dialog = await openAdd(app)
    const add = dialog.getByRole('button', { name: 'Add', exact: true })

    await expect(dialog.getByLabel('Status')).toHaveText('Saved')
    await expect(dialog.getByLabel('Date saved')).toBeVisible()
    await dialog.getByLabel('Status').click()
    await dialog.getByRole('option', { name: 'Applied' }).click()
    await dialog.getByLabel('Date applied').fill('2026-03-02')

    await dialog.getByLabel('Company', { exact: true }).fill('Harbor Kitchen')
    await dialog.getByRole('button', { name: 'Add pay' }).click()
    await dialog.getByLabel('Base pay low end').fill('60k')
    // Everything but the title is in, so the title is what it waits for
    await expect(add).toBeDisabled()
    await dialog.getByLabel('Job title').fill('Line Cook')
    await add.click()
    await expect(dialog).toBeHidden()

    await test.step('it opens in a tab that stays', async () => {
        const tab = page.getByRole('tab', { name: 'Line Cook' })
        await expect(tab).toHaveAttribute('aria-selected', 'true')
        await expect(page.getByRole('button', { name: 'Unpin' })).toBeVisible()
        await expect(page.getByRole('region', { name: 'Overview' })).toContainText('Pay 60K/yr')
    })

    await test.step('with a Saved and an Applied step that day, both happened', async () => {
        for (const status of ['Saved', 'Applied']) {
            // The year shows once it is no longer this one, and sc-661 adds whether it happened
            const step = main.getByRole('button', {
                name: new RegExp(`^${status} Mar 2(, 2026)?( Happened)?$`),
            })
            await step.click()
            await expect(step).toHaveAttribute('aria-pressed', 'true')
            await expect(main.getByText('Happened (marked by you)')).toBeVisible()
        }
    })

    await test.step('and the company has a page with the application on it', async () => {
        await app.goTo('Companies')
        await main.getByRole('button', { name: 'Harbor Kitchen' }).click()
        await expect(main.getByRole('heading', { name: 'Harbor Kitchen', level: 1 })).toBeVisible()
        await expect(main.getByRole('button', { name: 'Line Cook Harbor Kitchen' })).toBeVisible()
    })
})

// covers APPS-ADD-2, APPS-ADD-3
test('a pasted link fills the form, and leaves a field the user edited', async ({ app, site }) => {
    const first = site.serve('/jobs/1', listing('Line Cook', 'Harbor Kitchen', [52000, 61000]))
    const second = site.serve('/jobs/2', listing('Sous Chef', 'Mill Street Cafe', [70000, 82000]))
    const dialog = await openAdd(app)
    const title = dialog.getByLabel('Job title')
    const company = dialog.getByLabel('Company', { exact: true })
    const low = dialog.getByLabel('Base pay low end')
    const high = dialog.getByLabel('Base pay high end')

    await pasteUrl(dialog, first)
    await expect(title).toHaveValue('Line Cook')
    await expect(company).toHaveValue('Harbor Kitchen')
    await expect(low).toHaveValue('52000')
    await expect(high).toHaveValue('61000')

    await title.fill('Line Cook, weekends')
    await pasteUrl(dialog, second)
    // Filled in the same pass as the title, so by now the title would have changed too
    await expect(company).toHaveValue('Mill Street Cafe')
    await expect(low).toHaveValue('70000')
    await expect(high).toHaveValue('82000')
    await expect(title).toHaveValue('Line Cook, weekends')
    // Once each, by the paste: filling the field first, as typing does, reads nothing
    expect(site.requests.filter((url) => url.startsWith('/jobs/'))).toEqual(['/jobs/1', '/jobs/2'])
})

// covers APPS-ADD-5
test('a failed read offers Retry, which reads the page again', async ({ app, site }) => {
    app.allowError(/jobListing:parseUrl.*errors\.listing\.fetcher\.gone/)
    // Served only later, so the first read finds no page there
    const gone = site.serve('/', '') + 'jobs/1'
    const dialog = await openAdd(app)

    await pasteUrl(dialog, gone)
    const failed = dialog.getByText('Error getting job info')
    await expect(failed).toHaveAttribute('title', /no longer exists/)
    await expect(dialog.getByLabel('Job title')).toHaveValue('')

    site.serve('/jobs/1', listing('Line Cook', 'Harbor Kitchen', [52000, 61000]))
    await dialog.getByRole('button', { name: 'Retry' }).click()
    await expect(dialog.getByLabel('Job title')).toHaveValue('Line Cook')
    await expect(failed).toBeHidden()
})
