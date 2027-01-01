// The resume page's navigator: its saved view, which documents show under each
// application, how cards filter and sort, and what lands in "other documents".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type { ApplicationDocument, ApplicationTracker, NavigatorFolder } from '../../../src/models'
import {
    applicationCards,
    cardBases,
    currentStatuses,
    matchesQuery,
    navigatorItems,
    navigatorRank,
    navigatorTemplates,
    otherDocuments,
    navigatorTree,
    parseNavigatorView,
    shownCards,
    treeKeys,
    type NavigatorSort,
    type NavigatorView,
} from '../../../src/composables/documentNavigator'
import { documentLinks } from '../../../src/composables/documentLinks'
import type { DocumentEntry } from '../../../src/shared/documents'
import {
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildJobListing,
} from '../helpers/models'

const LONG_AGO = new Date(2026, 0, 1)
const now = new Date(2026, 5, 15)
const day = (n: number) => new Date(2026, 5, n)

function entry(path: string, overrides: Partial<DocumentEntry> = {}): DocumentEntry {
    return {
        path,
        name: path.split('/').pop()!,
        type: 'document',
        id: null,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: LONG_AGO,
        ...overrides,
    }
}

function link(overrides: Partial<ApplicationDocument>): ApplicationDocument {
    return {
        id: crypto.randomUUID(),
        objectCreated: LONG_AGO,
        objectUpdated: null,
        objectDeleted: null,
        kind: 'resume',
        fileName: null,
        documentId: null,
        sentAt: null,
        sentCommit: null,
        ...overrides,
    }
}

function tracker(
    opts: {
        title?: string
        company?: string | null
        documents?: ApplicationDocument[]
        status?: ApplicationTracker['statuses'][number]['kind']
        updated?: Date
    } = {},
): ApplicationTracker {
    return buildApplicationTracker({
        objectCreated: LONG_AGO,
        objectUpdated: opts.updated ?? null,
        jobListing: buildJobListing({
            objectCreated: LONG_AGO,
            jobTitle: opts.title ?? 'Engineer',
            company: opts.company === null ? null : buildCompany({ name: opts.company ?? 'Acme' }),
        }),
        documents: opts.documents ?? [],
        statuses: opts.status
            ? [
                  buildApplicationTrackerStatus({
                      objectCreated: LONG_AGO,
                      kind: opts.status,
                      completed: true,
                  }),
              ]
            : [],
    })
}

const DEFAULT_VIEW = {
    expanded: [],
    query: '',
    onlyWithDocuments: false,
    tab: 'documents',
    collapsed: [],
    sort: 'name-asc',
    hideClosed: false,
}

describe('parseNavigatorView', () => {
    it.each([null, 5, [], 'view'])('falls back to the defaults for %j', (raw) => {
        expect(parseNavigatorView(raw)).toEqual(DEFAULT_VIEW)
    })

    it('reads a saved view', () => {
        const raw = {
            expanded: ['a', 'b'],
            query: 'eng',
            onlyWithDocuments: true,
            tab: 'templates',
            collapsed: ['folder:f1', 'coverLetterTemplates', 'other'],
            sort: 'needs-work',
            hideClosed: true,
        }
        expect(parseNavigatorView(raw)).toEqual({
            expanded: ['a', 'b'],
            query: 'eng',
            onlyWithDocuments: true,
            tab: 'templates',
            collapsed: ['other', 'coverLetterTemplates', 'folder:f1'],
            sort: 'needs-work',
            hideClosed: true,
        })
    })

    it('drops what it does not recognize', () => {
        const raw = {
            expanded: ['a', 3, null],
            query: 7,
            onlyWithDocuments: 'true',
            tab: 'pdfs',
            collapsed: ['applications', 'nope', 'folder:', 4],
            sort: 'random',
            hideClosed: 'yes',
        }
        expect(parseNavigatorView(raw)).toEqual({
            ...DEFAULT_VIEW,
            expanded: ['a'],
            collapsed: ['applications'],
        })
    })

    it('ignores fields that are not lists', () => {
        expect(parseNavigatorView({ expanded: 'a', collapsed: 'other' })).toEqual(DEFAULT_VIEW)
    })
})

