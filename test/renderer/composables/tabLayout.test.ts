// The tab layout both tabbed pages share: tabs in groups, groups in panes, one preview
// tab, and an MRU list every "active" tab is derived from.
import { beforeEach, describe, expect, it } from 'vitest'
import {
    MAX_TAB_PANES,
    activeTab,
    adjacentTab,
    canSplitRight,
    closeTab,
    closedTabOf,
    createTabGroup,
    emptyTabLayout,
    focusTab,
    focusedTab,
    groupRecent,
    groupStepSlot,
    isGroupNoop,
    moveTab,
    moveTabGroup,
    normalizeTabLayout,
    openTab,
    paneTab,
    pinTab,
    reopenTab,
    retainTabs,
    splitRightTab,
    stepRecentWalk,
    tabAtIndex,
    tabColumns,
    tabStepPosition,
    unpinTab,
    unsplitPanes,
    type RecentWalk,
    type TabLayout,
} from '../../../src/composables/tabLayout'
import { readStored, writeStored } from '../../../src/composables/persisted'

beforeEach(() => localStorage.clear())

/** `recent` defaults to reading order. */
function layout(
    panes: string[][][],
    recent: string[] = panes.flat(2),
    preview: string | null = null,
): TabLayout {
    return { panes, recent, preview }
}

describe('opening', () => {
    it('starts one pane with one group on an empty layout, as the preview', () => {
        expect(openTab(emptyTabLayout(), 'a')).toEqual(layout([[['a']]], ['a'], 'a'))
    })

    it('only focuses a tab that is already open', () => {
        const l = layout([[['a', 'b']]], ['a', 'b'], 'a')

        expect(openTab(l, 'b')).toEqual(layout([[['a', 'b']]], ['b', 'a'], 'a'))
    })

    it('pins an open preview when asked to', () => {
        const l = layout([[['a', 'b']]], ['a', 'b'], 'a')

        expect(openTab(l, 'a', true).preview).toBeNull()
    })

    it('replaces the preview in its own slot when it is in the focused group', () => {
        const l = layout([[['a', 'p', 'b']]], ['b', 'a', 'p'], 'p')

        expect(openTab(l, 'n')).toEqual(layout([[['a', 'n', 'b']]], ['n', 'b', 'a'], 'n'))
    })

    it('takes the preview out of another pane and prunes what it leaves empty', () => {
        const l = layout([[['a']], [['p']]], ['a', 'p'], 'p')

        expect(openTab(l, 'n')).toEqual(layout([[['a', 'n']]], ['n', 'a'], 'n'))
    })

    it('opens pinned after the active tab and leaves the preview alone', () => {
        const l = layout([[['a', 'b']], [['p']]], ['a', 'b', 'p'], 'p')

        expect(openTab(l, 'n', true)).toEqual(
            layout([[['a', 'n', 'b']], [['p']]], ['n', 'a', 'b', 'p'], 'p'),
        )
    })

    it('opens into the focused group, not the first', () => {
        const l = layout([[['a']], [['b']]], ['b', 'a'])

        expect(openTab(l, 'n').panes).toEqual([[['a']], [['b', 'n']]])
    })

    it("opens into a named pane's shown group, taking the preview from another", () => {
        const l = layout([[['a'], ['b']], [['c', 'p']]], ['p', 'b', 'c', 'a'], 'p')

        expect(openTab(l, 'n', false, 0)).toEqual(
            layout([[['a'], ['b', 'n']], [['c']]], ['n', 'b', 'c', 'a'], 'n'),
        )
    })

    it('only focuses a tab already open in another pane than the one named', () => {
        const l = layout([[['a']], [['b']]], ['a', 'b'])

        expect(openTab(l, 'b', false, 0)).toEqual(layout([[['a']], [['b']]], ['b', 'a']))
    })

    it('starts the first pane when naming it on an empty layout', () => {
        expect(openTab(emptyTabLayout(), 'a', true, 0)).toEqual(layout([[['a']]], ['a']))
    })
})

