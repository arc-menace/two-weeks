import { expect, test } from './fixtures'

test.use({ start: 'blank' })

// covers CLI-5
test('`open` puts a window on screen when the CLI started the app', async ({ app }) => {
    // The fixture's own start was a plain one
    await app.quit()
    await app.launchHeadless()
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
