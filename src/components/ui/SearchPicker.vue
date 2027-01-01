<template>
    <div class="flex flex-col">
        <label v-if="label" :for="id" class="text-ink text-sm font-medium">{{ label }}</label>
        <div class="relative" :class="label ? 'mt-1.5' : ''" :style="{ anchorName }">
            <!-- A chosen item reads as a value, not as a search box; clicking it
                 goes back to searching. -->
            <div
                v-if="selected && !searching"
                class="tw-field bg-card flex h-11 items-center gap-2 rounded-lg border-[1px] border-solid px-3"
            >
                <button
                    :id="id"
                    ref="chosen"
                    type="button"
                    class="text-ink flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-start text-sm"
                    @click="startSearching"
                >
                    <slot name="icon" :item="selected" />
                    <span class="truncate">{{ selected.label }}</span>
                    <span v-if="selected.note" class="text-ink-faint flex-none text-xs">
                        {{ selected.note }}
                    </span>
                </button>
                <button
                    type="button"
                    class="text-ink-faint hover:text-ink flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0"
                    :aria-label="
                        label
                            ? $t('ui.searchPicker.clear', { label })
                            : $t('ui.searchPicker.clearSelection')
                    "
                    @click="clear"
                >
                    <IconXmark class="h-3 w-3" aria-hidden="true" />
                </button>
            </div>
            <input
                v-else
                :id="id"
                ref="input"
                v-model="term"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="listShown"
                :aria-controls="`${id}-list`"
                :aria-activedescendant="listShown ? `${id}-option-${active}` : undefined"
                :aria-invalid="error ? true : undefined"
                :aria-describedby="error ? `${id}-error` : undefined"
                autocomplete="off"
                class="tw-field text-ink placeholder:text-ink-faint bg-card h-11 w-full rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                :class="{ 'ps-10': $slots.lead }"
                :placeholder="placeholder ?? $t('ui.searchPicker.placeholder')"
                @focus="open = true"
                @blur="onBlur"
                @input="open = true"
                @keydown="onKeydown"
            />
            <!-- Where a picked item's icon sits, for typed text the caller knows more about. -->
            <span
                v-if="$slots.lead && !(selected && !searching)"
                class="pointer-events-none absolute top-0 left-3 flex h-11 items-center"
            >
                <slot name="lead" />
            </span>

            <!-- A manual popover like SelectField's, so a modal <dialog> neither clips
                 nor scrolls to fit it. -->
            <Transition name="tw-pop">
                <ul
                    v-if="listShown"
                    :id="`${id}-list`"
                    ref="list"
                    popover="manual"
                    role="listbox"
                    class="tw-pop tw-search-list bg-paper border-line rounded-card shadow-card m-0 max-h-64 list-none overflow-y-auto border-[1px] border-solid p-1"
                    :style="{ positionAnchor: anchorName }"
                    @beforetoggle="markPopoverSide"
                >
                    <li
                        v-for="(option, index) in options"
                        :id="`${id}-option-${index}`"
                        :key="option.kind === 'item' ? option.item.id : '__create'"
                        role="option"
                        :aria-selected="index === active"
                        class="text-ink flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                        :class="index === active ? 'bg-brand-50' : ''"
                        @mousedown.prevent="choose(option)"
                        @mouseenter="active = index"
                    >
                        <template v-if="option.kind === 'item'">
                            <slot name="icon" :item="option.item" />
                            <span class="min-w-0 truncate">{{ option.item.label }}</span>
                            <span v-if="option.item.note" class="text-ink-faint flex-none text-xs">
                                {{ option.item.note }}
                            </span>
                            <span
                                v-if="option.item.detail"
                                class="text-ink-faint ms-auto truncate text-xs"
                            >
                                {{ option.item.detail }}
                            </span>
                        </template>
                        <template v-else>
                            <IconPlus class="text-brand-600 h-3 w-3" aria-hidden="true" />
                            <span>{{ $t('ui.searchPicker.create', { name: term.trim() }) }}</span>
                        </template>
                    </li>
                </ul>
            </Transition>
        </div>
        <p v-if="error" :id="`${id}-error`" class="text-danger mt-1 text-xs">{{ error }}</p>
    </div>
</template>

<script setup lang="ts">
// A search box over a list, with an inline "Create '<typed>'" option. Knows
// nothing about what it lists: the caller passes plain items, renders their
// icon through the slot, and does the creating when `create` fires.
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'

import IconPlus from '../../assets/icons/plus.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import { markPopoverSide } from '../../composables/popoverSide'
import { compareText } from '../../i18n'

type PickerItem = {
    id: string
    label: string
    /** Tells apart items with the same label, so it also shows once picked. */
    note?: string
    /** Shown at the row's end, in the list only. */
    detail?: string
}