describe('pinning', () => {
    it('pinTab clears the preview only for that tab', () => {
        const l = layout([[['a', 'b']]], ['a', 'b'], 'a')

        expect(pinTab(l, 'a').preview).toBeNull()
        expect(pinTab(l, 'b')).toBe(l)
    })

    it('unpinTab makes the tab the preview and closes the old one', () => {
        const l = layout([[['a', 'b', 'p']]], ['a', 'b', 'p'], 'p')

        expect(unpinTab(l, 'a')).toEqual(layout([[['a', 'b']]], ['a', 'b'], 'a'))
    })

    it('unpinTab leaves a closed tab or the current preview alone', () => {
        const l = layout([[['a', 'p']]], ['a', 'p'], 'p')

        expect(unpinTab(l, 'x')).toBe(l)
        expect(unpinTab(l, 'p')).toBe(l)
    })
})

describe('closing', () => {
    it('removes the tab from its group, recent and the preview', () => {
        const l = layout([[['a', 'b']]], ['b', 'a'], 'b')

        expect(closeTab(l, 'b')).toEqual(layout([[['a']]], ['a']))
    })

    it('drops a group, then a pane, left empty', () => {
        expect(closeTab(layout([[['a'], ['b']], [['c']]]), 'a').panes).toEqual([[['b']], [['c']]])
        expect(closeTab(layout([[['a']], [['c']], [['d']]]), 'c').panes).toEqual([[['a']], [['d']]])
    })

    it("hands the group's active tab to the next most recent, not a neighbour", () => {
        const l = layout([[['a', 'b', 'c', 'd']]], ['b', 'd', 'a', 'c'])

        expect(activeTab(closeTab(l, 'b'), { pane: 0, group: 0 })).toBe('d')
    })

    it('retainTabs returns the same layout when nothing goes, and prunes like a close', () => {
        const l = layout([[['a'], ['b']]], ['a', 'b'], 'a')

        expect(retainTabs(l, () => true)).toBe(l)
        expect(retainTabs(l, (id) => id !== 'a')).toEqual(layout([[['b']]], ['b']))
    })
})

describe('reopening a closed tab', () => {
    /** Closes `id` and reopens it, as undo does. */
    function closeAndReopen(l: TabLayout, id: string) {
        const at = closedTabOf(l, id)
        if (!at) throw new Error(`${id} is not open`)
        return reopenTab(closeTab(l, id), id, at)
    }

    it.each([
        ['within its group', [[['a', 'b', 'c']]]],
        ['as its own group', [[['a'], ['b'], ['c']]]],
        ['as its own pane', [[['a']], [['b']], [['c']]]],
    ])('puts it back where it was, %s', (_, panes) => {
        const l = layout(panes, ['b', 'a', 'c'])

        expect(closeAndReopen(l, 'b')).toEqual(l)
    })

    it('knows when closing it removes its group or pane', () => {
        expect(closedTabOf(layout([[['a', 'b']]]), 'b')?.alone).toBeNull()
        expect(closedTabOf(layout([[['a'], ['b']]]), 'b')?.alone).toBe('group')
        expect(closedTabOf(layout([[['a']], [['b']]]), 'b')?.alone).toBe('pane')
        expect(closedTabOf(layout([[['a']]]), 'z')).toBeNull()
    })

    it('comes back as the preview only when there is no other preview now', () => {
        const l = layout([[['a', 'p']]], ['p', 'a'], 'p')
        const at = closedTabOf(l, 'p')!
        const closed = closeTab(l, 'p')

        expect(reopenTab(closed, 'p', at).preview).toBe('p')
        expect(reopenTab({ ...closed, preview: 'a' }, 'p', at).preview).toBe('a')
    })

    it('becomes a group where its pane was when every pane is taken', () => {
        const panes = Array.from({ length: MAX_TAB_PANES }, (_, i) => [[`t${i}`]])
        const at = closedTabOf(layout([[['p']], ...panes.slice(1)]), 'p')!

        const reopened = reopenTab(layout(panes), 'p', at)

        expect(reopened.panes).toHaveLength(MAX_TAB_PANES)
        expect(reopened.panes[0]).toEqual([['p'], ['t0']])
    })

    it('opens a new pane when its spot no longer exists', () => {
        const at = closedTabOf(layout([[['a'], ['b', 'x']]]), 'x')!

        expect(reopenTab(layout([[['a']]]), 'x', at).panes).toEqual([[['a']], [['x']]])
    })

    it('only focuses a tab that is already open', () => {
        const l = layout([[['a', 'b']]], ['a', 'b'])
        const at = closedTabOf(l, 'b')!

        expect(reopenTab(l, 'b', at)).toEqual(layout([[['a', 'b']]], ['b', 'a']))
    })
})