describe('useNavigatorView', () => {
    // One shared view per module load, so each test gets a fresh module.
    async function load() {
        vi.resetModules()
        return (await import('../../../src/composables/documentNavigator')).useNavigatorView
    }

    beforeEach(() => localStorage.clear())
    afterEach(() => vi.restoreAllMocks())

    it('reads the saved view', async () => {
        localStorage.setItem('documentNavigator', JSON.stringify({ query: 'acme' }))
        expect((await load())().query).toBe('acme')
    })

    it('saves changes', async () => {
        const view = (await load())()
        view.tab = 'templates'
        await nextTick()
        expect(JSON.parse(localStorage.getItem('documentNavigator')!)).toMatchObject({
            tab: 'templates',
        })
    })

    it('hands every caller the same view', async () => {
        const useNavigatorView = await load()
        expect(useNavigatorView()).toBe(useNavigatorView())
    })

    it('uses the defaults when storage is unavailable', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('denied')
        })
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('denied')
        })
        const view = (await load())()
        expect({ ...view }).toEqual(DEFAULT_VIEW)
        view.query = 'x'
        await nextTick()
        expect(view.query).toBe('x')
    })
})

describe('navigatorTemplates', () => {
    it('groups templates by kind, default first, skipping the rest', () => {
        const plain = entry('a.md', { template: 'template' })
        const fallback = entry('b.md', { template: 'default' })
        const letter = entry('c.md', { template: 'template', kind: 'cover-letter' })
        const notTemplate = entry('d.md')
        const pdf = entry('e.pdf', { type: 'pdf', template: 'template' })
        const loose = entry('f.md', { type: 'markdown', template: 'default' })
        expect(navigatorTemplates([plain, fallback, letter, notTemplate, pdf, loose])).toEqual({
            resume: [fallback, plain],
            'cover-letter': [letter],
        })
    })
})

describe('navigatorItems', () => {
    it('names a file link by its attached name', () => {
        const resume = link({ fileName: 'Resume.pdf' })
        const letter = link({ fileName: 'Letter.docx', kind: 'cover-letter' })
        expect(
            navigatorItems(tracker({ documents: [resume, letter] }), documentLinks([], [])),
        ).toEqual([
            { key: resume.id, name: 'Resume.pdf', kind: 'resume', entry: null, link: resume },
            {
                key: letter.id,
                name: 'Letter.docx',
                kind: 'cover-letter',
                entry: null,
                link: letter,
            },
        ])
    })

    it('resolves a folder link to its entry', () => {
        const doc = entry('jobs/acme.md', { id: 'doc-1' })
        const linked = link({ documentId: 'doc-1' })
        const t = tracker({ documents: [linked] })
        expect(navigatorItems(t, documentLinks([doc], [t]))).toEqual([
            { key: linked.id, name: 'acme.md', kind: 'resume', entry: doc, link: linked },
        ])
    })

    it('shows a link whose document is gone', () => {
        const linked = link({ documentId: 'gone', kind: 'cover-letter' })
        expect(navigatorItems(tracker({ documents: [linked] }), documentLinks([], []))).toEqual([
            {
                key: linked.id,
                name: 'Missing document',
                kind: 'cover-letter',
                entry: null,
                link: linked,
            },
        ])
    })
})

describe('matchesQuery', () => {
    const t = tracker({ title: 'Senior Engineer', company: 'Acme Corp' })

    it('matches everything when blank', () => {
        expect(matchesQuery(t, '')).toBe(true)
        expect(matchesQuery(t, '   ')).toBe(true)
    })

    it('needs every word, in the title or company, ignoring case', () => {
        expect(matchesQuery(t, 'senior acme')).toBe(true)
        expect(matchesQuery(t, '  ENGINEER   corp ')).toBe(true)
        expect(matchesQuery(t, 'senior globex')).toBe(false)
    })

    it('matches on the title alone when there is no company', () => {
        const solo = tracker({ title: 'Engineer', company: null })
        expect(matchesQuery(solo, 'engineer')).toBe(true)
        expect(matchesQuery(solo, 'acme')).toBe(false)
    })
})

describe('navigatorRank', () => {
    it.each([
        ['rejected', 1, 3],
        ['withdrawn', 0, 3],
        ['ghosted', 2, 3],
        ['accepted', 1, 3],
        ['applied', 1, 2],
        ['applied', 0, 1],
        ['saved', 0, 0],
        [null, 0, 0],
        ['saved', 1, 1],
        [null, 1, 1],
        ['interview', 0, 1],
        ['offer', 2, 1],
    ] as const)('%s with %i documents ranks %i', (kind, count, rank) => {
        expect(navigatorRank(kind, count)).toBe(rank)
    })
})

// The navigator's two steps together: every card, then the ones the view shows.
const navigatorCards = (
    trackers: ApplicationTracker[],
    links: ReturnType<typeof documentLinks>,
    view: Parameters<typeof shownCards>[1],
    options: Parameters<typeof currentStatuses>[1],
) => shownCards(cardsOf(trackers, links, options), view)

