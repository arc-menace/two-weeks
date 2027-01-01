// Open tabs (applications, and the resume page's documents): tabs in groups, groups in side-by-side panes.
// A pane shows one group at a time, its most recently focused. Pure: every function
// returns a new layout, so its owner (store/tabs.ts, documentTabs.ts) just assigns and persists it.

export const MAX_TAB_PANES = 3

/** Narrower than this and the listing form stops being usable. */
export const MIN_TAB_PANE_WIDTH = 480

export interface TabLayout {
    /** Tab ids per group per pane, left to right. Never holds an empty group or pane. */
    panes: string[][][]
    /** Every open id, most recently focused first. A group's or pane's active tab is
     *  its first id here, and the focused group is the one holding `recent[0]`. */
    recent: string[]
    /** The one unpinned tab, which the next card click replaces. */
    preview: string | null
}

export interface GroupRef {
    pane: number
    group: number
}

export interface TabPosition extends GroupRef {
    index: number
}

/** A column on screen. When the window is too narrow for every pane, the last column
 *  holds every pane that doesn't fit, unmerged: its strip shows them all and its body
 *  the most recently focused tab among them. */
export interface TabColumn {
    /** Every tab in the column's panes, in order. */
    tabs: string[]
    /** The layout panes shown here, in order. */
    panes: number[]
}

export function emptyTabLayout(): TabLayout {
    return { panes: [], recent: [], preview: null }
}

export function locateTab(layout: TabLayout, id: string): TabPosition | null {
    for (const [pane, groups] of layout.panes.entries()) {
        for (const [group, tabs] of groups.entries()) {
            const index = tabs.indexOf(id)
            if (index !== -1) return { pane, group, index }
        }
    }
    return null
}

export function isTabOpen(layout: TabLayout, id: string): boolean {
    return locateTab(layout, id) !== null
}

export function groupTabs(layout: TabLayout, ref: GroupRef): string[] {
    return layout.panes[ref.pane]?.[ref.group] ?? []
}

export function groupCount(layout: TabLayout): number {
    return layout.panes.reduce((n, groups) => n + groups.length, 0)
}

/** The most recently focused of `tabs`. */
export function mostRecent(layout: TabLayout, tabs: string[]): string | null {
    return layout.recent.find((id) => tabs.includes(id)) ?? null
}

export function activeTab(layout: TabLayout, ref: GroupRef): string | null {
    return mostRecent(layout, groupTabs(layout, ref))
}

export function focusedTab(layout: TabLayout): string | null {
    return layout.recent[0] ?? null
}

/** The tab `step` places from the focused one, in strip order across every
 *  group and pane, wrapping. */
export function adjacentTab(layout: TabLayout, step: 1 | -1): string | null {
    const all = layout.panes.flat(2)
    const focused = focusedTab(layout)
    if (!all.length || focused === null) return null
    const i = all.indexOf(focused)
    return all[(i + step + all.length) % all.length] ?? null
}

/** The focused group's tab at `index` (from 0), or its last for 'last'. */
export function tabAtIndex(layout: TabLayout, index: number | 'last'): string | null {
    const tabs = groupTabs(layout, focusedGroup(layout))
    return (index === 'last' ? tabs.at(-1) : tabs[index]) ?? null
}

/** The tab a pane shows: its most recently focused. */
export function paneTab(layout: TabLayout, pane: number): string | null {
    return mostRecent(layout, layout.panes[pane]?.flat() ?? [])
}

/** The focused group's tabs, most recently focused first. */
export function groupRecent(layout: TabLayout): string[] {
    const tabs = groupTabs(layout, focusedGroup(layout))
    return layout.recent.filter((id) => tabs.includes(id))
}

function focusedGroup(layout: TabLayout): GroupRef {
    const id = focusedTab(layout)
    return (id !== null && locateTab(layout, id)) || { pane: 0, group: 0 }
}

/** A Ctrl+Tab walk: the focused group's tabs in the recent order it began with, and where it is. */
export interface RecentWalk {
    ids: string[]
    at: number
}

/**
 * The next stop of a walk through the focused group's recent tabs, wrapping; null
 * with nowhere to go. Starts over when the layout has moved on without it: a tab
 * joined or left the group, or the focus went somewhere the walk didn't put it.
 */
