// The resume page's navigator in its frame: three templates (?templates=none
// drops the cover letter's, showing "Create template"), applications with a
// folder document, a file link and a missing document, and documents nothing
// links, a loose markdown file among them. Backend has a full template, the
// other documents a style.typ. Actions log to the console. Folders (sc-375) run on an
// in-memory stand-in for window.api, so new, rename, color, drag and delete all work.
import { defineComponent, h, ref } from 'vue'

import DocumentNavigator from '../../../src/components/resume/DocumentNavigator.vue'
import ResumeEmptyState from '../../../src/components/resume/ResumeEmptyState.vue'
import ResumeWorkspace from '../../../src/components/resume/ResumeWorkspace.vue'
import type {
    ApplicationDocument,
    ApplicationTracker,
    DeletedFolderContents,
    NavigatorFolder,
    NewNavigatorFolder,
} from '../../../src/models'
import { DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import type { DocumentEntry, DocumentKind, TemplateRole } from '../../../src/shared/documents'

import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useNavigatorFolderStore } from '../../../src/store/navigatorFolders'
import type { DocumentKey } from '../../../src/shared/navigatorFolders'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'

const now = new Date()
const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000)
const meta = (created = now) => ({
    objectCreated: created,
    objectUpdated: null,
    objectDeleted: null,
})
let seq = 0

function entry(
    path: string,
    kind: DocumentKind | null,
    age: number,
    template: TemplateRole = null,
    templateName: string | null = null,
): DocumentEntry {
    return {
        path,
        name: path.split('/').pop()!,
        type: !kind ? 'pdf' : path.endsWith('.md') ? 'markdown' : 'document',
        id: kind ? `id-${path}` : null,
        kind,
        template,
        templateName,
        modified: day(-age),
        ...(kind && !path.endsWith('.md') && { hasStyle: path !== 'Backend' }),
    }
}

const withoutCoverTemplate = new URLSearchParams(location.search).get('templates') === 'none'

const entries: DocumentEntry[] = [
    entry('Backend', 'resume', 8, 'template', 'Backend IC'),
    entry('Classic Resume', 'resume', 10, 'default'),
    ...(withoutCoverTemplate ? [] : [entry('Classic Cover Letter', 'cover-letter', 12, 'default')]),
    entry('jobs/Acme Corp - Senior Backend Engineer/Resume', 'resume', 1),
    entry('jobs/Acme Corp - Senior Backend Engineer/Cover Letter', 'cover-letter', 2),
    entry('jobs/Globex - Platform Engineer/Resume', 'resume', 6),
    entry('drafts/Old idea', 'resume', 30),
    entry('drafts/from another app.md', 'resume', 35),
    entry('scans/offer.pdf', null, 40),
]

function link(kind: DocumentKind, target: { documentId: string } | { fileName: string }) {
    return {
        id: `d${++seq}`,
        ...meta(),
        kind,
        fileName: null,
        documentId: null,
        ...target,
    } as ApplicationDocument
}

function tracker(
    jobTitle: string,
    company: string,
    age: number,
    status: string,
    documents: ApplicationDocument[],
): ApplicationTracker {
    const option = DEFAULT_STATUS_OPTIONS.find((o) => o.status === status)!
    return {
        id: `t${++seq}`,
        ...meta(day(-age)),
        jobSearchId: 'js',
        jobListing: {
            id: `l${++seq}`,
            ...meta(day(-age)),
            jobTitle,
            company: {
                id: `c${++seq}`,
                ...meta(),
                name: company,
            } as ApplicationTracker['jobListing']['company'],
            hirer: null,
            jobListingUrl: null,
            datePosted: null,
            employmentType: null,
            engagementType: null,
            contractLengthMonths: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            location: null,
            travelPercent: null,
            seniority: null,
            companyLocationId: null,
            skills: [],
            compensation: null,
        },
        stepsUpdated: day(-age),
        statuses: [
            {
                id: `s${++seq}`,
                ...meta(day(-age)),
                status,
                title: null,
                eventDate: day(-age),
                eventHasTime: false,
                eventDateSetAt: null,
                durationMinutes: null,
                location: null,
                contactMethod: null,
                position: 'a0',
                completed: true,
                icon: option.icon,
                color: option.color,
                kind: option.kind,
                compensation: null,
                compensationFromCompany: true,
            },
        ],
        prosCons: [],
        questions: [],
        documents,
        contacts: [],
        favorite: false,
        notes: null,
        folderId: null,
        origin: null,
        celebratedAt: null,
    }
}

const trackers = [
    tracker('Senior Backend Engineer', 'Acme Corp', 3, 'Interview', [
        link('resume', { documentId: 'id-jobs/Acme Corp - Senior Backend Engineer/Resume' }),
        link('cover-letter', {
            documentId: 'id-jobs/Acme Corp - Senior Backend Engineer/Cover Letter',
        }),
        // Same name and day, so both show when they were attached, one with a sent date too.
        { ...link('resume', { fileName: 'Acme backend resume.pdf' }), sentAt: now },
        link('resume', { fileName: 'Acme backend resume.pdf' }),
    ]),
    tracker('Platform Engineer', 'Globex', 8, 'Applied', [
        link('resume', { documentId: 'id-jobs/Globex - Platform Engineer/Resume' }),
        link('cover-letter', { documentId: 'id-gone' }),
    ]),
    tracker(
        'A very long job title that will not fit in the panel at all',
        'Initech',
        20,
        'Rejected',
        [],
    ),
    tracker('Data Engineer', 'Massive Dynamic', 25, 'Saved', []),
]

