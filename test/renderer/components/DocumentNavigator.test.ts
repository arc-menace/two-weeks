// The navigator's per-row menu (sc-316): what each kind of row offers, and what
// a click on a loose markdown file emits. The page does the work.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import DocumentNavigator from '../../../src/components/resume/DocumentNavigator.vue'
import NavigatorMoveDialog from '../../../src/components/resume/NavigatorMoveDialog.vue'
import NavigatorRowsSkeleton from '../../../src/components/resume/NavigatorRowsSkeleton.vue'
import { useNavigatorView } from '../../../src/composables/documentNavigator'
import { resetUndo, setUndoScope, undo } from '../../../src/composables/undo'
import type { ApplicationDocument, ApplicationTracker, NavigatorFolder } from '../../../src/models'
import { MAX_FOLDER_DEPTH } from '../../../src/shared/navigatorFolders'
import { useNavigatorFolderStore } from '../../../src/store/navigatorFolders'
import { fakeApi } from '../helpers/api'
import type { DocumentEntry } from '../../../src/shared/documents'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import {
    buildApplicationDocument,
    buildApplicationTracker,
    buildDeviceSettings,
    buildJobListing,
    buildJobSearch,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

type MenuItem = { label: string; run: () => void }

let menuItems: MenuItem[] = []
// The real menu is a native popover jsdom can't show; this records what it was given.
const ContextMenuStub = defineComponent({
    name: 'ContextMenu',
    setup(_, { expose }) {
        expose({ open: (_event: MouseEvent, items: MenuItem[]) => (menuItems = items) })
        return () => h('div')
    },
})

const STUBS = {
    ContextMenu: ContextMenuStub,
    CompanyLogo: true,
}

function entry(name: string, overrides: Partial<DocumentEntry> = {}): DocumentEntry {
    return {
        path: name,
        name,
        type: 'document',
        id: null,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: new Date(2026, 0, 1),
        ...overrides,
    }
}

const SEARCH = buildJobSearch({ id: 'search' })

function buildFolder(
    id: string,
    overrides: Partial<NavigatorFolder> & Pick<NavigatorFolder, 'section'>,
): NavigatorFolder {
    return {
        id,
        objectCreated: new Date(2026, 0, 1),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: null,
        parentId: null,
        name: id,
        color: null,
        documents: [],
        ...overrides,
    }
}

let wrapper: VueWrapper

function mountNavigator(
    entries: DocumentEntry[] | null,
    links: ApplicationDocument[] = [],
    error: string | null = null,
) {
    useJobSearchStore().jobSearches = [SEARCH]
    seedApplicationTrackers([
        buildApplicationTracker({
            id: 'tracker',
            jobSearchId: SEARCH.id,
            jobListing: buildJobListing({ jobTitle: 'Engineer' }),
            documents: links,
        }),
    ])
    wrapper = mount(DocumentNavigator, {
        props: { entries, error, focusedPath: null, dirtyPaths: new Set<string>() },
        global: { stubs: STUBS },
    })
}

beforeEach(() => {
    menuItems = []
    const view = useNavigatorView()
    Object.assign(view, {
        tab: 'documents',
        expanded: ['tracker'],
        query: '',
        onlyWithDocuments: false,
        collapsed: [],
        sort: 'name-asc',
        hideClosed: false,
    })
})

afterEach(() => wrapper.unmount())

/** Opens the menu of the row named `name` from its actions button. */
async function menuFor(name: string) {
    await wrapper.find(`button[aria-label="Actions for ${name}"]`).trigger('click')
    await flushPromises()
    return menuItems.map((i) => i.label)
}

async function choose(name: string, label: string) {
    await menuFor(name)
    menuItems.find((i) => i.label === label)!.run()
    await flushPromises()
}

describe('the menu of a row in "Other documents"', () => {
    it('offers a document every action but Unlink', async () => {
        mountNavigator([entry('Resume')])
        expect(await menuFor('Resume')).toEqual([
            'Rename',
            'Show in file explorer',
            'Make template',
            'Version history',
            'Edit style',
            'Export…',
            'Delete',
        ])
    })

    it('offers a loose markdown file Rename, Show, Make document and Delete', async () => {
        mountNavigator([entry('notes.md', { type: 'markdown' })])
        expect(await menuFor('notes.md')).toEqual([
            'Rename',
            'Show in file explorer',
            'Make document',
            'Delete',
        ])
    })

    it('offers a PDF only Show in file explorer', async () => {
        mountNavigator([entry('Old.pdf', { type: 'pdf', kind: null })])
        expect(await menuFor('Old.pdf')).toEqual(['Show in file explorer'])
    })
})

describe('the menu of a template', () => {
    beforeEach(() => {
        useNavigatorView().tab = 'templates'
    })

    it('offers the default no "Make default template"', async () => {
        mountNavigator([entry('Classic', { template: 'default' })])
        expect(await menuFor('Classic')).toEqual([
            'Rename',
            'Show in file explorer',
            'Remove from templates',
            'Version history',
            'Edit style',
            'Export…',
            'Delete',
        ])
    })

    it('offers another template "Make default template"', async () => {
        mountNavigator([
            entry('Classic', { template: 'default' }),
            entry('Sans', { template: 'template' }),
        ])
        expect(await menuFor('Sans')).toEqual([
            'Rename',
            'Show in file explorer',
            'Make default template',
            'Remove from templates',
            'Version history',
            'Edit style',
            'Export…',
            'Delete',
        ])
    })
})

describe("the menu of a row under an application's card", () => {
    it('adds Unlink for a linked document', async () => {
        mountNavigator(
            [entry('Acme resume', { id: 'doc-1' })],
            [buildApplicationDocument({ fileName: null, documentId: 'doc-1' })],
        )
        expect(await menuFor('Acme resume')).toEqual([
            'Rename',
            'Show in file explorer',
            'Make template',
            'Version history',
            'Edit style',
            'Export…',
            'Save PDF as…',
            'Mark as sent',
            'Unlink',
            'Delete',
        ])
    })

    it('offers a sent document its sent version, marking again and clearing (sc-259)', async () => {
        const link = buildApplicationDocument({
            fileName: null,
            documentId: 'doc-1',
            sentAt: new Date(2026, 10, 2),
            sentCommit: 'a'.repeat(40),
        })
        mountNavigator([entry('Acme resume', { id: 'doc-1' })], [link])
        expect(wrapper.text()).toContain('Sent Nov 2, 2026')
        const menu = await menuFor('Acme resume')
        expect(menu.slice(menu.indexOf('Save PDF as…'), menu.indexOf('Unlink'))).toEqual([
            'Save PDF as…',
            'Open sent version',
            'Mark as sent again',
            'Clear sent',
        ])
    })

    // covers RES-400
    it('shows when same-named files were attached, under the name (sc-821)', () => {
        const file = (day: number, fileName: string) =>
            buildApplicationDocument({ fileName, objectCreated: new Date(2026, 9, day) })
        mountNavigator([], [file(5, 'cv.pdf'), file(6, 'cv.pdf'), file(6, 'other.pdf')])
        const rows = (name: string) =>
            wrapper.findAll(`button[title="${name}"]`).map((row) => row.text())
        expect(rows('cv.pdf')).toEqual([
            expect.stringContaining('Attached Oct 5, 2026'),
            expect.stringContaining('Attached Oct 6, 2026'),
        ])
        expect(rows('other.pdf')).toEqual(['other.pdf'])
    })

    it('puts the attached and sent dates on lines of their own, in that order', () => {
        const file = (day: number, sentAt: Date | null) =>
            buildApplicationDocument({ objectCreated: new Date(2026, 9, day), sentAt })
        mountNavigator([], [file(5, new Date(2026, 10, 2)), file(6, null)])
        const lines = wrapper
            .find('button[title="resume.pdf"]')
            .findAll('span > span')
            .map((line) => line.text())
        expect(lines).toEqual(['resume.pdf', 'Attached Oct 5, 2026', 'Sent Nov 2, 2026'])
    })

    it('offers a linked file Show in file explorer, Mark as sent and Unlink', async () => {
        mountNavigator([], [buildApplicationDocument({ fileName: 'Resume.pdf' })])
        expect(await menuFor('Resume.pdf')).toEqual([
            'Show in file explorer',
            'Mark as sent',
            'Unlink',
        ])
    })

    it('offers a missing document only Unlink', async () => {
        mountNavigator([], [buildApplicationDocument({ fileName: null, documentId: 'gone' })])
        expect(await menuFor('Missing document')).toEqual(['Unlink'])
    })
})

describe('the Templates tab', () => {
    it('"Resume guide" emits openGuide (sc-299)', async () => {
        useNavigatorView().tab = 'templates'
        mountNavigator([])
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Resume guide')!
            .trigger('click')
        expect(wrapper.emitted('openGuide')).toHaveLength(1)
    })
})

describe('the header', () => {
    // covers RES-369
    it.each(['documents', 'templates'] as const)(
        '"Work journal" emits openJournal on the %s tab',
        async (tab) => {
            useNavigatorView().tab = tab
            mountNavigator([])
            await wrapper.find('button[aria-label="Work journal"]').trigger('click')
            expect(wrapper.emitted('openJournal')).toHaveLength(1)
        },
    )
})

describe('placeholder rows (APP-10)', () => {
    const placeholders = () => wrapper.findAllComponents(NavigatorRowsSkeleton)

    it.each(['documents', 'templates'] as const)(
        'show on the %s tab until the folder has been read',
        (tab) => {
            useNavigatorView().tab = tab
            mountNavigator(null)
            expect(placeholders().length).toBeGreaterThan(0)
        },
    )

    it.each(['documents', 'templates'] as const)(
        'stop on the %s tab when the read fails, leaving the error',
        (tab) => {
            useNavigatorView().tab = tab
            mountNavigator(null, [], 'The folder is missing.')
            expect(placeholders()).toHaveLength(0)
            expect(wrapper.find('[role="alert"]').text()).toBe('The folder is missing.')
        },
    )

    it('give way to the empty message once the folder is read', () => {
        mountNavigator([])
        expect(placeholders()).toHaveLength(0)
        expect(wrapper.text()).toContain('No other documents.')
    })
})

describe('menu actions', () => {
    it('"Edit style" emits editStyle with the document (sc-318)', async () => {
        const doc = entry('Resume', { hasStyle: true })
        mountNavigator([doc])
        await choose('Resume', 'Edit style')
        expect(wrapper.emitted('editStyle')).toEqual([[doc]])
    })

    it('"Make document" emits makeDocument with the loose file', async () => {
        const loose = entry('notes.md', { type: 'markdown' })
        mountNavigator([loose])
        await choose('notes.md', 'Make document')
        expect(wrapper.emitted('makeDocument')).toEqual([[loose]])
    })

    it('"Rename" turns a loose file\'s row into a field', async () => {
        mountNavigator([entry('notes.md', { type: 'markdown' })])
        await choose('notes.md', 'Rename')
        const input = wrapper.find('input[aria-label="Rename notes.md"]')
        expect((input.element as HTMLInputElement).value).toBe('notes')
    })

    it('"Delete" says whether the document is linked', async () => {
        const linked = entry('Acme resume', { id: 'doc-1' })
        const loose = entry('notes.md', { type: 'markdown' })
        mountNavigator(
            [linked, loose],
            [buildApplicationDocument({ fileName: null, documentId: 'doc-1' })],
        )
        await choose('Acme resume', 'Delete')
        await choose('notes.md', 'Delete')
        expect(wrapper.emitted('delete')).toEqual([
            [linked, true, expect.any(Function)],
            [loose, false, expect.any(Function)],
        ])
    })
})

// covers A11Y-32
describe('focus after a delete (sc-736)', () => {
    let entries: DocumentEntry[]
    let links: ApplicationDocument[]
    type SettleFocus = (removed: boolean) => Promise<unknown>
    let declined: boolean

    /** The navigator under a page that deletes and unlinks at once. */
    function mountPage(laterLinks: ApplicationDocument[] = [], folderId: string | null = null) {
        useJobSearchStore().jobSearches = [SEARCH]
        const seed = () =>
            seedApplicationTrackers(
                ['tracker', 'later'].map((id) =>
                    buildApplicationTracker({
                        id,
                        jobSearchId: SEARCH.id,
                        jobListing: buildJobListing({ jobTitle: id }),
                        documents: id === 'tracker' ? links : laterLinks,
                        folderId: id === 'tracker' ? folderId : null,
                    }),
                ),
            )
        seed()
        const shown = ref(entries)
        const busy = ref(false)
        wrapper = mount(
            defineComponent(
                () => () =>
                    h(DocumentNavigator, {
                        entries: shown.value,
                        busy: busy.value,
                        focusedPath: null,
                        dirtyPaths: new Set<string>(),
                        onDelete: (
                            entry: DocumentEntry,
                            _linked: boolean,
                            settleFocus: SettleFocus,
                        ) => {
                            if (declined) {
                                // As on the page: the rows are disabled while its dialog is up.
                                busy.value = true
                                void nextTick(() => {
                                    busy.value = false
                                    void settleFocus(false)
                                })
                                return
                            }
                            shown.value = shown.value.filter((e) => e.path !== entry.path)
                            void settleFocus(true)
                        },
                        onUnlink: (
                            _tracker: ApplicationTracker,
                            link: ApplicationDocument,
                            settleFocus: SettleFocus,
                        ) => {
                            links = links.filter((l) => l.id !== link.id)
                            seed()
                            void settleFocus(true)
                        },
                    }),
            ),
            { attachTo: document.body, global: { stubs: STUBS } },
        )
    }

    const focusedText = () => document.activeElement?.textContent?.trim()
    const focusedLabel = () => document.activeElement?.getAttribute('aria-label')

    beforeEach(() => {
        links = []
        declined = false
    })

    it("focuses the next document, the one before, then the folder's + button", async () => {
        entries = [entry('A'), entry('B'), entry('C')]
        mountPage()
        await choose('B', 'Delete')
        expect(focusedText()).toBe('C')
        await choose('C', 'Delete')
        expect(focusedText()).toBe('A')
        await choose('A', 'Delete')
        expect(focusedLabel()).toBe('Add to Other documents')
    })

    it('puts focus back on a document whose delete was declined', async () => {
        entries = [entry('A'), entry('B')]
        declined = true
        mountPage()
        await choose('B', 'Delete')
        expect(focusedText()).toBe('B')
    })

    // The page's links catch up from the push after a delete, but at once after an unlink.
    it.each(['Delete', 'Unlink'])(
        '%s goes to the next application when the filter hides the emptied one',
        async (action) => {
            useNavigatorView().onlyWithDocuments = true
            entries = [entry('One', { id: 'one' }), entry('Two', { id: 'two' })]
            links = [
                buildApplicationDocument({ id: 'link-one', fileName: null, documentId: 'one' }),
            ]
            mountPage([
                buildApplicationDocument({ id: 'link-two', fileName: null, documentId: 'two' }),
            ])
            await choose('One', action)
            expect(focusedText()).toBe('later')
        },
    )

    const documentLink = (id: string, documentId: string) =>
        buildApplicationDocument({ id, fileName: null, documentId })

    it('passes over an application whose only document was the one deleted', async () => {
        useNavigatorView().onlyWithDocuments = true
        entries = [entry('Shared', { id: 'shared' })]
        links = [documentLink('link-a', 'shared')]
        mountPage([documentLink('link-b', 'shared')])
        await choose('Shared', 'Delete')
        expect(focusedLabel()).toBe('New folder in Applications')
    })

    it('goes to an application that links another document too', async () => {
        useNavigatorView().onlyWithDocuments = true
        entries = [entry('Shared', { id: 'shared' }), entry('Other', { id: 'other' })]
        links = [documentLink('link-a', 'shared')]
        mountPage([documentLink('link-b', 'shared'), documentLink('link-c', 'other')])
        await choose('Shared', 'Delete')
        expect(focusedText()).toBe('later')
    })

    it('counts no folder the search drops with its last match', async () => {
        useNavigatorFolderStore().folders = [
            buildFolder('F', { section: 'other', documents: ['id:d1'] }),
        ]
        useNavigatorView().query = 'd'
        entries = ['d1', 'd2', 'd3'].map((id) => entry(id, { id }))
        mountPage()
        await choose('d1', 'Delete')
        expect(focusedText()).toBe('d2')
    })

    it.each(['Delete', 'Unlink'])(
        '%s passes over the folder the filter hides with its only application',
        async (action) => {
            useNavigatorView().onlyWithDocuments = true
            useNavigatorFolderStore().folders = [
                buildFolder('F', { section: 'applications', jobSearchId: SEARCH.id }),
            ]
            entries = [entry('One', { id: 'one' })]
            links = [documentLink('link-one', 'one')]
            mountPage([], 'F')
            await choose('One', action)
            expect(focusedLabel()).toBe('New folder in Applications')
        },
    )

    it('focuses the next template', async () => {
        useNavigatorView().tab = 'templates'
        entries = [entry('A', { template: 'default' }), entry('B', { template: 'template' })]
        mountPage()
        await choose('A', 'Delete')
        expect(focusedText()).toContain('B')
    })

    it("stays among an application's documents, then goes to its own row", async () => {
        entries = [entry('One', { id: 'one' }), entry('Two', { id: 'two' })]
        links = ['one', 'two'].map((id) =>
            buildApplicationDocument({ id: `link-${id}`, fileName: null, documentId: id }),
        )
        mountPage()
        await choose('One', 'Unlink')
        expect(focusedText()).toBe('Two')
        await choose('Two', 'Delete')
        expect(focusedText()).toBe('tracker')
    })

    // covers A11Y-35
    it("keeps focus on the application's row when the push moves it up", async () => {
        const view = useNavigatorView()
        view.sort = 'needs-work'
        view.expanded = ['first', 'second']
        entries = [entry('One', { id: 'one' }), entry('Two', { id: 'two' })]
        const held = { first: ['one'], second: ['two'] }
        const seed = (gone?: string) =>
            seedApplicationTrackers(
                Object.entries(held).map(([id, documents]) =>
                    buildApplicationTracker({
                        id,
                        jobSearchId: SEARCH.id,
                        jobListing: buildJobListing({ jobTitle: id }),
                        documents: documents
                            .filter((d) => d !== gone)
                            .map((d) => documentLink(`link-${d}`, d)),
                    }),
                ),
            )
        mountPage()
        seed()
        await flushPromises()
        const titles = () =>
            wrapper
                .findAll('[data-focus-row][data-focus-list]')
                .map((row) => row.attributes('data-focus-row')!)
        const title = titles()[1]
        const [name, id] = title === 'first' ? ['One', 'one'] : ['Two', 'two']

        await choose(name, 'Delete')
        expect(focusedText()).toBe(title)
        // Main's push lands after focus has moved.
        seed(id)
        await flushPromises()

        expect(titles()[0]).toBe(title)
        expect(focusedText()).toBe(title)
    })

    it('focuses the next folder', async () => {
        const api = fakeApi()
        const folders = ['X', 'Y'].map((id) => buildFolder(id, { section: 'other' }))
        useNavigatorFolderStore().folders = folders
        api.deleteNavigatorFolder.mockResolvedValue({
            folderIds: [],
            trackerIds: [],
            documents: [],
        })
        api.getAllNavigatorFolders.mockResolvedValue([folders[1]])
        entries = []
        mountPage()
        await choose('X', 'Delete')
        expect(focusedText()).toMatch(/^Y/)
    })
})

describe('clicking a loose markdown row', () => {
    it('emits open with the file, leaving the page to ask about making it a document', async () => {
        const loose = entry('notes.md', { type: 'markdown' })
        mountNavigator([loose])
        const row = wrapper.find('button[title="notes.md: not a document yet"]')
        await row.trigger('click')
        expect(wrapper.emitted('open')).toEqual([[loose]])
        expect(wrapper.emitted('makeDocument')).toBeUndefined()
    })
})

describe('folders (sc-375)', () => {
    const folder = (id: string, overrides: Partial<NavigatorFolder> = {}) =>
        buildFolder(id, { section: 'applications', jobSearchId: SEARCH.id, ...overrides })

    /** Two applications, "Filed" in folder Active and "Loose" at the top, plus `folders`. */
    function mountWithFolders(folders: NavigatorFolder[], entries: DocumentEntry[] | null = []) {
        useJobSearchStore().jobSearches = [SEARCH]
        seedApplicationTrackers([
            buildApplicationTracker({
                id: 'filed',
                jobSearchId: SEARCH.id,
                jobListing: buildJobListing({ jobTitle: 'Filed' }),
                folderId: 'Active',
            }),
            buildApplicationTracker({
                id: 'loose',
                jobSearchId: SEARCH.id,
                jobListing: buildJobListing({ jobTitle: 'Loose' }),
            }),
        ])
        useNavigatorFolderStore().folders = folders
        wrapper = mount(DocumentNavigator, {
            props: { entries, focusedPath: null, dirtyPaths: new Set<string>() },
            global: { stubs: STUBS },
        })
    }

    /** Folder and application names in the Applications folder, top to bottom. */
    const applicationRows = () =>
        wrapper
            .find('section[aria-label="Applications"]')
            .findAll('button[aria-expanded]')
            .map((b) =>
                b
                    .text()
                    .replace(/\s*\d+$/, '')
                    .trim(),
            )

    it('lists subfolders before the rows beside them, with their applications inside', () => {
        mountWithFolders([folder('Active'), folder('Empty')])
        expect(applicationRows()).toEqual(['Applications', 'Active', 'Filed', 'Empty', 'Loose'])
    })

    it('holds back the folders in Other documents until the folder has been read', async () => {
        mountWithFolders([folder('Drafts', { section: 'other' })], null)
        const other = () => wrapper.find('section[aria-label="Other documents"]').text()
        expect(other()).not.toContain('Drafts')

        await wrapper.setProps({ entries: [] })
        expect(other()).toContain('Drafts')
    })

    it("hides a closed subfolder's contents", async () => {
        mountWithFolders([folder('Active')])
        await wrapper
            .findAll('button')
            .find((b) => b.text().startsWith('Active'))!
            .trigger('click')
        expect(applicationRows()).toEqual(['Applications', 'Active', 'Loose'])
        expect(useNavigatorView().collapsed).toContain('folder:Active')
    })

    it('offers a subfolder New folder, Rename, Color… and Delete', async () => {
        mountWithFolders([folder('Active')])
        expect(await menuFor('Active')).toEqual(['New folder', 'Rename', 'Color…', 'Delete'])
    })

    it('offers no new folder at the deepest level', async () => {
        const chain = Array.from({ length: MAX_FOLDER_DEPTH }, (_, i) =>
            folder(`L${i + 1}`, { parentId: i ? `L${i}` : null }),
        )
        mountWithFolders(chain)
        const deepest = `L${MAX_FOLDER_DEPTH}`
        expect(wrapper.find(`button[aria-label="Add to ${deepest}"]`).exists()).toBe(false)
        expect(wrapper.find(`button[aria-label="Add to L${MAX_FOLDER_DEPTH - 1}"]`).exists()).toBe(
            true,
        )
        expect(await menuFor(deepest)).not.toContain('New folder')
    })

    it('"Delete" deletes the folder through the store', async () => {
        const api = fakeApi()
        api.deleteNavigatorFolder.mockResolvedValue({
            folderIds: [],
            trackerIds: [],
            documents: [],
        })
        api.getAllNavigatorFolders.mockResolvedValue([])
        mountWithFolders([folder('Active')])
        await choose('Active', 'Delete')
        expect(api.deleteNavigatorFolder).toHaveBeenCalledWith('Active')
    })

    it('"Collapse all" closes every folder and application; "Expand all" opens them', async () => {
        mountWithFolders([folder('Active')])
        await wrapper.find('button[aria-label="Collapse all"]').trigger('click')
        const view = useNavigatorView()
        expect(view.collapsed).toEqual(
            expect.arrayContaining(['applications', 'other', 'folder:Active']),
        )
        expect(view.expanded).toEqual([])
        await wrapper.find('button[aria-label="Expand all"]').trigger('click')
        expect(view.collapsed).toEqual([])
        expect([...view.expanded].sort()).toEqual(['filed', 'loose'])
    })

    it('shows only folders with a match while searching, open even if closed', async () => {
        useNavigatorView().collapsed = ['folder:Active']
        mountWithFolders([folder('Active'), folder('Empty')])
        useNavigatorView().query = 'filed'
        await flushPromises()
        expect(applicationRows()).toEqual(['Applications', 'Active', 'Filed'])
    })

    it('keeps Other documents subfolders closed while only an applications filter is on', async () => {
        useNavigatorView().collapsed = ['folder:Drafts']
        useNavigatorView().onlyWithDocuments = true
        mountWithFolders(
            [folder('Drafts', { section: 'other', jobSearchId: null, documents: ['id:doc-1'] })],
            [entry('Resume', { id: 'doc-1' })],
        )
        await flushPromises()
        const other = wrapper.find('section[aria-label="Other documents"]')
        expect(other.text()).toContain('Drafts')
        expect(other.text()).not.toContain('Resume')
    })

    it('files other documents by id, else by path', () => {
        mountWithFolders(
            [
                folder('Drafts', {
                    section: 'other',
                    jobSearchId: null,
                    documents: ['id:doc-1', 'path:notes.md'],
                }),
            ],
            [
                entry('Resume', { id: 'doc-1' }),
                entry('notes.md', { type: 'markdown' }),
                entry('Loose doc'),
            ],
        )
        const rows = wrapper
            .find('section[aria-label="Other documents"]')
            .findAll('button')
            .map((b) =>
                b
                    .text()
                    .replace(/\s*\d+$/, '')
                    .trim(),
            )
            .filter(Boolean)
        expect(rows).toEqual(['Other documents', 'Drafts', 'notes.md', 'Resume', 'Loose doc'])
    })

    describe('"Move to…" (sc-432)', () => {
        beforeAll(() => {
            // jsdom has no showModal; the list renders either way.
            Object.assign(HTMLDialogElement.prototype, {
                showModal(this: HTMLDialogElement) {
                    this.setAttribute('open', '')
                },
                close(this: HTMLDialogElement) {
                    this.removeAttribute('open')
                    this.dispatchEvent(new Event('close'))
                },
            })
        })

        /** The dialog's rows as their text, `(off)` marking a disabled one. */
        const moveDialog = () => wrapper.findComponent(NavigatorMoveDialog)
        const moveRows = () =>
            moveDialog()
                .findAll('li button')
                .map((b) => `${b.text()}${b.attributes('disabled') === undefined ? '' : ' (off)'}`)

        it('is offered on a subfolder, an application and an Other documents row', async () => {
            mountWithFolders(
                [
                    folder('Active'),
                    folder('Archive'),
                    folder('Drafts', { section: 'other', jobSearchId: null }),
                ],
                [entry('Resume')],
            )
            expect(await menuFor('Active')).toContain('Move to…')
            expect(await menuFor('Loose')).toContain('Move to…')
            expect(await menuFor('Resume')).toContain('Move to…')
        })

        it('is not offered with nowhere else to go', async () => {
            mountWithFolders([folder('Active')], [entry('Resume')])
            expect(await menuFor('Active')).not.toContain('Move to…')
            expect(await menuFor('Resume')).not.toContain('Move to…')
        })

        it('lists the top folder and the folders it can go into, its own as current', async () => {
            mountWithFolders([
                folder('Active'),
                folder('Inner', { parentId: 'Active' }),
                folder('Archive'),
            ])
            await choose('Active', 'Move to…')
            expect(moveDialog().find('h2').text()).toBe('Move “Active” to')
            expect(moveRows()).toEqual(['ApplicationsCurrent (off)', 'Archive'])
        })

        it('moves through the folder store and closes', async () => {
            const api = fakeApi()
            api.moveApplicationToFolder.mockResolvedValue(true)
            mountWithFolders([folder('Active'), folder('Archive')])
            await choose('Filed', 'Move to…')
            expect(moveRows()).toEqual(['Applications', 'ActiveCurrent (off)', 'Archive'])

            await moveDialog()
                .findAll('li button')
                .find((b) => b.text() === 'Archive')!
                .trigger('click')
            await flushPromises()
            expect(api.moveApplicationToFolder).toHaveBeenCalledWith('filed', 'Archive')
            expect(moveDialog().findAll('li').length).toBe(0)
        })

        it('is undone like a drop', async () => {
            resetUndo()
            const release = setUndoScope(() => 'page')
            const api = fakeApi()
            api.moveApplicationToFolder.mockResolvedValue(true)
            mountWithFolders([folder('Active'), folder('Archive')])
            await choose('Filed', 'Move to…')
            await moveDialog()
                .findAll('li button')
                .find((b) => b.text() === 'Applications')!
                .trigger('click')
            await flushPromises()
            expect(api.moveApplicationToFolder).toHaveBeenLastCalledWith('filed', null)

            await undo()
            expect(api.moveApplicationToFolder).toHaveBeenLastCalledWith('filed', 'Active')
            release()
        })

        it('"Cancel" closes without moving', async () => {
            const api = fakeApi()
            mountWithFolders([folder('Active'), folder('Archive')])
            await choose('Filed', 'Move to…')
            await moveDialog()
                .findAll('button')
                .find((b) => b.text() === 'Cancel')!
                .trigger('click')
            expect(moveDialog().findAll('li').length).toBe(0)
            expect(api.moveApplicationToFolder).not.toHaveBeenCalled()
        })

        it('moves a file filed by path before it had an id from where it shows', async () => {
            const api = fakeApi()
            api.moveDocumentToFolder.mockResolvedValue(true)
            api.getAllNavigatorFolders.mockResolvedValue([])
            mountWithFolders(
                [
                    folder('Drafts', {
                        section: 'other',
                        jobSearchId: null,
                        documents: ['path:r.md'],
                    }),
                ],
                [entry('Resume', { id: 'doc-1', path: 'r.md' })],
            )
            await choose('Resume', 'Move to…')
            expect(moveRows()).toEqual(['Other documents', 'DraftsCurrent (off)'])
            await moveDialog().findAll('li button')[0].trigger('click')
            await flushPromises()
            expect(api.moveDocumentToFolder).toHaveBeenCalledWith('path:r.md', null)
        })
    })

    it('"Sort" ticks the current order and picks another', async () => {
        mountWithFolders([])
        await wrapper.find('button[aria-label="Sort"]').trigger('click')
        await flushPromises()
        const items = menuItems as (MenuItem & { checked?: boolean })[]
        expect(items.map((i) => [i.label, i.checked])).toEqual([
            ['Name (A–Z)', true],
            ['Name (Z–A)', false],
            ['Last updated', false],
            ['Needs work', false],
        ])
        items[1].run()
        expect(useNavigatorView().sort).toBe('name-desc')
    })
})

describe('"New resume with AI…" (sc-297)', () => {
    async function menuOf(label: string) {
        await wrapper.find(`button[aria-label="${label}"]`).trigger('click')
        await flushPromises()
        return menuItems.map((i) => i.label)
    }

    it('is offered on Other documents and an application only while AI is on', async () => {
        // Taken before any await, when the active pinia is still this test's (sc-711, docs/testing.md).
        const device = useDeviceSettingsStore()
        mountNavigator([])
        expect(await menuOf('Add to Other documents')).not.toContain('New resume with AI…')
        device.settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        expect(await menuOf('Add to Other documents')).toContain('New resume with AI…')
        expect(await menuOf('Actions for Engineer')).toContain('New resume with AI…')
    })

    it('emits newWithAi with the application it was picked on, or none', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        mountNavigator([])
        await menuOf('Actions for Engineer')
        menuItems.find((i) => i.label === 'New resume with AI…')!.run()
        await menuOf('Add to Other documents')
        menuItems.find((i) => i.label === 'New resume with AI…')!.run()
        const emitted = wrapper.emitted('newWithAi')!
        expect((emitted[0][0] as { id: string }).id).toBe('tracker')
        expect(emitted[1]).toEqual([null])
    })
})

// covers RES-363
describe('"Tailor with AI" (sc-293)', () => {
    const LINKED = [
        buildApplicationDocument({ fileName: null, documentId: 'doc-1' }),
        buildApplicationDocument({ fileName: null, documentId: 'doc-2' }),
    ]
    const ENTRIES = [
        entry('Acme resume', { id: 'doc-1' }),
        entry('Acme letter', { id: 'doc-2', kind: 'cover-letter' }),
        entry('Loose resume', { id: 'doc-3' }),
    ]

    it('leads the menu of a resume linked to an application while AI is on, emitting it', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        mountNavigator(ENTRIES, LINKED)
        expect((await menuFor('Acme resume'))[0]).toBe('Tailor with AI')
        menuItems[0].run()
        expect((wrapper.emitted('tailor')![0][0] as DocumentEntry).path).toBe('Acme resume')
    })

    it("isn't on a cover letter, a resume no application links, or with AI off", async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        mountNavigator(ENTRIES, LINKED)
        expect(await menuFor('Acme letter')).not.toContain('Tailor with AI')
        expect(await menuFor('Loose resume')).not.toContain('Tailor with AI')
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: false })
        expect(await menuFor('Acme resume')).not.toContain('Tailor with AI')
    })
})