describe('moving a tab', () => {
    it('lands before the tab the marker was on, in either direction', () => {
        const l = layout([[['a', 'b', 'c']]])

        expect(moveTab(l, 'a', { pane: 0, group: 0, index: 2 }).panes).toEqual([[['b', 'a', 'c']]])
        expect(moveTab(l, 'c', { pane: 0, group: 0, index: 0 }).panes).toEqual([[['c', 'a', 'b']]])
    })

    it('goes into another group, a new group, or a new pane', () => {
        const l = layout([[['a', 'b'], ['c']]])

        expect(moveTab(l, 'a', { pane: 0, group: 1, index: 0 }).panes).toEqual([
            [['b'], ['a', 'c']],
        ])
        expect(moveTab(l, 'a', { pane: 0, group: 2, index: 0 }).panes).toEqual([
            [['b'], ['c'], ['a']],
        ])
        expect(moveTab(l, 'a', { pane: 1, group: 0, index: 0 }).panes).toEqual([
            [['b'], ['c']],
            [['a']],
        ])
    })

    it('becomes a new group in the last pane when every pane is in use', () => {
        const l = layout([[['a', 'b']], [['c']], [['d']]])

        const moved = moveTab(l, 'a', { pane: MAX_TAB_PANES, group: 0, index: 0 })

        expect(moved.panes).toEqual([[['b']], [['c']], [['d'], ['a']]])
    })

    it('pins and focuses the tab, opening it if it was closed', () => {
        const l = layout([[['a', 'b']]], ['b', 'a'], 'a')

        const moved = moveTab(l, 'a', { pane: 0, group: 0, index: 2 })
        expect(moved.preview).toBeNull()
        expect(moved.recent[0]).toBe('a')

        const opened = moveTab(l, 'n', { pane: 0, group: 0, index: 0 })
        expect(opened.panes).toEqual([[['n', 'a', 'b']]])
        expect(opened.recent[0]).toBe('n')
    })

    it('still lands right when it empties its own group', () => {
        const l = layout([[['a'], ['b', 'c']]])

        expect(moveTab(l, 'a', { pane: 0, group: 1, index: 1 }).panes).toEqual([[['b', 'a', 'c']]])
    })
})

describe('split right', () => {
    it('starts a pane for a tab in the last pane', () => {
        const next = splitRightTab(layout([[['a', 'b']]]), 'b')
        expect(next.panes).toEqual([[['a']], [['b']]])
        expect(focusedTab(next)).toBe('b')
    })

    it('joins the end of the group the next pane shows', () => {
        const start = layout([[['a', 'b']], [['c'], ['d', 'e']]], ['a', 'd', 'b', 'c', 'e'])
        expect(splitRightTab(start, 'a').panes).toEqual([[['b']], [['c'], ['d', 'e', 'a']]])
    })

    it('does nothing for the only tab in the last pane, or when the panes are full', () => {
        const alone = layout([[['a']], [['b']]])
        expect(canSplitRight(alone, 'b')).toBe(false)
        expect(splitRightTab(alone, 'b').panes).toEqual(alone.panes)

        const full = layout([[['a']], [['b']], [['c', 'd']]])
        expect(canSplitRight(full, 'd')).toBe(false)
    })
})