export function stepRecentWalk(
    layout: TabLayout,
    walk: RecentWalk | null,
    step: 1 | -1,
): RecentWalk | null {
    const recent = groupRecent(layout)
    const stillValid =
        walk !== null &&
        walk.ids[walk.at] === focusedTab(layout) &&
        walk.ids.length === recent.length &&
        walk.ids.every((id) => recent.includes(id))
    const { ids, at } = stillValid ? walk : { ids: recent, at: 0 }
    if (ids.length < 2) return null
    return { ids, at: (at + step + ids.length) % ids.length }
}

function copy(panes: string[][][]): string[][][] {
    return panes.map((groups) => groups.map((tabs) => [...tabs]))
}

function prune(panes: string[][][]): string[][][] {
    return panes.map((groups) => groups.filter((g) => g.length > 0)).filter((p) => p.length > 0)
}

function retain(panes: string[][][], keep: (id: string) => boolean): string[][][] {
    return prune(panes.map((groups) => groups.map((tabs) => tabs.filter(keep))))
}

/** Writes into `panes`, adding the pane or group when `at` is one past the last. A
 *  new pane past MAX_TAB_PANES becomes a new group in the last one. Returns where it went. */
function insert(panes: string[][][], id: string, at: TabPosition): TabPosition {
    let { pane, group, index } = at
    if (pane >= panes.length) {
        if (panes.length < MAX_TAB_PANES) panes.push([])
        pane = panes.length - 1
        group = panes[pane].length
    }
    const groups = panes[pane]
    if (group >= groups.length) {
        groups.push([])
        group = groups.length - 1
    }
    const tabs = groups[group]
    index = Math.max(0, Math.min(index, tabs.length))
    tabs.splice(index, 0, id)
    return { pane, group, index }
}

export function focusTab(layout: TabLayout, id: string): TabLayout {
    if (!isTabOpen(layout, id) || layout.recent[0] === id) return layout
    return { ...layout, recent: [id, ...layout.recent.filter((r) => r !== id)] }
}

export function pinTab(layout: TabLayout, id: string): TabLayout {
    return layout.preview === id ? { ...layout, preview: null } : layout
}

/** Makes it the preview. The old preview closes, as the next card click would
 *  have replaced it anyway, and it never holds a draft. */
export function unpinTab(layout: TabLayout, id: string): TabLayout {
    if (!isTabOpen(layout, id) || layout.preview === id) return layout
    const old = layout.preview
    return { ...(old === null ? layout : closeTab(layout, old)), preview: id }
}

/** The group a pane shows: the one holding its most recently focused tab. */
function paneGroup(layout: TabLayout, pane: number): GroupRef {
    const id = paneTab(layout, pane)
    return (id !== null && locateTab(layout, id)) || { pane, group: 0 }
}

/**
 * Focuses an open tab, or opens one in the focused group, or in the group `pane`
 * shows. Unpinned, it takes the preview tab's place (in its slot when that is in the
 * target group); pinned, it goes after the target group's active tab.
 */
export function openTab(layout: TabLayout, id: string, pin = false, pane?: number): TabLayout {
    if (isTabOpen(layout, id)) {
        const focused = focusTab(layout, id)
        return pin ? pinTab(focused, id) : focused
    }

    const panes = copy(layout.panes)
    const target = pane === undefined ? focusedGroup(layout) : paneGroup(layout, pane)
    const active = activeTab(layout, target)
    const tabs = groupTabs(layout, target)
    let at: TabPosition = {
        ...target,
        index: active === null ? tabs.length : tabs.indexOf(active) + 1,
    }

    let recent = layout.recent
    const old = layout.preview
    const was = old === null || pin ? null : locateTab(layout, old)
    if (was) {
        panes[was.pane][was.group].splice(was.index, 1)
        if (was.pane === at.pane && was.group === at.group) at = was
        recent = recent.filter((r) => r !== old)
    }

    insert(panes, id, at)
    return {
        panes: prune(panes),
        recent: [id, ...recent],
        preview: pin ? layout.preview : id,
    }
}

export function closeTab(layout: TabLayout, id: string): TabLayout {
    if (!isTabOpen(layout, id)) return layout
    return {
        panes: retain(layout.panes, (t) => t !== id),
        recent: layout.recent.filter((r) => r !== id),
        preview: layout.preview === id ? null : layout.preview,
    }
}

/** Where an open tab is, kept so closing it can be undone. */
export interface ClosedTab extends TabPosition {
    /** Its group, or its whole pane, held only it, so closing removed that too. */
    alone: 'group' | 'pane' | null
    preview: boolean
}