const folder = (
    id: string,
    name: string,
    section: NavigatorFolder['section'],
    parentId: string | null = null,
    color: string | null = null,
    documents: DocumentKey[] = [],
): NavigatorFolder => ({
    id,
    ...meta(),
    section,
    jobSearchId: section === 'applications' ? 'js' : null,
    parentId,
    name,
    color,
    documents,
})

const folders: NavigatorFolder[] = [
    folder('f-active', 'Active', 'applications', null, '#2563eb'),
    folder('f-closed', 'Closed', 'applications'),
    folder('f-drafts', 'Drafts', 'other', null, null, ['id:id-drafts/Old idea']),
    folder('f-deep', 'Level 2', 'other', 'f-drafts'),
]
// Nine more levels under Level 2, so the 10-level limit can be seen.
for (let level = 3; level <= 10; level++)
    folders.push(
        folder(
            `f-l${level}`,
            `Level ${level}`,
            'other',
            `f-${level === 3 ? 'deep' : `l${level - 1}`}`,
        ),
    )
trackers[0]!.folderId = 'f-active'
trackers[2]!.folderId = 'f-closed'

const copy = () => folders.map((f) => ({ ...f, documents: [...f.documents] }))
const find = (id: string) => folders.find((f) => f.id === id)!
// Just enough of main's handlers for the store; no checks beyond what the UI already makes.
const folderApi = {
    getAllNavigatorFolders: async () => copy(),
    getApplicationTracker: async (id: string) => trackers.find((t) => t.id === id) ?? null,
    createNavigatorFolder: async (input: NewNavigatorFolder) => {
        const id = `f${++seq}`
        folders.push(folder(id, input.name, input.section, input.parentId, input.color ?? null))
        return id
    },
    updateNavigatorFolder: async (input: Pick<NavigatorFolder, 'id' | 'name' | 'color'>) =>
        Object.assign(find(input.id), { name: input.name, color: input.color }),
    moveNavigatorFolder: async (id: string, parentId: string | null) =>
        Object.assign(find(id), { parentId }),
    moveApplicationToFolder: async (trackerId: string, folderId: string | null) => {
        trackers.find((t) => t.id === trackerId)!.folderId = folderId
        return true
    },
    moveDocumentToFolder: async (key: DocumentKey, folderId: string | null) => {
        for (const f of folders) f.documents = f.documents.filter((d) => d !== key)
        if (folderId) find(folderId).documents.push(key)
        return true
    },
    rekeyNavigatorDocument: async () => true,
    deleteNavigatorFolder: async (id: string): Promise<DeletedFolderContents> => {
        const gone = find(id)
        const contents = {
            folderIds: folders.filter((f) => f.parentId === id).map((f) => f.id),
            trackerIds: trackers.filter((t) => t.folderId === id).map((t) => t.id),
            documents: gone.documents,
        }
        for (const f of folders) if (f.parentId === id) f.parentId = gone.parentId
        for (const t of trackers) if (t.folderId === id) t.folderId = gone.parentId
        if (gone.parentId) find(gone.parentId).documents.push(...gone.documents)
        folders.splice(folders.indexOf(gone), 1)
        deleted.set(id, gone)
        return contents
    },
    restoreNavigatorFolder: async (id: string, contents: DeletedFolderContents) => {
        const back = deleted.get(id)
        if (!back) return false
        folders.push(back)
        for (const f of folders) if (contents.folderIds.includes(f.id)) f.parentId = id
        for (const t of trackers) if (contents.trackerIds.includes(t.id)) t.folderId = id
        return true
    },
}
const deleted = new Map<string, NavigatorFolder>()
;(window as unknown as { api: Record<string, unknown> }).api = {
    ...(window as unknown as { api?: Record<string, unknown> }).api,
    ...folderApi,
}

export default defineComponent(() => {
    const jobSearchStore = useJobSearchStore()
    jobSearchStore.jobSearches = [
        { id: 'js', ...meta(), name: 'Job search', icon: null, startDate: day(-60), endDate: null },
    ]
    seedApplicationTrackers(trackers)
    useNavigatorFolderStore().folders = copy()
    const focused = ref<string | null>('jobs/Acme Corp - Senior Backend Engineer/Resume')

    const log =
        (name: string) =>
        (...args: unknown[]) =>
            console.log(`[navigator] ${name}`, ...args)

    return () =>
        h(
            'div',
            { style: 'height: calc(100vh - 3rem)' },
            h(
                ResumeWorkspace,
                { tools: null },
                {
                    navigator: () =>
                        h(DocumentNavigator, {
                            entries,
                            focusedPath: focused.value,
                            dirtyPaths: new Set(['jobs/Globex - Platform Engineer/Resume']),
                            onOpen: (e: DocumentEntry) => (focused.value = e.path),
                            onOpenFile: log('openFile'),
                            onRename: log('rename'),
                            onReveal: log('reveal'),
                            onUnlink: log('unlink'),
                            onDelete: log('delete'),
                            onSetTemplate: log('setTemplate'),
                            onAddTemplate: log('addTemplate'),
                            onNewFromTemplate: log('newFromTemplate'),
                            onNewDocument: log('newDocument'),
                            onLinkFile: log('linkFile'),
                            onMakeDocument: log('makeDocument'),
                            onExportDocument: log('exportDocument'),
                            onEditStyle: log('editStyle'),
                            onImportTemplate: log('importTemplate'),
                        }),
                    default: () => h(ResumeEmptyState),
                },
            ),
        )
})
