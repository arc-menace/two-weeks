<template>
    <div class="inline-flex">
        <button
            type="button"
            class="tw-field bg-card text-ink flex h-11 cursor-pointer items-center gap-2 rounded-lg border-[1px] border-solid px-3 text-sm"
            :aria-label="
                modelValue
                    ? $t('ui.iconPicker.buttonLabel', { name: modelValue })
                    : $t('ui.iconPicker.buttonLabelNone')
            "
            :title="modelValue ?? $t('ui.iconPicker.noIcon')"
            :popovertarget="menuId"
            :style="{ anchorName }"
        >
            <component
                :is="selectedIcon"
                v-if="selectedIcon"
                class="h-4 w-4 shrink-0"
                aria-hidden="true"
            />
            <span v-else class="bg-ink-faint h-2 w-2 shrink-0 rounded-full"></span>
            <IconChevronDown class="text-ink-faint h-3 w-3 shrink-0" aria-hidden="true" />
        </button>

        <!-- Search is cleared on close, not on open, so the grid doesn't jump as it appears. -->
        <AnchoredPopover
            :id="menuId"
            ref="popover"
            :anchor="anchorName"
            class="w-[280px]"
            @opening="open = true"
            @closed="onClosed"
        >
            <!-- Mounted while open: every vendored icon is a lot of buttons to keep around closed. -->
            <template v-if="open">
                <TextField
                    id="icon-picker-search"
                    v-model="search"
                    :label="$t('ui.iconPicker.searchLabel')"
                    :placeholder="$t('ui.iconPicker.searchPlaceholder')"
                />

                <!-- A grid, as the shape matters more than the name; only cells near the scroll position are built. -->
                <div
                    ref="grid"
                    class="mt-2 grid max-h-[220px] grid-cols-6 gap-1 overflow-y-auto"
                    :style="{ gridTemplateRows: `repeat(${rowCount}, ${cellSize}px)` }"
                    @scroll="onGridScroll"
                    @focusin="focusedCell = cellOf($event.target)"
                    @focusout="onGridFocusOut"
                    @keydown="onGridKey"
                >
                    <template v-for="cell in shownCells" :key="cell.name ?? 0">
                        <button
                            v-if="cell.name === null"
                            type="button"
                            class="text-ink-soft hover:bg-surface flex cursor-pointer items-center justify-center rounded-md border-none bg-transparent focus-visible:-outline-offset-2"
                            :class="{ 'tw-icon-picker__option--selected': modelValue === null }"
                            :style="cell.place"
                            :data-cell="cell.index"
                            :aria-pressed="modelValue === null"
                            :tabindex="tabStop === cell.index ? 0 : -1"
                            :aria-label="$t('ui.iconPicker.noIcon')"
                            :title="$t('ui.iconPicker.noIcon')"
                            @click="choose(null)"
                        >
                            <span class="bg-ink-faint h-2 w-2 rounded-full"></span>
                        </button>

                        <button
                            v-else
                            type="button"
                            class="text-ink-soft hover:bg-surface flex cursor-pointer items-center justify-center rounded-md border-none bg-transparent focus-visible:-outline-offset-2"
                            :class="{
                                'tw-icon-picker__option--selected': modelValue === cell.name,
                            }"
                            :style="cell.place"
                            :data-cell="cell.index"
                            :aria-pressed="modelValue === cell.name"
                            :tabindex="tabStop === cell.index ? 0 : -1"
                            :aria-label="cell.name"
                            :title="cell.name"
                            @click="choose(cell.name)"
                        >
                            <component :is="ICONS[cell.name]" class="h-4 w-4" aria-hidden="true" />
                        </button>
                    </template>
                </div>

                <p v-if="matches.length === 0" class="text-ink-faint mt-2 text-center text-xs">
                    {{ $t('ui.iconPicker.noMatches', { search }) }}
                </p>
            </template>
        </AnchoredPopover>
    </div>
</template>

<script setup lang="ts">
// A searchable dropdown over every SVG vendored in src/assets/icons. The list
// is the folder, not a hand-kept array (see composables/icons.ts), so adding an
// icon to the app adds it here.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'

import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import AnchoredPopover from './AnchoredPopover.vue'
import TextField from './TextField.vue'
import { ICONS, iconComponent, searchIcons } from '../../composables/icons'
import { rovingIndex } from '../../composables/rovingFocus'

