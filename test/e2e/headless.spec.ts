import { CLI_START_FLAG, OLD_CLI_START_FLAG } from '../../src/rpc/protocol'
import { expect, test } from './fixtures'

test.use({ start: 'blank' })

// Beta 7's CLI passes --headless, which Chromium takes as its own and would keep every window off screen
const FLAGS = [CLI_START_FLAG, OLD_CLI_START_FLAG]

// covers CLI-5
for (const flag of FLAGS) {
    test(`\`open\` puts a window on screen when the CLI started the app with ${flag}`, async ({
        app,
    }) => {
        // The fixture's own start was a plain one
        await app.quit()
        await app.launchHeadless(flag)
        await expect.poll(() => app.cli('status')).toContain('Running headless')

        expect(await app.cli('open')).toBe('Opened.')
        await app.awaitWindow()

        // Playwright can drive a window that never reached the screen, so ask main
        const visible = () =>
            app.main.evaluate(({ BrowserWindow }) =>
                BrowserWindow.getAllWindows().map((win) => win.isVisible()),
            )
        await expect.poll(visible).toEqual([true])
    })
}