export function closedTabOf(layout: TabLayout, id: string): ClosedTab | null {
    const at = locateTab(layout, id)
    if (!at) return null
    const groups = layout.panes[at.pane]
    const alone = groups[at.group].length > 1 ? null : groups.length > 1 ? 'group' : 'pane'
    return { ...at, alone, preview: layout.preview === id }
}

/** Puts a closed tab back where `closedTabOf` saw it, as near as the layout now
 *  allows, focused. Back as the preview only if there is no other one now. */
export function reopenTab(layout: TabLayout, id: string, at: ClosedTab): TabLayout {
    if (isTabOpen(layout, id)) return focusTab(layout, id)
    const panes = copy(layout.panes)
    if (at.alone === 'pane' && panes.length < MAX_TAB_PANES) {
        panes.splice(Math.min(at.pane, panes.length), 0, [[id]])
    } else if (at.alone !== null && panes.length) {
        const groups = panes[Math.min(at.pane, panes.length - 1)]
        groups.splice(Math.min(at.group, groups.length), 0, [id])
    } else if (panes[at.pane]?.[at.group]) {
        insert(panes, id, at)
    } else {
        insert(panes, id, { pane: panes.length, group: 0, index: 0 })
    }
    return {
        panes,
        recent: [id, ...layout.recent],
        preview: at.preview && layout.preview === null ? id : layout.preview,
    }
}

/** Keeps only the tabs `keep` accepts, e.g. when applications are deleted. */
export function retainTabs(layout: TabLayout, keep: (id: string) => boolean): TabLayout {
    if (layout.recent.every(keep)) return layout
    return {
        panes: retain(layout.panes, keep),
        recent: layout.recent.filter(keep),
        preview: layout.preview !== null && keep(layout.preview) ? layout.preview : null,
    }
}

/**
 * Puts a tab, open or not, at `to`. A group or pane one past the last starts a new
 * one. A moved tab is pinned and focused.
 */
export function moveTab(layout: TabLayout, id: string, to: TabPosition): TabLayout {
    const panes = copy(layout.panes)
    const from = locateTab(layout, id)
    let at = to
    if (from) {
        panes[from.pane][from.group].splice(from.index, 1)
        if (from.pane === to.pane && from.group === to.group && from.index < to.index) {
            at = { ...to, index: to.index - 1 }
        }
    }
    insert(panes, id, at)
    return {
        panes: prune(panes),
        recent: [id, ...layout.recent.filter((r) => r !== id)],
        preview: layout.preview === id ? null : layout.preview,
    }
}

/** Where one step left or right puts a tab: past its neighbour, or at the near end of
 *  the next group, in this pane or the one beside it. Null at either end. */
export function tabStepPosition(layout: TabLayout, id: string, step: 1 | -1): TabPosition | null {
    const at = locateTab(layout, id)
    if (!at) return null
    const next = at.index + step
    if (next >= 0 && next < groupTabs(layout, at).length) {
        // Counted before the move, as a drop's is.
        return { ...at, index: step === 1 ? next + 1 : next }
    }
    const groups = layout.panes.flatMap((gs, pane) => gs.map((_, group) => ({ pane, group })))
    const from = groups.findIndex((g) => g.pane === at.pane && g.group === at.group)
    const to = groups[from + step]
    return to ? { ...to, index: step === 1 ? 0 : groupTabs(layout, to).length } : null
}

/** Moving it right would change something: there is a pane to its right, or room
 *  for one and it isn't alone in the last. */
export function canSplitRight(layout: TabLayout, id: string): boolean {
    const at = locateTab(layout, id)
    if (!at) return false
    if (at.pane < layout.panes.length - 1) return true
    return layout.panes.length < MAX_TAB_PANES && layout.panes[at.pane].flat().length > 1
}

/** Moves a tab to the end of the group the next pane shows, starting that pane if
 *  there isn't one. */
export function splitRightTab(layout: TabLayout, id: string): TabLayout {
    if (!canSplitRight(layout, id)) return focusTab(layout, id)
    const at = locateTab(layout, id)!
    const pane = at.pane + 1
    if (pane >= layout.panes.length) return moveTab(layout, id, { pane, group: 0, index: 0 })
    const group = paneGroup(layout, pane)
    return moveTab(layout, id, { ...group, index: groupTabs(layout, group).length })
}

/** Moves a tab out into a new group just after its own, in the same pane. */
export function createTabGroup(layout: TabLayout, id: string): TabLayout {
    const from = locateTab(layout, id)
    if (!from || groupTabs(layout, from).length < 2) return layout
    const panes = copy(layout.panes)
    panes[from.pane][from.group].splice(from.index, 1)
    panes[from.pane].splice(from.group + 1, 0, [id])
    return {
        panes,
        recent: [id, ...layout.recent.filter((r) => r !== id)],
        preview: layout.preview === id ? null : layout.preview,
    }
}

