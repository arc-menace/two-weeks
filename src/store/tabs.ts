// The applications page's open tabs, per job search. Persisted per machine.
import { defineStore } from 'pinia'
import { recordUndo } from '../composables/undo'
import {
    closeTab,
    closedTabOf,
    createTabGroup,
    emptyTabLayout,
    focusTab,
    focusedTab,
    locateTab,
    moveTab,
    moveTabGroup,
    normalizeTabLayout,
    openTab,
    pinTab,
    reopenTab,
    retainTabs,
    splitRightTab,
    unpinTab,
    unsplitPanes,
    type ClosedTab,
    type GroupRef,
    type TabLayout,
    type TabPosition,
} from '../composables/tabLayout'
import { readStored, storedRecord, writeStored } from '../composables/persisted'
import { useApplicationStore } from './applications'
import { useJobSearchStore } from './jobSearches'

const STORAGE_KEY = 'applicationTabs'

/** Layouts per job search id, unchecked. Corrupt storage reads as none. */
function readStoredTabLayouts(): Record<string, unknown> {
    return readStored(STORAGE_KEY, storedRecord)
}

/** Where a deleted application's tab was, for its restore. */
const tabsClosedByDelete = new Map<string, ClosedTab>()

function noTabLayouts(): Record<string, TabLayout> {
    return {}
}

function isLive(trackerId: string): boolean {
    return useApplicationStore().applicationTrackers.some((t) => t.id === trackerId)
}

/** By search, since a tracker's tab belongs only in its own search's layout. */
function liveTrackerIds(jobSearchId: string): Set<string> {
    const trackers = useApplicationStore().applicationTrackers
    return new Set(trackers.filter((t) => t.jobSearchId === jobSearchId).map((t) => t.id))
}