const cardsOf = (
    trackers: ApplicationTracker[],
    links: ReturnType<typeof documentLinks>,
    options: Parameters<typeof currentStatuses>[1],
) => applicationCards(cardBases(trackers, links), currentStatuses(trackers, options))

describe('navigatorCards', () => {
    const options = { autoComplete: true, now }
    const view = (overrides: Partial<NavigatorView> = {}) => ({
        query: '',
        onlyWithDocuments: false,
        hideClosed: false,
        sort: 'name-asc' as const,
        ...overrides,
    })
    const titles = (cards: { tracker: ApplicationTracker }[]) =>
        cards.map((c) => c.tracker.jobListing.jobTitle)

    it('filters by the search and by having documents', () => {
        const withDoc = tracker({ title: 'Has docs', documents: [link({ fileName: 'a.pdf' })] })
        const without = tracker({ title: 'No docs' })
        expect(
            titles(
                navigatorCards(
                    [withDoc, without],
                    documentLinks([], []),
                    view({ query: 'docs' }),
                    options,
                ),
            ),
        ).toEqual(['Has docs', 'No docs'])
        expect(
            titles(
                navigatorCards(
                    [withDoc, without],
                    documentLinks([], []),
                    view({ query: 'has' }),
                    options,
                ),
            ),
        ).toEqual(['Has docs'])
        expect(
            titles(
                navigatorCards(
                    [withDoc, without],
                    documentLinks([], []),
                    view({ onlyWithDocuments: true }),
                    options,
                ),
            ),
        ).toEqual(['Has docs'])
    })

    it('sorts needs-work by rank, then most recently updated', () => {
        const rejected = tracker({ title: 'Rejected', status: 'rejected', updated: day(14) })
        const saved = tracker({ title: 'Saved', status: 'saved', updated: day(2) })
        const olderInterview = tracker({ title: 'Older', status: 'interview', updated: day(3) })
        const newerInterview = tracker({ title: 'Newer', status: 'interview', updated: day(10) })
        const cards = navigatorCards(
            [rejected, olderInterview, saved, newerInterview],
            documentLinks([], []),
            view({ sort: 'needs-work' }),
            options,
        )
        expect(titles(cards)).toEqual(['Saved', 'Newer', 'Older', 'Rejected'])
        expect(cards.map((c) => c.rank)).toEqual([0, 1, 1, 3])
    })

    it("counts a linked document's edit as the card's last update", () => {
        const doc = entry('acme.md', { id: 'doc-1', modified: day(12) })
        const edited = tracker({
            title: 'Edited doc',
            status: 'interview',
            updated: day(5),
            documents: [link({ documentId: 'doc-1' })],
        })
        const touched = tracker({ title: 'Touched', status: 'interview', updated: day(8) })
        const cards = navigatorCards(
            [touched, edited],
            documentLinks([doc], [edited]),
            view({ sort: 'updated' }),
            options,
        )
        expect(titles(cards)).toEqual(['Edited doc', 'Touched'])
        expect(cards[0].updated).toBe(day(12).getTime())
        expect(cards[0].items[0].entry).toBe(doc)
    })

    it('sorts by name in natural order, either way, title then company', () => {
        const ten = tracker({ title: 'Engineer 10' })
        const two = tracker({ title: 'engineer 2' })
        const globex = tracker({ title: 'Analyst', company: 'Globex' })
        const acme = tracker({ title: 'Analyst', company: 'Acme' })
        const all = [ten, globex, two, acme]
        const sorted = (sort: NavigatorSort) =>
            navigatorCards(all, documentLinks([], []), view({ sort }), options).map(
                (c) => `${c.tracker.jobListing.jobTitle}/${c.tracker.jobListing.company?.name}`,
            )
        expect(sorted('name-asc')).toEqual([
            'Analyst/Acme',
            'Analyst/Globex',
            'engineer 2/Acme',
            'Engineer 10/Acme',
        ])
        expect(sorted('name-desc')).toEqual([
            'Engineer 10/Acme',
            'engineer 2/Acme',
            'Analyst/Globex',
            'Analyst/Acme',
        ])
    })

    it('hides rejected, withdrawn and ghosted applications when asked', () => {
        const open = tracker({ title: 'Open', status: 'interview' })
        const closed = ['rejected', 'withdrawn', 'ghosted'].map((status) =>
            tracker({ title: status, status: status as 'rejected' }),
        )
        expect(
            titles(
                navigatorCards(
                    [open, ...closed],
                    documentLinks([], []),
                    view({ hideClosed: true }),
                    options,
                ),
            ),
        ).toEqual(['Open'])
    })

    it('resolves a shared id to the first entry in list order', () => {
        const first = entry('a.md', { id: 'same' })
        const copy = entry('b.md', { id: 'same' })
        const t = tracker({ documents: [link({ documentId: 'same' })] })
        expect(
            navigatorCards([t], documentLinks([first, copy], [t]), view(), options)[0].items[0]
                .entry,
        ).toBe(first)
    })

    it("carries the application's current status, which the rank is read from", () => {
        const applied = tracker({ status: 'applied' })
        const cards = cardsOf([applied, tracker()], documentLinks([], []), options)
        expect(cards.map((c) => c.status)).toEqual([applied.statuses[0], null])
    })

    it('makes a card for every application in the order given, whatever the view hides', () => {
        const all = [tracker({ title: 'B', status: 'rejected' }), tracker({ title: 'A' })]
        expect(titles(cardsOf(all, documentLinks([], []), options))).toEqual(['B', 'A'])
    })

    it('filters and sorts the cards it is given, without making them again or reordering them', () => {
        const all = [tracker({ title: 'B' }), tracker({ title: 'A' }), tracker({ title: 'C' })]
        const cards = cardsOf(all, documentLinks([], []), options)
        const [match, ...rest] = shownCards(cards, view({ query: 'b' }))
        expect(match).toBe(cards[0])
        expect(rest).toEqual([])
        expect(titles(shownCards(cards, view({ sort: 'name-desc' })))).toEqual(['C', 'B', 'A'])
        expect(titles(cards)).toEqual(['B', 'A', 'C'])
    })

    describe('as the clock ticks', () => {
        // An interview at noon on the 15th, logged before: done once the clock passes it.
        const interview = () =>
            buildApplicationTracker({
                statuses: [
                    buildApplicationTrackerStatus({
                        objectCreated: LONG_AGO,
                        kind: 'interview',
                        eventDate: new Date(2026, 5, 15, 12),
                        eventHasTime: true,
                    }),
                ],
            })
        const at = (hour: number, minute = 0) => ({
            autoComplete: true,
            now: new Date(2026, 5, 15, hour, minute),
        })

        it('keeps the statuses and every card when a tick completes no step', () => {
            const trackers = [interview(), tracker({ status: 'applied' })]
            const bases = cardBases(trackers, documentLinks([], []))
            const before = currentStatuses(trackers, at(9))
            const after = currentStatuses(trackers, at(9, 1), before)
            expect(after).toBe(before)
            const cards = applicationCards(bases, before)
            const again = applicationCards(bases, after, cards)
            expect(again.map((c, i) => c === cards[i])).toEqual([true, true])
        })

        it('changes only the card whose step completed', () => {
            const trackers = [interview(), tracker({ status: 'applied' })]
            const bases = cardBases(trackers, documentLinks([], []))
            const before = currentStatuses(trackers, at(11, 59))
            const after = currentStatuses(trackers, at(12), before)
            expect(after).not.toBe(before)
            const cards = applicationCards(bases, before)
            const again = applicationCards(bases, after, cards)
            expect(again.map((c, i) => c === cards[i])).toEqual([false, true])
            expect([cards[0].status, again[0].status]).toEqual([null, trackers[0].statuses[0]])
        })

        it("makes a card again when the application's documents were read again", () => {
            const trackers = [tracker()]
            const statuses = currentStatuses(trackers, at(9))
            const cards = applicationCards(cardBases(trackers, documentLinks([], [])), statuses)
            const reread = cardBases(trackers, documentLinks([], []))
            expect(applicationCards(reread, statuses, cards)[0]).not.toBe(cards[0])
        })
    })
})