/** Whether moving `from` to `index` in `pane` would leave it where it is. */
export function isGroupNoop(from: GroupRef, pane: number, index: number): boolean {
    return pane === from.pane && (index === from.group || index === from.group + 1)
}

/** Where one step left or right puts a group, for `moveTabGroup`: past its neighbour, into the
 *  pane beside it, or right into a new pane while there can be one. Null when it can't go. */
export function groupStepSlot(
    layout: TabLayout,
    from: GroupRef,
    step: 1 | -1,
): { pane: number; index: number } | null {
    const groups = layout.panes[from.pane]
    const next = from.group + step
    if (next >= 0 && next < groups.length) {
        return { pane: from.pane, index: step === 1 ? next + 1 : next }
    }
    const pane = from.pane + step
    if (pane < 0) return null
    if (pane < layout.panes.length) {
        return { pane, index: step === 1 ? 0 : layout.panes[pane].length }
    }
    return groups.length > 1 && layout.panes.length < MAX_TAB_PANES ? { pane, index: 0 } : null
}

/**
 * Moves a whole group to `index` among `pane`'s groups, counted before the move.
 * `pane` one past the last starts a new pane.
 */
export function moveTabGroup(
    layout: TabLayout,
    from: GroupRef,
    pane: number,
    index: number,
): TabLayout {
    const moving = groupTabs(layout, from)
    if (!moving.length || isGroupNoop(from, pane, index)) return layout
    const panes = copy(layout.panes)
    panes[from.pane].splice(from.group, 1)
    if (pane >= panes.length) {
        if (panes.length < MAX_TAB_PANES) panes.push([[...moving]])
        else panes[panes.length - 1].push([...moving])
    } else {
        const at = pane === from.pane && index > from.group ? index - 1 : index
        panes[pane].splice(at, 0, [...moving])
    }
    return { ...layout, panes: prune(panes) }
}

/** Puts every group in one pane, left to right. */
export function unsplitPanes(layout: TabLayout): TabLayout {
    return layout.panes.length > 1 ? { ...layout, panes: [layout.panes.flat()] } : layout
}

/** The layout's panes fitted into at most `count` columns, collapsing right to left. */
export function tabColumns(layout: TabLayout, count: number): TabColumn[] {
    const n = Math.max(1, Math.min(count, layout.panes.length))
    const columns: TabColumn[] = layout.panes
        .slice(0, n - 1)
        .map((groups, i) => ({ tabs: groups.flat(), panes: [i] }))
    const rest = layout.panes.slice(n - 1)
    if (rest.length) {
        columns.push({ tabs: rest.flat(2), panes: rest.map((_, i) => n - 1 + i) })
    }
    return columns
}

/** Reads whatever was stored, keeping only ids `live` accepts. Malformed input reads as empty. */
export function normalizeTabLayout(raw: unknown, live: (id: string) => boolean): TabLayout {
    if (!raw || typeof raw !== 'object') return emptyTabLayout()
    const { panes, recent, preview } = raw as Record<string, unknown>

    const seen = new Set<string>()
    const kept: string[][][] = []
    for (const pane of Array.isArray(panes) ? (panes as unknown[]) : []) {
        if (!Array.isArray(pane)) continue
        const groups: string[][] = []
        for (const group of pane as unknown[]) {
            if (!Array.isArray(group)) continue
            const ids = (group as unknown[]).filter(
                (id): id is string => typeof id === 'string' && live(id) && !seen.has(id),
            )
            ids.forEach((id) => seen.add(id))
            if (ids.length) groups.push(ids)
        }
        if (groups.length) kept.push(groups)
    }
    // Overflow joins the last pane rather than being dropped.
    if (kept.length > MAX_TAB_PANES) {
        kept.splice(MAX_TAB_PANES - 1, Infinity, kept.slice(MAX_TAB_PANES - 1).flat())
    }

    const order = (Array.isArray(recent) ? (recent as unknown[]) : []).filter(
        (id): id is string => typeof id === 'string' && seen.has(id),
    )
    const ordered = [...new Set(order)]
    for (const id of seen) if (!ordered.includes(id)) ordered.push(id)

    return {
        panes: kept,
        recent: ordered,
        preview: typeof preview === 'string' && seen.has(preview) ? preview : null,
    }
}