const props = defineProps<{ modelValue: string | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const menuId = useId()
const anchorName = `--${menuId.replace(/[^\w-]/g, '')}`
const popover = useTemplateRef<InstanceType<typeof AnchoredPopover>>('popover')
const open = ref(false)
const search = ref('')

function onClosed() {
    open.value = false
    search.value = ''
    scrollTop.value = 0
}

const matches = computed(() => searchIcons(search.value))
const selectedIcon = computed(() => iconComponent(props.modelValue))

// Cells are numbered from "No icon" at 0; icon `matches[i]` is cell i + 1.
const cellCount = computed(() => matches.value.length + 1)

// The grid is one Tab stop: the chosen icon, or "No icon" when the search hides it.
const tabStop = computed(() =>
    props.modelValue === null ? 0 : matches.value.indexOf(props.modelValue) + 1,
)

const COLUMNS = 6
/** The grid's `gap-1` and `max-h-[220px]`, in px. */
const GAP = 4
const MAX_HEIGHT = 220
/** Rows built past each end of the view, so a scroll shows icons before this catches up. */
const OVERSCAN = 4

const grid = useTemplateRef<HTMLElement>('grid')
const gridWidth = ref(0)
const scrollTop = ref(0)
const focusedCell = ref<number | null>(null)

// The bar comes and goes with the search's matches, and takes its width from the columns.
watch(grid, (el, _, onCleanup) => {
    if (!el) return
    const observer = new ResizeObserver(() => (gridWidth.value = el.clientWidth))
    observer.observe(el)
    onCleanup(() => observer.disconnect())
})

function onGridScroll(event: Event) {
    scrollTop.value = (event.currentTarget as HTMLElement).scrollTop
}

// Square: a column's width, which is also each row's height. 36 until measured, about what the popover gives.
const cellSize = computed(() =>
    gridWidth.value ? (gridWidth.value - GAP * (COLUMNS - 1)) / COLUMNS : 36,
)
const rowCount = computed(() => Math.ceil(cellCount.value / COLUMNS))

/** The cells to build: the rows in view, plus the Tab stop and the focused cell wherever they are. */
const shownCells = computed(() => {
    const pitch = cellSize.value + GAP
    // A search that shortens the grid leaves the old position until its scroll event.
    const top = Math.min(scrollTop.value, Math.max(0, rowCount.value * pitch - MAX_HEIGHT))
    const first = Math.max(0, Math.floor(top / pitch) - OVERSCAN) * COLUMNS
    const last = Math.min(
        cellCount.value,
        (Math.ceil((top + MAX_HEIGHT) / pitch) + OVERSCAN) * COLUMNS,
    )
    const indexes = new Set([tabStop.value, focusedCell.value ?? tabStop.value])
    for (let index = first; index < last; index++) indexes.add(index)
    return [...indexes]
        .filter((index) => index < cellCount.value)
        .sort((a, b) => a - b)
        .map((index) => ({
            index,
            name: index === 0 ? null : matches.value[index - 1],
            place: { gridRow: Math.floor(index / COLUMNS) + 1, gridColumn: (index % COLUMNS) + 1 },
        }))
})

function cellOf(target: EventTarget | null): number | null {
    const cell = (target as HTMLElement | null)?.dataset.cell
    return cell === undefined ? null : Number(cell)
}

function onGridFocusOut({ target }: FocusEvent) {
    // Another window took the focus, and this cell gets it back.
    if (document.activeElement === target) return
    // Removing the cell an arrow key just left fires this too, when the next one is already tracked.
    if (cellOf(target) === focusedCell.value) focusedCell.value = null
}

// Arrows walk the grid by cell and row, Home and End to its ends.
async function onGridKey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const at = cellOf(event.target)
    if (at === null) return
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUMNS, ArrowDown: COLUMNS }[event.key]
    // Arrows stop at the grid's edges rather than wrap; Home and End are the kit's own.
    const next = step === undefined ? rovingIndex(event.key, at, cellCount.value) : at + step
    if (next === null || next < 0 || next >= cellCount.value) return
    event.preventDefault()
    // Built first if it is out of view; focusing it then scrolls its row in.
    focusedCell.value = next
    await nextTick()
    grid.value?.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus()
}

function choose(name: string | null) {
    emit('update:modelValue', name)
    popover.value?.hide()
}
</script>

<style scoped>
/* Not a Tailwind ring: the brand colour is a CSS variable that both themes
   redefine, and the selected state has to follow it. */
.tw-icon-picker__option--selected {
    background: var(--color-brand-50);
    color: var(--color-brand-600);
}
</style>
