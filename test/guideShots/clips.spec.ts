// The guide's clips, `![What happens](clip:<name>)` in a page. Each also saves its last moment as a
// picture, which the page shows until someone plays it. The waits are for the viewer, so what was done can
// be seen. docs/build.md, "Pictures in the guide".
import { LISTING_PAGE, LISTING_URL, NEW_BULLET } from './data'
import { expect, SCALE, t, test } from './fixtures'
import { Recorder } from './recorder'

test('add from a link', async ({ shots }) => {
    const { page } = shots
    // The listing's site is invented, so main gets its page from here, after a believable wait
    await shots.app.main.evaluate(
        (_electron, { url, html }) => {
            const real = globalThis.fetch
            globalThis.fetch = async (input, init) => {
                const asked = input instanceof Request ? input.url : String(input)
                if (asked !== url) return real(input, init)
                await new Promise((done) => setTimeout(done, 1200))
                return new Response(html, { headers: { 'content-type': 'text/html' } })
            }
        },
        { url: LISTING_URL, html: LISTING_PAGE },
    )
    await shots.resize({ width: 1000, height: 760 })
    await shots.goTo('applications')
    const add = page.locator('[data-tour="applications-add"]')
    await add.waitFor()
    await shots.settled()

    const recorder = new Recorder(page, SCALE)
    const area = { x: 0, y: 0, width: 1000, height: 760 }
    await recorder.record(shots.file('add-from-link', 'mp4'), area, async () => {
        await recorder.click(add)
        const url = shots.dialog.getByLabel(t('application.newApplicationModal.url'))
        await recorder.click(url)
        await shots.app.main.evaluate(
            ({ clipboard }, text) => clipboard.writeText(text),
            LISTING_URL,
        )
        await page.keyboard.press('ControlOrMeta+V')
        await expect(shots.dialog.getByLabel(t('application.trackerDetails.jobTitle'))).toHaveValue(
            'Senior Product Engineer',
        )
        await page.waitForTimeout(1500)
        await recorder.click(shots.dialog.getByRole('button', { name: t('common.add') }).last())
        await expect(shots.dialog).toHaveCount(0)
        await page.waitForTimeout(800)
    })
    await shots.take('add-from-link')
})

test('edit a resume beside its PDF', async ({ shots }) => {
    const { page } = shots
    await shots.openResume()
    const area = await shots.box([shots.documents], 0)
    const line = page.getByText('Own the build, test and deploy path').first()
    const recorder = new Recorder(page, SCALE)
    await recorder.record(shots.file('edit-resume', 'mp4'), area, async () => {
        await recorder.click(line)
        // Once for the end of the row as it wraps, and again for the line's
        await page.keyboard.press('End')
        await page.keyboard.press('End')
        await page.keyboard.press('Enter')
        await page.keyboard.type(NEW_BULLET, { delay: 28 })
        await page.waitForTimeout(1200)
        // Also so quitting doesn't stop to ask about it
        await page.keyboard.press('ControlOrMeta+S')
        await page.waitForTimeout(1200)
    })
    await shots.take('edit-resume', [shots.documents], 0)
})

test('open two side by side', async ({ shots }) => {
    const { page } = shots
    await shots.resize({ width: 1600 })
    await shots.openApplication('Senior Software Engineer, Care Coordination')
    const title = 'Software Engineer III, Fleet Software'
    const card = shots.applicationList.getByText(title)
    // A card still moving is not where the pointer goes to pick it up
    await shots.settled()
    const recorder = new Recorder(page, SCALE)
    const area = { x: 0, y: 0, width: 1600, height: 860 }
    await recorder.record(shots.file('side-by-side', 'mp4'), area, async () => {
        await recorder.moveTo(card)
        await page.mouse.down()
        await recorder.moveTo({ x: 1200, y: 400 })
        const zone = page.getByText(t('ui.tabArea.dropToSplit'))
        await recorder.moveTo(zone)
        await page.waitForTimeout(500)
        // Again, since the columns make room for the zone and it can move from under the pointer
        await recorder.moveTo(zone)
        await page.mouse.up()
        await expect(page.getByRole('tabpanel')).toHaveCount(2)
        await page.waitForTimeout(1200)
    })
    await shots.take('side-by-side')
})