describe('groups', () => {
    it('createTabGroup moves the tab into a new group just after its own, pinned and focused', () => {
        const l = layout([[['a', 'b', 'c'], ['d']]], ['a', 'b', 'c', 'd'], 'b')

        expect(createTabGroup(l, 'b')).toEqual(
            layout([[['a', 'c'], ['b'], ['d']]], ['b', 'a', 'c', 'd']),
        )
    })

    it('createTabGroup leaves a lone tab, or a closed one, alone', () => {
        const l = layout([[['a'], ['b']]])

        expect(createTabGroup(l, 'a')).toBe(l)
        expect(createTabGroup(l, 'x')).toBe(l)
    })

    it('moveTabGroup reorders within a pane in either direction', () => {
        const l = layout([[['a'], ['b'], ['c']]])

        expect(moveTabGroup(l, { pane: 0, group: 0 }, 0, 3).panes).toEqual([[['b'], ['c'], ['a']]])
        expect(moveTabGroup(l, { pane: 0, group: 2 }, 0, 0).panes).toEqual([[['c'], ['a'], ['b']]])
    })

    it('moveTabGroup moves to another pane or a new one, pruning a pane it empties', () => {
        const l = layout([[['a'], ['b']], [['c']]])

        expect(moveTabGroup(l, { pane: 0, group: 0 }, 1, 0).panes).toEqual([
            [['b']],
            [['a'], ['c']],
        ])
        expect(moveTabGroup(l, { pane: 0, group: 1 }, 2, 0).panes).toEqual([
            [['a']],
            [['c']],
            [['b']],
        ])
        expect(moveTabGroup(layout([[['a']], [['b']]]), { pane: 0, group: 0 }, 1, 1).panes).toEqual(
            [[['b'], ['a']]],
        )
    })

    it('moveTabGroup adds to the last pane when every pane is in use', () => {
        const l = layout([[['a'], ['x']], [['b']], [['c']]])

        expect(moveTabGroup(l, { pane: 0, group: 0 }, MAX_TAB_PANES, 0).panes).toEqual([
            [['x']],
            [['b']],
            [['c'], ['a']],
        ])
    })

    it('a drop on either side of the group itself is a no-op', () => {
        const from = { pane: 0, group: 1 }

        expect(isGroupNoop(from, 0, 1)).toBe(true)
        expect(isGroupNoop(from, 0, 2)).toBe(true)
        expect(isGroupNoop(from, 0, 0)).toBe(false)
        expect(isGroupNoop(from, 0, 3)).toBe(false)
        expect(isGroupNoop(from, 1, 1)).toBe(false)

        const l = layout([[['a'], ['b'], ['c']]])
        expect(moveTabGroup(l, from, 0, 2)).toBe(l)
    })

    it('unsplitPanes puts every group in one pane, keeping focus and the preview', () => {
        const l = layout([[['a'], ['b']], [['c']]], ['c', 'a', 'b'], 'b')

        expect(unsplitPanes(l)).toEqual(layout([[['a'], ['b'], ['c']]], ['c', 'a', 'b'], 'b'))
        const single = layout([[['a'], ['b']]])
        expect(unsplitPanes(single)).toBe(single)
    })
})

describe('moving a step at a time', () => {
    const stepTab = (from: TabLayout, id: string, step: 1 | -1) => {
        const to = tabStepPosition(from, id, step)
        return to && moveTab(from, id, to).panes
    }
    const stepGroup = (from: TabLayout, pane: number, group: number, step: 1 | -1) => {
        const to = groupStepSlot(from, { pane, group }, step)
        return to && moveTabGroup(from, { pane, group }, to.pane, to.index).panes
    }

    it('walks a tab past each neighbour, then into the next group and pane', () => {
        const start = layout([[['a', 'b'], ['c']], [['d']]])

        expect(stepTab(start, 'a', 1)).toEqual([[['b', 'a'], ['c']], [['d']]])
        expect(stepTab(start, 'b', 1)).toEqual([[['a'], ['b', 'c']], [['d']]])
        expect(stepTab(start, 'c', 1)).toEqual([[['a', 'b']], [['c', 'd']]])
        expect(stepTab(start, 'd', -1)).toEqual([
            [
                ['a', 'b'],
                ['c', 'd'],
            ],
        ])
        expect(stepTab(start, 'c', -1)).toEqual([[['a', 'b', 'c']], [['d']]])
        expect(stepTab(start, 'b', -1)).toEqual([[['b', 'a'], ['c']], [['d']]])
    })

    it('stops a tab at both ends, and has nowhere to put a closed one', () => {
        const start = layout([[['a', 'b']], [['c']]])

        expect(stepTab(start, 'a', -1)).toBeNull()
        expect(stepTab(start, 'c', 1)).toBeNull()
        expect(stepTab(start, 'x', 1)).toBeNull()
    })

    it('walks a group past its neighbour, then to the near end of the next pane', () => {
        const start = layout([
            [['a'], ['b']],
            [['c'], ['d']],
        ])

        expect(stepGroup(start, 0, 0, 1)).toEqual([
            [['b'], ['a']],
            [['c'], ['d']],
        ])
        expect(stepGroup(start, 0, 1, 1)).toEqual([[['a']], [['b'], ['c'], ['d']]])
        expect(stepGroup(start, 1, 0, -1)).toEqual([[['a'], ['b'], ['c']], [['d']]])
        expect(stepGroup(start, 1, 1, -1)).toEqual([
            [['a'], ['b']],
            [['d'], ['c']],
        ])
        expect(stepGroup(start, 0, 0, -1)).toBeNull()
    })

    it('starts a pane for the last group only when it leaves one behind and there is room', () => {
        expect(stepGroup(layout([[['a'], ['b']]]), 0, 1, 1)).toEqual([[['a']], [['b']]])
        expect(stepGroup(layout([[['a']], [['b']]]), 1, 0, 1)).toBeNull()
        expect(stepGroup(layout([[['a']], [['b']], [['c'], ['d']]]), 2, 1, 1)).toBeNull()
    })
})