export const useTabStore = defineStore('tabs', {
    state: () => ({
        /** Per job search id. */
        applicationTabs: noTabLayouts(),
        /** Applications with unsaved edits, in a tab or the board's modal, whichever is showing:
         *  none may become the preview, or be deleted by an undo or redo. */
        dirtyApplicationTabs: new Set<string>(),
        /** An application asked for from outside the page's cards, for the page to take: its
         *  board has no tab to show it in. */
        requestedApplicationTrackerId: null as string | null,
    }),
    getters: {
        /** The active search's tabs. */
        tabLayout(state): TabLayout {
            const key = useJobSearchStore().activeJobSearchId
            return (key && state.applicationTabs[key]) || emptyTabLayout()
        },

        openApplicationTrackerIds(): Set<string> {
            return new Set(this.tabLayout.recent)
        },

        focusedApplicationTrackerId(): string | null {
            return focusedTab(this.tabLayout)
        },
    },
    actions: {
        /** Stored layouts, each keeping only live trackers of its own search. */
        loadTabLayouts() {
            const stored = readStoredTabLayouts()
            const layouts: Record<string, TabLayout> = {}
            for (const search of useJobSearchStore().jobSearches) {
                if (!(search.id in stored)) continue
                const live = liveTrackerIds(search.id)
                layouts[search.id] = normalizeTabLayout(stored[search.id], (id) => live.has(id))
            }
            this.applicationTabs = layouts
            this.ensureTabLayout()
        },

        /** Closes the tabs of trackers that are gone, or no longer in that search: a
         *  delete made outside this window (the CLI) reaches the store as a re-read. */
        dropDeadTabs() {
            const layouts = { ...this.applicationTabs }
            let changed = false
            for (const [key, layout] of Object.entries(layouts)) {
                const live = liveTrackerIds(key)
                layouts[key] = retainTabs(layout, (id) => live.has(id))
                changed ||= layouts[key] !== layout
            }
            if (!changed) return
            this.applicationTabs = layouts
            writeStored(STORAGE_KEY, layouts)
        },

        /** The stored layouts as they are, for restoreStoredLayouts() to put back. */
        snapshotStoredLayouts(): Record<string, unknown> {
            return readStoredTabLayouts()
        },

        /** Puts stored layouts back, so a search shown only for a while (the tour's example)
         *  leaves no tabs behind. The in-memory ones are re-read on the next load. */
        restoreStoredLayouts(snapshot: Record<string, unknown>) {
            writeStored(STORAGE_KEY, snapshot)
        },

        /** A search seen for the first time opens its first application as a
         *  preview. One whose tabs were all closed stays empty. */
        ensureTabLayout() {
            const key = useJobSearchStore().activeJobSearchId
            if (!key || key in this.applicationTabs) return
            const first = useApplicationStore().activeApplicationTrackers[0]
            this.setTabLayout(first ? openTab(emptyTabLayout(), first.id) : emptyTabLayout())
        },

        /** The active search's, unless `jobSearchId` names another. */
        setTabLayout(layout: TabLayout, jobSearchId?: string) {
            const key = jobSearchId ?? useJobSearchStore().activeJobSearchId
            if (!key) return
            this.applicationTabs = { ...this.applicationTabs, [key]: layout }
            writeStored(STORAGE_KEY, this.applicationTabs)
        },

        /** Takes a deleted tracker out of every search's tabs. `tab` is where it was,
         *  kept for its restore. */
        removeDeletedTracker(trackerId: string, tab: ClosedTab | null) {
            const layouts = { ...this.applicationTabs }
            for (const key of Object.keys(layouts)) {
                layouts[key] = retainTabs(layouts[key], (t) => t !== trackerId)
            }
            this.applicationTabs = layouts
            writeStored(STORAGE_KEY, layouts)
            if (tab) tabsClosedByDelete.set(trackerId, tab)
            else tabsClosedByDelete.delete(trackerId)
        },

        /** Back in its tab if the delete closed one. */
        reopenRestoredTracker(trackerId: string, jobSearchId: string) {
            const tab = tabsClosedByDelete.get(trackerId)
            tabsClosedByDelete.delete(trackerId)
            const layout = this.applicationTabs[jobSearchId]
            if (tab && layout) this.setTabLayout(reopenTab(layout, trackerId, tab), jobSearchId)
        },

        /** Focuses it if open. Otherwise replaces the preview tab, or with `pin` opens beside it. */
        openApplicationTracker(trackerId: string, pin = false) {
            this.setTabLayout(openTab(this.tabLayout, trackerId, pin))
        },

        /** From outside the page's cards, in the active search (Home): as a card click, and
         *  the page is asked to show it. */
        showApplicationTracker(trackerId: string) {
            this.openApplicationTracker(trackerId)
            this.requestedApplicationTrackerId = trackerId
        },

        /** Opening from another page: switches to its job search if needed, then focuses
         *  it where it is open, or opens it in the leftmost pane. `show` also asks the page to
         *  show it, for a caller that goes there next: an undo's reveal can run on any page, and
         *  its request would wait for the next visit. */
        async revealApplicationTracker(
            trackerId: string,
            pin = false,
            show = false,
        ): Promise<void> {
            const tracker = useApplicationStore().applicationTrackers.find(
                (t) => t.id === trackerId,
            )
            if (!tracker) return
            const searches = useJobSearchStore()
            if (tracker.jobSearchId !== searches.activeJobSearchId)
                await searches.setActiveJobSearch(tracker.jobSearchId)
            this.setTabLayout(openTab(this.tabLayout, trackerId, pin, 0))
            if (show) this.requestedApplicationTrackerId = trackerId
        },

        /** Doesn't ask about unsaved edits; the page does that first. */
        closeApplicationTab(trackerId: string, record = recordUndo) {
            let at = closedTabOf(this.tabLayout, trackerId)
            if (!at) return
            this.setTabLayout(closeTab(this.tabLayout, trackerId))
            record({
                undo: () => {
                    if (!at || !isLive(trackerId)) return false
                    this.setTabLayout(reopenTab(this.tabLayout, trackerId, at))
                    return true
                },
                redo: () => {
                    at = closedTabOf(this.tabLayout, trackerId)
                    if (!at) return false
                    this.setTabLayout(closeTab(this.tabLayout, trackerId))
                    return true
                },
            })
        },

        /** `undoable` for the user's own pin, not the automatic one on an edit. */
        pinApplicationTab(trackerId: string, undoable = false) {
            if (this.tabLayout.preview !== trackerId) return
            this.setTabLayout(pinTab(this.tabLayout, trackerId))
            if (!undoable) return
            recordUndo({
                undo: () => {
                    if (this.dirtyApplicationTabs.has(trackerId)) return false
                    if (!locateTab(this.tabLayout, trackerId)) return false
                    this.setTabLayout(unpinTab(this.tabLayout, trackerId))
                    return true
                },
                redo: () => {
                    if (this.tabLayout.preview !== trackerId) return false
                    this.setTabLayout(pinTab(this.tabLayout, trackerId))
                    return true
                },
            })
        },

        /** Undoing it also reopens the preview it closed. */
        unpinApplicationTab(trackerId: string) {
            const before = this.tabLayout
            const old = before.preview
            const oldAt = old === null || old === trackerId ? null : closedTabOf(before, old)
            this.setTabLayout(unpinTab(before, trackerId))
            if (this.tabLayout === before) return
            recordUndo({
                undo: () => {
                    if (this.tabLayout.preview !== trackerId) return false
                    let layout = pinTab(this.tabLayout, trackerId)
                    if (old && oldAt && isLive(old)) {
                        layout = focusTab(reopenTab(layout, old, oldAt), trackerId)
                    }
                    this.setTabLayout(layout)
                    return true
                },
                redo: () => {
                    if (this.dirtyApplicationTabs.has(trackerId)) return false
                    if (!locateTab(this.tabLayout, trackerId)) return false
                    this.setTabLayout(unpinTab(this.tabLayout, trackerId))
                    return true
                },
            })
        },

        /** See moveTabGroup. */
        moveApplicationTabGroup(from: GroupRef, pane: number, index: number) {
            this.setTabLayout(moveTabGroup(this.tabLayout, from, pane, index))
        },

        createApplicationTabGroup(trackerId: string) {
            this.setTabLayout(createTabGroup(this.tabLayout, trackerId))
        },

        splitApplicationTabRight(trackerId: string) {
            this.setTabLayout(splitRightTab(this.tabLayout, trackerId))
        },

        unsplitApplicationTabPanes() {
            this.setTabLayout(unsplitPanes(this.tabLayout))
        },

        focusApplicationTab(trackerId: string) {
            const next = focusTab(this.tabLayout, trackerId)
            if (next !== this.tabLayout) this.setTabLayout(next)
        },

        /** See moveTab. */
        moveApplicationTab(trackerId: string, to: TabPosition) {
            this.setTabLayout(moveTab(this.tabLayout, trackerId, to))
        },
    },
})