describe('otherDocuments', () => {
    it('lists files that are neither templates nor linked, newest first', () => {
        const old = entry('old.md', { modified: day(1) })
        const recent = entry('recent.md', { modified: day(9) })
        const template = entry('template.md', { template: 'template' })
        const linked = entry('linked.md', { id: 'doc-1' })
        const elsewhere = entry('elsewhere.md', { id: 'doc-2' })
        const trackers = [
            tracker({ documents: [link({ documentId: 'doc-1' })] }),
            tracker({ documents: [link({ documentId: 'doc-2' }), link({ fileName: 'x.pdf' })] }),
        ]
        const all = [old, template, linked, recent, elsewhere]
        expect(otherDocuments(all, documentLinks(all, trackers))).toEqual([recent, old])
    })

    it('keeps the names that match every searched word, sorted as asked', () => {
        const b = entry('drafts/Backend 10', { modified: day(1) })
        const a = entry('drafts/backend 2', { modified: day(9) })
        const other = entry('drafts/Frontend', { modified: day(5) })
        expect(
            otherDocuments([b, other, a], documentLinks([], []), {
                query: 'BACK',
                sort: 'name-asc',
            }),
        ).toEqual([a, b])
        expect(
            otherDocuments([b, other, a], documentLinks([], []), { query: '', sort: 'name-desc' }),
        ).toEqual([other, b, a])
    })

    it('keeps a file whose id no link points at', () => {
        const unlinked = entry('mine.md', { id: 'doc-9' })
        const trackers = [tracker({ documents: [link({ documentId: 'doc-1' })] })]
        expect(otherDocuments([unlinked], documentLinks([unlinked], trackers))).toEqual([unlinked])
    })

    it('lists a copy sharing a linked id, since the link points at the first', () => {
        const first = entry('a', { id: 'doc-1' })
        const copy = entry('b', { id: 'doc-1' })
        const trackers = [tracker({ documents: [link({ documentId: 'doc-1' })] })]
        expect(otherDocuments([first, copy], documentLinks([first, copy], trackers))).toEqual([
            copy,
        ])
    })
})