describe('active tabs and columns', () => {
    it("reads each group's active tab and the focused tab from recent", () => {
        const l = layout([[['a', 'b'], ['c']]], ['c', 'b', 'a'])

        expect(activeTab(l, { pane: 0, group: 0 })).toBe('b')
        expect(activeTab(l, { pane: 0, group: 1 })).toBe('c')
        expect(focusedTab(l)).toBe('c')
        expect(focusedTab(emptyTabLayout())).toBeNull()
    })

    it('gives each pane its own column when there is room', () => {
        const l = layout([[['a'], ['b']], [['c']]])

        expect(tabColumns(l, 3)).toEqual([
            { tabs: ['a', 'b'], panes: [0] },
            { tabs: ['c'], panes: [1] },
        ])
    })

    it('stacks the panes that do not fit into the last column, in order', () => {
        const l = layout([[['a']], [['b'], ['c']], [['d']]])

        expect(tabColumns(l, 1)).toEqual([{ tabs: ['a', 'b', 'c', 'd'], panes: [0, 1, 2] }])
        expect(tabColumns(l, 2)).toEqual([
            { tabs: ['a'], panes: [0] },
            { tabs: ['b', 'c', 'd'], panes: [1, 2] },
        ])
    })

    it('has no columns for an empty layout', () => {
        expect(tabColumns(emptyTabLayout(), 3)).toEqual([])
    })
})

describe('keyboard navigation', () => {
    // Strip order a b | c, then pane two d; c is focused.
    const l = layout([[['a', 'b'], ['c']], [['d']]], ['c', 'a', 'd', 'b'])

    it('steps through strip order across groups and panes', () => {
        expect(adjacentTab(l, 1)).toBe('d')
        expect(adjacentTab(l, -1)).toBe('b')
    })

    it('wraps at both ends', () => {
        const atEnd = layout(l.panes, ['d', 'a', 'b', 'c'])
        const atStart = layout(l.panes, ['a', 'b', 'c', 'd'])

        expect(adjacentTab(atEnd, 1)).toBe('a')
        expect(adjacentTab(atStart, -1)).toBe('d')
    })

    it('has nowhere to step with no tabs', () => {
        expect(adjacentTab(emptyTabLayout(), 1)).toBeNull()
    })

    it('goes to a tab by index within the focused group only', () => {
        const inFirst = layout(l.panes, ['b', 'a', 'c', 'd'])

        expect(tabAtIndex(inFirst, 0)).toBe('a')
        expect(tabAtIndex(inFirst, 1)).toBe('b')
        expect(tabAtIndex(inFirst, 2)).toBeNull()
        expect(tabAtIndex(inFirst, 'last')).toBe('b')
        expect(tabAtIndex(l, 'last')).toBe('c')
    })

    it("reads a pane's shown tab as its most recently focused", () => {
        expect(paneTab(l, 0)).toBe('c')
        expect(paneTab(l, 1)).toBe('d')
        expect(paneTab(l, 2)).toBeNull()
    })

    it("lists only the focused group's tabs, most recent first", () => {
        const inFirst = layout([[['a', 'b', 'e'], ['c']]], ['b', 'c', 'e', 'a'])

        expect(groupRecent(inFirst)).toEqual(['b', 'e', 'a'])
        expect(groupRecent(emptyTabLayout())).toEqual([])
    })
})

