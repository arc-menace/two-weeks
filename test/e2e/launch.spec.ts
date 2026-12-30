import { expect, test } from './fixtures'

test.describe('launch', () => {
    test.use({ start: 'seeded' })

    // covers NAV-1
    test('every sidebar page opens with the saved data', async ({ app }) => {
        const { page } = app
        const main = page.getByRole('main')

        await test.step('Home', async () => {
            await expect(main.getByRole('heading', { name: 'Home', level: 1 })).toBeAttached()
            await expect(main.getByText('Kitepay').first()).toBeVisible()
        })
        await test.step('Applications', async () => {
            await app.goTo('Applications')
            await expect(main.getByText('Larchmere Labs').first()).toBeVisible()
        })
        await test.step('Companies', async () => {
            await app.goTo('Companies')
            await expect(main.getByText('Tidewell Health').first()).toBeVisible()
        })
        await test.step('Documents', async () => {
            await app.goTo('Documents')
            await expect(main.getByText('Classic Resume').first()).toBeVisible()
        })
        await test.step('Career Journal', async () => {
            await app.goTo('Career Journal')
            await expect(main.getByText('Staff Software Engineer').first()).toBeVisible()
        })
        await test.step('Settings', async () => {
            await app.goTo('Settings')
            await expect(main.getByText('Senior Engineer').first()).toBeVisible()
        })
    })
})
