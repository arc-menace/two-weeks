// The Documents page's core path, through the real Monaco, pandoc, typst and pdf.js.
import type { Locator, Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { expect, test } from './fixtures'
import type { TestApp } from './testApp'

test.use({ start: 'seeded' })

// A seeded application whose listing asks for TypeScript and React, which the starter resume lacks
const JOB = 'Senior Software Engineer, Care Coordination'
const FOLDER = `Tidewell Health - ${JOB}`
const RESUME = `${FOLDER} - Resume`

const STARTERS = ['Classic Resume', 'Classic Cover Letter', 'Sans Resume', 'Sans Cover Letter']

const documentFile = (userData: string, ...folders: string[]) =>
    path.join(userData, 'Documents', ...folders, 'document.md')
const resumeFile = (userData: string) => documentFile(userData, 'jobs', FOLDER, RESUME)

// Each typed line ends in a link: the preview's page is a picture, and a link's address is the part of
// the PDF a locator can read back from it
type Line = { text: string; url: string }
const FIRST: Line = {
    text: 'Moved TypeScript and React apps to',
    url: 'https://kiln.example/first',
}
const SECOND: Line = { text: 'Taught the night class at', url: 'https://kiln.example/second' }
const markdown = ({ text, url }: Line) => `- ${text} [the kiln](${url})`

// Its name takes in its close button while that is inside it (sc-660)
const tab = (page: Page, name: string) =>
    page.getByRole('tab', { name: new RegExp(`^${name}( Close)?$`) })
const preview = (page: Page) => page.getByRole('region', { name: 'PDF preview' })
const applicationRow = (page: Page) => page.getByRole('button', { name: new RegExp(`^${JOB} `) })
const resumeRow = (page: Page) =>
    page
        .getByRole('region', { name: 'Applications' })
        .getByRole('button', { name: new RegExp(`^Resume ${RESUME}`) })
const unsavedDot = (page: Page) => resumeRow(page).getByRole('img', { name: 'Unsaved changes' })

async function openMenu(page: Page, row: Locator) {
    await row.click({ button: 'right' })
    return page.getByRole('menuitem')
}

async function newResume({ page }: TestApp) {
    const items = await openMenu(page, applicationRow(page))
    await items.getByText('New resume', { exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'New resume' })
    await dialog.getByRole('button', { name: 'Create' }).click()
    await expect(tab(page, RESUME)).toHaveAttribute('aria-selected', 'true')
    await applicationRow(page).click()
    await expect(resumeRow(page)).toBeVisible()
}

async function goToEnd(page: Page) {
    // Not a click on its text, which Monaco drops from the page once scrolled away
    await page.getByRole('textbox', { name: 'Editor content' }).focus()
    await page.keyboard.press('ControlOrMeta+End')
}

/** Types on a line of its own at the end. */
async function typeAtEnd(page: Page, text: string) {
    await goToEnd(page)
    await page.keyboard.type(text)
}

/** The line is on the page the window shows. */
async function expectShown(page: Page, line: Line) {
    await expect(preview(page).getByRole('img', { name: 'Page 1' })).toBeVisible()
    await expect(preview(page).getByRole('link', { name: line.url })).toBeVisible()
}

async function pdfText(file: string) {
    const task = getDocument({ data: new Uint8Array(readFileSync(file)) })
    try {
        const pdf = await task.promise
        let text = ''
        for (let n = 1; n <= pdf.numPages; n++) {
            const { items } = await (await pdf.getPage(n)).getTextContent()
            for (const item of items) if ('str' in item) text += `${item.str} `
        }
        return text.replace(/\s+/g, ' ')
    } finally {
        await task.destroy()
    }
}

/** `answerSaveDialog`, also keeping the file name each dialog was opened with. */
async function recordSaveDialogs(app: TestApp, file: string) {
    const offered = await app.main.evaluateHandle(({ dialog }, filePath) => {
        const paths: string[] = []
        dialog.showSaveDialog = (...args: unknown[]) => {
            const { defaultPath } = args.at(-1) as { defaultPath: string }
            paths.push(defaultPath)
            return Promise.resolve({ canceled: false, filePath })
        }
        return paths
    }, file)
    return async () => (await offered.jsonValue()).map((name) => path.basename(name))
}

// covers RES-9, RES-10, RES-27, RES-36, RES-49, RES-67, RES-327
test('a resume made from an application is edited, saved and reopened', async ({
    app,
    userData,
}) => {
    await test.step('the first visit writes the starters and opens the Classic two', async () => {
        const { page } = app
        await app.goTo('Documents')
        await expect(tab(page, 'Classic Cover Letter')).toBeVisible()
        await expect(tab(page, 'Classic Resume')).toHaveAttribute('aria-selected', 'true')
        // Only a focused editor shows this
        await expect(page.getByText(/to Tab out of the editor$/)).toBeVisible()
        // One for each pane
        await expect(page.getByTitle('Drag to move this group')).toHaveCount(2)
        await tab(page, 'Classic Resume.pdf').click()
        await expect(
            preview(page).getByRole('link', { name: 'alex.morgan@example.com' }),
        ).toBeVisible()

        await page.getByRole('tab', { name: 'Templates', exact: true }).click()
        for (const name of STARTERS) {
            await expect(
                page.getByRole('button', {
                    name: new RegExp(`^(Resume|Cover letter) (Default )?${name}$`),
                }),
            ).toBeVisible()
            const file = documentFile(userData, name)
            expect(existsSync(file), file).toBe(true)
            expect(existsSync(path.join(path.dirname(file), 'style.typ')), name).toBe(true)
        }
        await page.getByRole('tab', { name: 'Documents', exact: true }).click()
    })

    await test.step('New resume copies the default template to the application', async () => {
        const { page } = app
        await expect(await openMenu(page, applicationRow(page))).toHaveText([
            'New resume',
            'New cover letter',
            'Add question',
            'Attach resume…',
            'Attach cover letter…',
            'Job description',
        ])
        await page.keyboard.press('Escape')
        await newResume(app)

        const template = readFileSync(documentFile(userData, 'Classic Resume'), 'utf8')
        const copy = readFileSync(resumeFile(userData), 'utf8')
        const id = /^id: (.+)$/m.exec(template)?.[1]
        expect(copy).toContain(`\nforkedFrom: ${id}@`)
        expect(/^id: (.+)$/m.exec(copy)?.[1]).not.toBe(id)
        expect(copy).not.toMatch(/^template:/m)
    })

    await test.step('typed text shows in the PDF, and saving writes it', async () => {
        const { page } = app
        await typeAtEnd(page, markdown(FIRST))
        await expect(unsavedDot(page)).toBeVisible()

        await page.getByRole('button', { name: 'Open PDF in a new tab' }).click()
        await expectShown(page, FIRST)
        // The checks read the words of the PDF on show
        await preview(page)
            .getByRole('button', { name: /resume checks passed$/ })
            .click()
        await expect(page.getByText('All 2 listing skills are in the resume.')).toBeVisible()
        expect(readFileSync(resumeFile(userData), 'utf8')).not.toContain(FIRST.text)

        await page.keyboard.press('ControlOrMeta+s')
        await expect(unsavedDot(page)).toBeHidden()
        expect(readFileSync(resumeFile(userData), 'utf8')).toContain(`\n${markdown(FIRST)}`)
    })

    await test.step('it is open again after a relaunch', async () => {
        await app.relaunch()
        const { page } = app
        await app.goTo('Documents')
        await expect(tab(page, `${RESUME}.pdf`)).toHaveAttribute('aria-selected', 'true')
        await expectShown(page, FIRST)
        await tab(page, RESUME).click()
        await goToEnd(page)
        await expect(page.getByText(FIRST.text)).toBeVisible()
    })
})

async function expectSentVersion(page: Page) {
    await expect(tab(page, `${RESUME} as sent`)).toHaveAttribute('aria-selected', 'true')
    await expect(preview(page).getByText('Read-only')).toBeVisible()
    await expect(preview(page).getByText(/^Sent \w{3} \d{1,2}, \d{4}$/)).toBeVisible()
    await expectShown(page, FIRST)
    await expect(preview(page).getByRole('link', { name: SECOND.url })).toHaveCount(0)
}

// covers RES-121, RES-123, RES-124
test('an exported PDF has the edits, and the sent version keeps its text', async ({
    app,
    userData,
}) => {
    const { page } = app
    await app.goTo('Documents')
    await newResume(app)
    await typeAtEnd(page, markdown(FIRST))
    await page.getByRole('button', { name: 'Open PDF in a new tab' }).click()

    await test.step('Save PDF as… saves the edits, then writes the PDF', async () => {
        const exported = path.join(userData, 'exported.pdf')
        const offeredNames = await recordSaveDialogs(app, exported)
        const saveFirst = page.getByRole('dialog', { name: 'Save first?' })
        const savePdf = preview(page).getByRole('button', { name: 'Save PDF as…' })

        await savePdf.click()
        await saveFirst.getByRole('button', { name: 'Cancel' }).click()
        await expect(saveFirst).toBeHidden()
        await expect(unsavedDot(page)).toBeVisible()

        await savePdf.click()
        await saveFirst.getByRole('button', { name: 'Save' }).click()
        await expect(page.getByText('Saved “exported.pdf”.')).toBeVisible()
        // One name: the cancelled try never got as far as the dialog
        expect(await offeredNames()).toEqual(['Alex Morgan - Tidewell Health - Resume.pdf'])
        expect(readFileSync(exported, 'latin1')).toMatch(/^%PDF-/)
        expect(await pdfText(exported)).toContain(`${FIRST.text} the kiln`)
        expect(readFileSync(resumeFile(userData), 'utf8')).toContain(markdown(FIRST))
    })

    await test.step('Mark as sent dates the row', async () => {
        const items = await openMenu(page, resumeRow(page))
        await items.getByText('Mark as sent', { exact: true }).click()
        await expect(resumeRow(page)).toContainText(/Sent \w{3} \d{1,2}, \d{4}/)
    })

    await test.step('a later edit leaves the sent version as it was', async () => {
        await tab(page, RESUME).click()
        await typeAtEnd(page, `\n${markdown(SECOND)}`)
        await expect(unsavedDot(page)).toBeVisible()
        await page.keyboard.press('ControlOrMeta+s')
        await expect(unsavedDot(page)).toBeHidden()
        expect(readFileSync(resumeFile(userData), 'utf8')).toContain(SECOND.text)
        await tab(page, `${RESUME}.pdf`).click()
        await expectShown(page, SECOND)

        const items = await openMenu(page, resumeRow(page))
        await expect(items.getByText('Mark as sent again')).toBeVisible()
        await expect(items.getByText('Clear sent')).toBeVisible()
        await items.getByText('Open sent version').click()
        await expectSentVersion(page)
    })

    await test.step('and so does a relaunch', async () => {
        await app.relaunch()
        await app.goTo('Documents')
        await expectSentVersion(app.page)
    })
})