describe('navigatorTree', () => {
    const folder = (id: string, name: string, parentId: string | null = null): NavigatorFolder => ({
        id,
        objectCreated: LONG_AGO,
        objectUpdated: null,
        objectDeleted: null,
        section: 'other',
        jobSearchId: null,
        parentId,
        name,
        color: null,
        documents: [],
    })
    type Item = { name: string; folder: string | null }
    const tree = (
        folders: NavigatorFolder[],
        items: Item[],
        options: { sort?: NavigatorSort; prune?: boolean } = {},
    ) =>
        navigatorTree(folders, items, (i) => i.folder, {
            sort: options.sort ?? 'name-asc',
            prune: options.prune ?? false,
        })

    it('puts folders first by natural name, then the items in the order given', () => {
        const level = tree(
            [folder('b', 'Folder 10'), folder('a', 'folder 2')],
            [
                { name: 'y', folder: null },
                { name: 'x', folder: null },
            ],
        )
        expect(level.folders.map((n) => n.folder.name)).toEqual(['folder 2', 'Folder 10'])
        expect(level.items.map((i) => i.name)).toEqual(['y', 'x'])
    })

    it('reverses the folders for Z–A', () => {
        const level = tree([folder('a', 'A'), folder('b', 'B')], [], { sort: 'name-desc' })
        expect(level.folders.map((n) => n.folder.name)).toEqual(['B', 'A'])
    })

    it('nests subfolders with their depth and counts every item under a folder', () => {
        const level = tree(
            [folder('top', 'Top'), folder('mid', 'Mid', 'top'), folder('low', 'Low', 'mid')],
            [
                { name: 'in top', folder: 'top' },
                { name: 'in low', folder: 'low' },
                { name: 'loose', folder: null },
            ],
        )
        const top = level.folders[0]
        expect(top.depth).toBe(1)
        expect(top.count).toBe(2)
        expect(top.items.map((i) => i.name)).toEqual(['in top'])
        expect(top.folders[0].folders[0].depth).toBe(3)
        expect(top.folders[0].folders[0].items.map((i) => i.name)).toEqual(['in low'])
        expect(level.count).toBe(3)
    })

    it('puts an item or folder whose folder is gone at the top', () => {
        const level = tree([folder('orphan', 'Orphan', 'gone')], [{ name: 'lost', folder: 'gone' }])
        expect(level.folders.map((n) => n.folder.id)).toEqual(['orphan'])
        expect(level.items.map((i) => i.name)).toEqual(['lost'])
    })

    it('leaves out folders with nothing under them when pruning', () => {
        const folders = [
            folder('full', 'Full'),
            folder('empty', 'Empty'),
            folder('in', 'In', 'full'),
        ]
        const items = [{ name: 'x', folder: 'in' }]
        expect(tree(folders, items).folders.map((n) => n.folder.id)).toEqual(['empty', 'full'])
        const pruned = tree(folders, items, { prune: true })
        expect(pruned.folders.map((n) => n.folder.id)).toEqual(['full'])
        expect(pruned.folders[0].folders.map((n) => n.folder.id)).toEqual(['in'])
    })

    it('lists every folder key for collapse and expand all', () => {
        const level = tree([folder('a', 'A'), folder('b', 'B', 'a')], [])
        expect(treeKeys(level)).toEqual(['folder:a', 'folder:b'])
    })
})
