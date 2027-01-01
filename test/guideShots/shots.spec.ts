// The guide's pictures, `![What it shows](shot:<name>)` in a page. docs/build.md, "Pictures in the guide".
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { SPREADSHEET } from './data'
import { expect, t, test } from './fixtures'

test('home', async ({ shots }) => {
    const { page } = shots
    const home = page.locator('[data-tour="home-page"]')
    await expect(home.getByText('Kitepay').first()).toBeVisible()
    await shots.take('home')
    await shots.take('waiting-on-you', [shots.section(t('home.waitingOnYou.heading'))])
    await shots.resize({ width: 1300, height: 1800 })
    await shots.take('week-board', [home.locator('.grid-cols-7')], 8)
    await shots.resize({ height: 1800 })
    await shots.take('search-so-far', [shots.section(t('pages.home.thisSearch'))])
})

test('work search report', async ({ shots }) => {
    await shots.page.getByRole('button', { name: t('pages.home.workSearchReport') }).click()
    await shots.take('work-search-report', [shots.dialog], 16)
})

test('applications', async ({ shots }) => {
    await shots.openApplication('Senior Software Engineer, Care Coordination')
    await shots.take('applications')
})

test('an offer', async ({ shots }) => {
    await shots.resize({ width: 2000, height: 2000 })
    const details = await shots.openApplication('Staff Software Engineer, Payments Platform')
    await shots.take('timeline', [details.locator('[data-tour="application-timeline"]:visible')])
    // One column, which leaves the pay table the most room: money is longer in some languages
    await shots.resize({ width: 1600, height: 2000 })
    await shots.take('pay-over-time', [
        await shots.whole(
            details.getByRole('region', { name: t('application.payComparison.label') }),
        ),
    ])
    await shots.resize({ width: 2000, height: 2000 })
    await shots.take('pros-and-cons', [shots.section(t('application.prosConsSection.title'))])
})

test('company', async ({ shots }) => {
    await shots.goTo('companies')
    await shots.page.locator('[data-tour="companies-list"]').getByText('Kitepay').first().click()
    await shots.take('company', [shots.page.locator('[data-tour="company-page"]')], 0)
})

test('journal', async ({ shots }) => {
    await shots.goTo('journal')
    await shots.take('journal', [shots.page.locator('[data-tour="journal-page"]')], 0)
})

test('documents', async ({ shots }) => {
    const { page } = shots
    await shots.openResume()
    await shots.checks.click()
    await shots.take('resume-checks', [shots.documents], 0)
    await shots.checks.click()
    await page.getByRole('button', { name: t('resume.documentHeader.editStyle') }).click()
    await shots.take('style-form', [shots.documents], 0)
})

test('import', async ({ shots, userData }) => {
    const { page } = shots
    await shots.resize({ height: 700 })
    const file = path.join(userData, 'applications.csv')
    writeFileSync(file, SPREADSHEET)
    await shots.app.answerOpenDialog([file])
    await shots.goTo('settings')
    await page.getByRole('button', { name: t('settings.dataSettings.importButton') }).click()
    await shots.dialog
        .getByRole('button', { name: t('application.importApplicationsModal.chooseFile') })
        .click()
    await shots.dialog.getByRole('button', { name: t('common.next') }).click()
    await shots.take('import-columns', [shots.dialog], 16)
})