const props = withDefaults(
    defineProps<{
        id: string
        items: PickerItem[]
        label?: string
        placeholder?: string
        allowCreate?: boolean
        autofocus?: boolean
        error?: string
        /** Most visible matches; the list scrolls past this many anyway. */
        limit?: number
        /** Looser equality than case-insensitive: a match is listed first and
         *  replaces the Create option. */
        sameName?: (label: string, term: string) => boolean
        /** Keep the items' own order among equally good matches, instead of alphabetical. */
        keepOrder?: boolean
    }>(),
    {
        label: undefined,
        placeholder: undefined,
        allowCreate: true,
        autofocus: false,
        error: undefined,
        limit: 50,
        sameName: undefined,
        keepOrder: false,
    },
)

const emit = defineEmits<{ create: [name: string] }>()
const model = defineModel<string | null>({ required: true })
/** The search box's text. Bind it to put a name in the box from outside, or to
 *  read what was typed but not picked. */
const term = defineModel<string>('term', { default: '' })

const input = useTemplateRef<HTMLInputElement>('input')
const chosen = useTemplateRef<HTMLButtonElement>('chosen')
const open = ref(false)
const searching = ref(false)
const active = ref(0)

const selected = computed(() => props.items.find((i) => i.id === model.value) ?? null)

type Option = { kind: 'item'; item: PickerItem } | { kind: 'create' }

const options = computed<Option[]>(() => {
    const needle = term.value.trim().toLowerCase()
    const same = (label: string) =>
        label.toLowerCase() === needle || (!!needle && !!props.sameName?.(label, term.value))
    const compare = compareText()
    // Ranked once per item, not on every comparison of the sort.
    const ranked: { item: PickerItem; rank: number }[] = []
    for (const item of props.items) {
        const lower = item.label.toLowerCase()
        const isSame = same(item.label)
        if (needle && !lower.includes(needle) && !isSame) continue
        ranked.push({ item, rank: isSame ? 0 : lower.startsWith(needle) ? 1 : 2 })
    }
    const matches = ranked
        // Same name, then prefix matches, then alphabetical (or the caller's order).
        .sort(
            (a, b) =>
                a.rank - b.rank || (props.keepOrder ? 0 : compare(a.item.label, b.item.label)),
        )
        .slice(0, props.limit)
        .map(({ item }): Option => ({ kind: 'item', item }))
    // Every same-named item passes the filter, so the ranks already say whether one exists.
    const exact = ranked.some((r) => r.rank === 0)
    if (props.allowCreate && needle && !exact) matches.push({ kind: 'create' })
    return matches
})

// The highlight restarts when what `options` reads changes. Watching `options` would sort it while closed too.
watch(
    [
        () => props.items,
        term,
        () => props.limit,
        () => props.allowCreate,
        () => props.sameName,
        () => props.keepOrder,
    ],
    () => (active.value = 0),
)

const list = useTemplateRef<HTMLElement>('list')
const anchorName = `--search-${useId().replace(/[^\w-]/g, '')}`
const listShown = computed(() => open.value && options.value.length > 0)
// Mounted by the v-if, then lifted into the top layer. jsdom has no popover API.
watch(listShown, (shown) => shown && list.value?.showPopover?.(), { flush: 'post' })

onMounted(() => {
    if (props.autofocus) (input.value ?? chosen.value)?.focus()
})

async function startSearching() {
    searching.value = true
    term.value = ''
    await nextTick()
    input.value?.focus()
}

function clear() {
    model.value = null
    void startSearching()
}

function choose(option: Option) {
    if (option.kind === 'create') {
        emit('create', term.value.trim())
    } else {
        model.value = option.item.id
    }
    term.value = ''
    open.value = false
    searching.value = false
}

function onBlur() {
    open.value = false
    // Leaving without picking goes back to showing the current value.
    if (selected.value) searching.value = false
}

function scrollActive() {
    void nextTick(() =>
        document
            .getElementById(`${props.id}-option-${active.value}`)
            ?.scrollIntoView?.({ block: 'nearest' }),
    )
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') {
        event.preventDefault()
        open.value = true
        active.value = Math.min(active.value + 1, options.value.length - 1)
        scrollActive()
    } else if (event.key === 'ArrowUp') {
        event.preventDefault()
        active.value = Math.max(active.value - 1, 0)
        scrollActive()
    } else if (event.key === 'Enter') {
        const option = options.value[active.value]
        if (open.value && option) {
            event.preventDefault()
            choose(option)
        }
    } else if (event.key === 'Escape' && open.value) {
        // Inside a <dialog>, Escape would otherwise close the whole modal.
        event.preventDefault()
        event.stopPropagation()
        open.value = false
    }
}
</script>

<style scoped>
/* Under the field and as wide, flipping above when there is no room below. */
.tw-search-list {
    inset: auto;
    margin: 4px 0 0;
    top: anchor(bottom);
    left: anchor(left);
    width: anchor-size(width);
    position-try-fallbacks: flip-block;
}
</style>
