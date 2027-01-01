// An interview kept with one place in the journal: a saved item, a new item's card or a
// whole section. It lives until Save changes or Discard, on disk too, so an unfinished
// one comes back after leaving the page or a crash. A new item's Save changes only fills
// the card, so its conversation stays open on disk until the card's Save or Cancel.
import { computed, onMounted, ref, watch } from 'vue'

import { t } from '../i18n'
import {
    isSectionInterviewKind,
    type InterviewSubjects,
    type InterviewTarget,
    type InterviewWorkingCopy,
    type SavedInterview,
} from '../shared/ai'
import { experienceLabel } from '../shared/journal'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import { useJournalStore } from '../store/journal'
import { useInterview } from './interview'
import { ipcErrorMessage } from './ipcError'
import { trackOpenEdit } from './openEdits'

/** The journal section each kind's items sit in, as its collapse key names it. */
const SECTION: Record<InterviewTarget['kind'], string> = {
    job: 'work-experience',
    outsideWork: 'outside-work',
    education: 'education',
    award: 'awards',
}

/** The saved item an interview is about, by name; null for a new item, a section or an item that is gone. */
export function savedItemName({ kind, id }: InterviewTarget): string | null {
    const journal = useJournalStore()
    if (kind === 'job') {
        const job = journal.workExperiences.find((e) => e.id === id)
        return job ? experienceLabel(job) : null
    }
    if (kind === 'education') return journal.education.find((e) => e.id === id)?.school ?? null
    if (kind === 'award') return journal.awards.find((a) => a.id === id)?.name ?? null
    return null
}

/**
 * Call during setup. `restoring` sees an unfinished interview found on mount before it is
 * shown, and returns false to leave it (a new item's card already open).
 */
export function useJournalInterview(
    target: () => InterviewTarget,
    restoring?: (saved: SavedInterview) => boolean,
) {
    const deviceStore = useDeviceSettingsStore()
    const aiEnabled = computed(() => deviceStore.aiEnabled)
    const interview = useInterview()
    /** The dialog is showing; hiding it leaves the interview running. */
    const open = ref(false)
    /** The dialog has shown once. It is built then, not with every item on the page, and kept. */
    const opened = ref(false)
    watch(open, (isOpen) => {
        if (isOpen) opened.value = true
    })
    // AI turned off takes the dialog away; turned back on, it waits to be asked for again.
    watch(aiEnabled, (enabled) => {
        if (!enabled) open.value = opened.value = false
    })
    const started = computed(() => interview.status.value !== 'idle')
    const answered = computed(() => interview.messages.value.some((m) => m.role === 'user'))
    const { kind, id } = target()
    // Its Save writes what is saved as the interview saw it, which would undo a resume import.
    if (id !== null || isSectionInterviewKind(kind)) {
        trackOpenEdit(
            computed(() => (started.value ? interview : null)),
            {
                key: `${kind}:${id}`,
                label: computed(
                    () => savedItemName(target()) ?? t('journal.standaloneEntriesSection.title'),
                ),
                answered,
                resume: () => {
                    // A collapsed section would hide the dialog with the rest of it.
                    useJournalStore().setJournalCollapsed(`section:${SECTION[kind]}`, false)
                    open.value = true
                },
                discard,
            },
        )
    }

    onMounted(async () => {
        if (!aiEnabled.value) return
        const saved = await window.api.getOpenInterview(target()).catch(() => null)
        if (!saved || interview.status.value !== 'idle') return
        if (restoring && !restoring(saved)) return
        await interview.restore(saved)
    })

    /** A new item's conversations ended by Save changes, waiting for the card's Save or Cancel. */
    const ended: string[] = []

    /** A new item's Save changes: the interview ends, and the card's Save keeps its conversation. */
    async function end() {
        open.value = false
        const id = await interview.end()
        if (id) ended.push(id)
    }

    /** On Save: every conversation for it becomes the saved item's history, or its section's (null). */
    async function finish(itemId: string | null) {
        for (const id of ended.splice(0)) {
            await window.api.finishInterview(id, itemId).catch(() => {})
        }
        await interview.finish(itemId)
    }

    /** Stops it and deletes the conversation, and any a new item's Save changes ended. */
    async function discard() {
        open.value = false
        for (const id of ended.splice(0)) void window.api.deleteInterview(id).catch(() => {})
        await interview.discard()
    }

    return {
        aiEnabled,
        interview,
        // One object across renders, so the item's renders don't reach into the dialog.
        target: computed(target),
        open,
        opened,
        started,
        answered,
        end,
        finish,
        discard,
    }
}

/** The kinds whose draft is the item's own fields and nothing else. */
type FieldsKind = 'education' | 'award'

/**
 * A saved education or award's interview. Its Save changes writes the fields as they are;
 * a refusal shows in `interviewError` and keeps the interview to save again.
 */
export function useSavedItemInterview<K extends FieldsKind>(
    kind: K,
    id: () => string,
    item: {
        write: (fields: InterviewSubjects[K]) => Promise<unknown>
        /** Shuts the item's open form, which would otherwise hide what was saved. */
        closeForm: () => void
    },
) {
    const base = useJournalInterview(() => ({ kind, id: id() }))
    const interviewError = ref<string | null>(null)

    async function saveInterview(copy: InterviewWorkingCopy) {
        interviewError.value = null
        base.open.value = false
        item.closeForm()
        try {
            // The dialog's copy is of this kind's interview.
            await item.write(copy.subject as InterviewSubjects[K])
            void base.interview.finish(id())
        } catch (err) {
            interviewError.value = ipcErrorMessage(err)
        }
    }

    return { ...base, interviewError, saveInterview }
}

/**
 * A new education or award card's interview. It belongs to the card: Cancel drops it, and
 * an unfinished one reopens the card with the form as the transcript kept it.
 */
export function useNewItemInterview<K extends FieldsKind>(
    kind: K,
    card: {
        isOpen: () => boolean
        open: () => void
        /** Puts the interview's fields in the form; Save writes them. */
        fill: (fields: InterviewSubjects[K]) => void
        cancel: () => void
    },
) {
    const base = useJournalInterview(
        () => ({ kind, id: null }),
        (saved) => {
            if (card.isOpen()) return false
            card.open()
            if (saved.draft) card.fill(saved.draft as InterviewSubjects[K])
            return true
        },
    )

    function cancelNew() {
        card.cancel()
        void base.discard()
    }

    function applyInterview(copy: InterviewWorkingCopy) {
        card.fill(copy.subject as InterviewSubjects[K])
        void base.end()
    }

    return { ...base, cancelNew, applyInterview }
}