describe('walking the recent tabs (Ctrl+Tab held)', () => {
    // One group, a focused, then c, then b by recency; d is in another group.
    const start = layout([[['a', 'b', 'c'], ['d']]], ['a', 'd', 'c', 'b'])

    /** The layout after the walk's stop is focused, as the tab area does on each press. */
    const stepped = (l: TabLayout, walk: RecentWalk | null, step: 1 | -1 = 1) => {
        const next = stepRecentWalk(l, walk, step)!
        return { walk: next, l: focusTab(l, next.ids[next.at]) }
    }

    it("starts on the group's previously used tab, in the order when it began", () => {
        const first = stepRecentWalk(start, null, 1)

        expect(first).toEqual({ ids: ['a', 'c', 'b'], at: 1 })
    })

    it('keeps that order on each press, though focusing reorders recent, and wraps', () => {
        const one = stepped(start, null)
        const two = stepped(one.l, one.walk)
        const three = stepped(two.l, two.walk)

        expect([one, two, three].map(({ walk }) => walk.ids[walk.at])).toEqual(['c', 'b', 'a'])
        expect(three.walk.ids).toEqual(['a', 'c', 'b'])
    })

    it('steps backwards from the start to the least recently used', () => {
        expect(stepRecentWalk(start, null, -1)).toEqual({ ids: ['a', 'c', 'b'], at: 2 })
    })

    it('has nowhere to go in a group of one, or with no tabs', () => {
        expect(stepRecentWalk(layout([[['a'], ['b']]]), null, 1)).toBeNull()
        expect(stepRecentWalk(emptyTabLayout(), null, 1)).toBeNull()
    })

    it('starts over when a tab of the walk has closed, never stopping on it', () => {
        const one = stepped(start, null)
        const closed = closeTab(one.l, 'b')

        const next = stepRecentWalk(closed, one.walk, 1)

        expect(next).toEqual({ ids: ['c', 'a'], at: 1 })
    })

    it('starts over when a tab of the walk left for another group', () => {
        const one = stepped(start, null)
        const moved = focusTab(moveTab(one.l, 'b', { pane: 0, group: 1, index: 0 }), 'c')

        const next = stepRecentWalk(moved, one.walk, 1)

        expect(next).toEqual({ ids: ['c', 'a'], at: 1 })
    })

    it('starts over in the new group when the focus moved without it', () => {
        const one = stepped(start, null)
        const elsewhere = openTab(focusTab(one.l, 'd'), 'e', true)

        const next = stepRecentWalk(elsewhere, one.walk, 1)

        expect(next).toEqual({ ids: ['e', 'd'], at: 1 })
    })
})

describe('stored layouts', () => {
    const live = (id: string) => id !== 'dead'

    it('reads a valid layout back unchanged', () => {
        const l = layout([[['a', 'b'], ['c']], [['d']]], ['c', 'a', 'd', 'b'], 'd')

        expect(normalizeTabLayout(JSON.parse(JSON.stringify(l)), live)).toEqual(l)
    })

    it('drops dead ids and the groups and panes they leave empty', () => {
        const raw = {
            panes: [[['dead']], [['a', 'dead'], ['dead']]],
            recent: ['dead', 'a'],
            preview: 'dead',
        }

        expect(normalizeTabLayout(raw, live)).toEqual(layout([[['a']]], ['a']))
    })

    it('keeps only the first of a duplicated id', () => {
        const raw = { panes: [[['a', 'b'], ['a']], [['b', 'c']]] }

        expect(normalizeTabLayout(raw, live).panes).toEqual([[['a', 'b']], [['c']]])
    })

    it('folds panes past the limit into the last one', () => {
        const raw = { panes: [[['a']], [['b']], [['c']], [['d']]] }

        expect(normalizeTabLayout(raw, live).panes).toEqual([[['a']], [['b']], [['c'], ['d']]])
    })

    it('repairs recent: unknown and repeated ids go, missing open ones are added', () => {
        const raw = { panes: [[['a', 'b']]], recent: ['x', 'b', 'b'] }

        expect(normalizeTabLayout(raw, live).recent).toEqual(['b', 'a'])
    })

    it('reads a preview that is not open as none', () => {
        const raw = { panes: [[['a']]], preview: 'z' }

        expect(normalizeTabLayout(raw, live).preview).toBeNull()
    })

    it.each([
        null,
        'panes',
        5,
        { panes: 'x' },
        { panes: [['a']] },
        { panes: [[[1, null]]] },
        { groups: [['a']] },
    ])('reads malformed input %j as empty', (raw) => {
        expect(normalizeTabLayout(raw, live)).toEqual(emptyTabLayout())
    })

    it('reads back what was written under a key, and nothing under another', () => {
        const l = layout([[['a', 'b']], [['c']]], ['c', 'a', 'b'], 'c')
        writeStored('someTabs', l)

        const read = (key: string) => readStored(key, (stored) => normalizeTabLayout(stored, live))
        expect(read('someTabs')).toEqual(l)
        expect(read('otherTabs')).toEqual(emptyTabLayout())
    })
})
