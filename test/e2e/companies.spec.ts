import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

async function addApplication({ page }: TestApp, title: string, company: string) {
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Add an application' })
    // Applied rather than Saved, which Home's week board leaves out
    await dialog.getByLabel('Status').click()
    await dialog.getByRole('option', { name: 'Applied' }).click()
    await dialog.getByLabel('Job title').fill(title)
    await dialog.getByRole('combobox', { name: 'Company', exact: true }).fill(company)
    await dialog.getByRole('option').getByText(company, { exact: true }).click()
    await dialog.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(dialog).toBeHidden()
}

// covers COMP-LIST-3, COMP-LIST-5, CO-6, CO-8, CO-18, CO-42
test('a company is added once, and its new name shows on its applications', async ({ app }) => {
    const { page } = app
    const main = page.getByRole('main')
    const dialog = page.getByRole('dialog', { name: 'Add a company' })
    const create = dialog.getByRole('button', { name: 'Create' })
    const name = dialog.getByLabel('Name')
    const openAdd = () => main.getByRole('button', { name: 'Add company' }).click()

    await test.step('add one', async () => {
        await app.goTo('Companies')
        await openAdd()
        await expect(create).toBeDisabled()
        await name.fill('Acme Rockets')
        await dialog.getByLabel('Website').fill('acme-rockets.com')
        await create.click()
        await expect(main.getByRole('heading', { name: 'Acme Rockets', level: 1 })).toBeVisible()
        await expect(main.getByLabel('Website')).toHaveValue('acme-rockets.com')
    })

    await test.step('catch a duplicate by name or website', async () => {
        await main.getByRole('button', { name: '← Back' }).click()
        await openAdd()
        const known = dialog.getByText('Acme Rockets is already in your companies.')
        await name.fill('ACME Rockets, Inc.')
        await expect(known).toBeVisible()
        await expect(create).toBeHidden()
        await name.fill('Rocket Makers')
        await expect(known).toBeHidden()
        await expect(create).toBeVisible()
        await dialog.getByLabel('Website').fill('https://www.acme-rockets.com/careers')
        await expect(known).toBeVisible()
        await dialog.getByRole('button', { name: 'Open Acme Rockets' }).click()
        await expect(main.getByRole('heading', { name: 'Acme Rockets', level: 1 })).toBeVisible()

        await main.getByRole('button', { name: '← Back' }).click()
        await expect(main.getByText('Acme Rockets', { exact: true })).toHaveCount(1)
        await expect(main.getByText('Rocket Makers')).toBeHidden()
    })

    await test.step('edit and rename it', async () => {
        await app.goTo('Applications')
        await addApplication(app, 'Baker', 'Acme Rockets')
        await expect(main.getByRole('button', { name: 'Baker Acme Rockets' })).toBeVisible()

        await app.goTo('Companies')
        await main.getByText('Acme Rockets', { exact: true }).click()
        const save = main.getByRole('button', { name: 'Save' })
        await expect(save).toBeDisabled()
        await main.getByRole('textbox', { name: 'Name' }).fill('Zenith Orbital')
        await main.getByRole('textbox', { name: 'Phone' }).fill('5551234567')
        await save.click()
        await expect(main.getByRole('heading', { name: 'Zenith Orbital', level: 1 })).toBeVisible()
        await expect(save).toBeDisabled()
        await expect(main.getByRole('button', { name: 'Baker Zenith Orbital' })).toBeVisible()
    })

    await test.step('the new name shows on its applications', async () => {
        await app.goTo('Applications')
        const card = main.getByRole('button', { name: 'Baker Zenith Orbital' })
        await expect(card).toBeVisible()
        await expect(main.getByTitle('Baker — Zenith Orbital')).toBeVisible()
        const search = main.getByLabel('Search applications')
        await search.fill('acme')
        await expect(card).toBeHidden()
        await search.fill('zenith')
        await expect(card).toBeVisible()
        await app.goTo('Home')
        // As a step or as sent: which one depends on Home's clock, which ticks once a minute
        await expect(main.getByRole('button', { name: /Baker.*Zenith Orbital/ })).toBeVisible()
    })

    await test.step('kept after a relaunch', async () => {
        await app.relaunch()
        const again = app.page.getByRole('main')
        await app.goTo('Applications')
        await expect(again.getByRole('button', { name: 'Baker Zenith Orbital' })).toBeVisible()
        await app.goTo('Companies')
        await again.getByText('Zenith Orbital', { exact: true }).click()
        await expect(again.getByRole('textbox', { name: 'Phone' })).toHaveValue('(555) 123-4567')
    })
})
