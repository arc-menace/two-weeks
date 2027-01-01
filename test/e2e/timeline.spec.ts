import { expect, test } from './fixtures'

/** `days` from now, as the date field takes it and as the app shows it. */
function dayFromNow(days: number) {
    const now = new Date()
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
    const pad = (n: number) => String(n).padStart(2, '0')
    const part = (options: Intl.DateTimeFormatOptions) => day.toLocaleDateString('en-US', options)
    return {
        input: `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`,
        // The year shows only when it is not this one
        shown: `${part({ month: 'short', day: 'numeric' })}(, ${day.getFullYear()})?`,
        weekday: part({ weekday: 'short' }),
    }
}

// Past the end of this week whatever today is, so Home lists it under "After this week"
const FIRST = dayFromNow(10)
const MOVED = dayFromNow(11)

// covers TL-5, TL-7, TL-29, TL-32, TL-47, APPS-CARD-6, HOME-10, HOME-12
test('an interview is added, edited, marked happened and deleted, and the card and Home follow', async ({
    app,
}) => {
    const { page } = app
    const main = page.getByRole('main')
    await app.cli(
        ...['apps', 'add', '--title', 'Line Cook', '--company', 'Harbor Kitchen', '--applied'],
    )
    await app.goTo('Applications')
    await main.getByRole('button', { name: 'Line Cook Harbor Kitchen' }).click()

    // sc-661 adds whether it happened
    const railStep = (day: { shown: string }) =>
        main.getByRole('button', {
            name: new RegExp(`^Interview ${day.shown}( Happened| Not happened yet)?$`),
        })
    const card = main
        .locator('[draggable="true"]')
        .filter({ has: page.getByRole('button', { name: 'Line Cook Harbor Kitchen' }) })
    // It shows the last two steps that happened and the next two that haven't
    const expectCard = (...steps: string[]) =>
        expect(card.getByText(/^(Saved|Applied|Interview)$/)).toHaveText(steps)
    const expectHome = async (when: string | null) => {
        await app.goTo('Home')
        const row = main.getByRole('button', { name: /Interview Line Cook · Harbor Kitchen/ })
        if (when) await expect(row).toContainText(when)
        else {
            await expect(main.getByText('Nothing scheduled after this week.')).toBeVisible()
            await expect(row).toBeHidden()
        }
        await app.goTo('Applications')
    }
    await expectCard('Saved', 'Applied')

    await test.step('add', async () => {
        await main.getByRole('button', { name: 'Add event' }).click()
        await expect(main.getByRole('heading', { name: 'New event' })).toBeVisible()
        await main.getByRole('combobox', { name: 'Status' }).fill('Interview')
        await main.getByRole('option', { name: 'Interview', exact: true }).click()
        await main.getByLabel('Date', { exact: true }).fill(FIRST.input)
        await main.getByLabel('Time (optional)').fill('10:00')
        await main.getByRole('button', { name: 'Add event' }).click()

        await expect(railStep(FIRST)).toBeVisible()
        await expectCard('Saved', 'Applied', 'Interview')
        await expectHome(`${FIRST.weekday}, 10:00 AM`)
    })

    await test.step('edit', async () => {
        await railStep(FIRST).click()
        await expect(main.getByText('10:00 – 11:00 AM')).toBeVisible()
        await main.getByRole('button', { name: 'Edit', exact: true }).click()
        const form = main
            .locator('form')
            .filter({ has: page.getByRole('heading', { name: 'Edit event' }) })
        await main.getByLabel('Date', { exact: true }).fill(MOVED.input)
        await main.getByLabel('Time (optional)').fill('14:30')
        // The page's own Save is above it
        await form.getByRole('button', { name: 'Save', exact: true }).click()

        await expect(railStep(MOVED)).toBeVisible()
        await expect(main.getByText('2:30 – 3:30 PM')).toBeVisible()
        await expect(card.getByText(new RegExp(`^${MOVED.shown}$`))).toBeVisible()
        await expectHome(`${MOVED.weekday}, 2:30 PM`)
    })

    await test.step('mark as happened, and back', async () => {
        await railStep(MOVED).click()
        await main.getByRole('button', { name: 'Mark as happened' }).click()
        await expect(main.getByText('Happened (marked by you)', { exact: true })).toBeVisible()
        await expectCard('Applied', 'Interview')
        await expectHome(null)

        await railStep(MOVED).click()
        await main.getByRole('button', { name: 'Mark as not happened' }).click()
        await expect(main.getByText('Not happened yet (marked by you)')).toBeVisible()
        await expectCard('Saved', 'Applied', 'Interview')
        await expectHome(`${MOVED.weekday}, 2:30 PM`)
    })

    await test.step('delete', async () => {
        await railStep(MOVED).click()
        await main.getByRole('button', { name: 'Delete event' }).click()
        const prompt = page.getByRole('alertdialog', {
            name: 'Delete this event? It comes off the timeline for good.',
        })
        await prompt.getByRole('button', { name: 'Delete event' }).click()

        await expect(railStep(MOVED)).toBeHidden()
        await expectCard('Saved', 'Applied')
        await expectHome(null)
    })
})
