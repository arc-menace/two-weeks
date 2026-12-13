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

                <!-- A grid rather than a list: the name matters far less than the
                     shape, and 56 icons in a single column is a scroll nobody
                     finishes. -->
                <div
                    class="mt-2 grid max-h-[220px] grid-cols-6 gap-1 overflow-y-auto"
                    @keydown="onGridKey"
                >
                    <button
                        type="button"
                        class="text-ink-soft hover:bg-surface flex aspect-square cursor-pointer items-center justify-center rounded-md border-none bg-transparent focus-visible:-outline-offset-2"
                        :class="{ 'tw-icon-picker__option--selected': modelValue === null }"
                        :aria-pressed="modelValue === null"
                        :tabindex="tabStop === null ? 0 : -1"
                        :aria-label="$t('ui.iconPicker.noIcon')"
                        :title="$t('ui.iconPicker.noIcon')"
                        @click="choose(null)"
                    >
                        <span class="bg-ink-faint h-2 w-2 rounded-full"></span>
                    </button>

                    <button
                        v-for="name in matches"
                        :key="name"
                        type="button"
                        class="text-ink-soft hover:bg-surface flex aspect-square cursor-pointer items-center justify-center rounded-md border-none bg-transparent focus-visible:-outline-offset-2"
                        :class="{ 'tw-icon-picker__option--selected': modelValue === name }"
                        :aria-pressed="modelValue === name"
                        :tabindex="tabStop === name ? 0 : -1"
                        :aria-label="name"
                        :title="name"
                        @click="choose(name)"
                    >
                        <component :is="ICONS[name]" class="h-4 w-4" aria-hidden="true" />
                    </button>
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
import { computed, ref, useId, useTemplateRef } from 'vue'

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
}

const matches = computed(() => searchIcons(search.value))
const selectedIcon = computed(() => iconComponent(props.modelValue))

// The grid is one Tab stop: the chosen icon, or "No icon" when the search hides it.
const tabStop = computed(() =>
    props.modelValue !== null && matches.value.includes(props.modelValue) ? props.modelValue : null,
)

const COLUMNS = 6

// Arrows walk the grid by cell and row, Home and End to its ends.
function onGridKey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const cells = [...(event.currentTarget as HTMLElement).children] as HTMLElement[]
    const at = cells.indexOf(event.target as HTMLElement)
    if (at === -1) return
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUMNS, ArrowDown: COLUMNS }[event.key]
    // Arrows stop at the grid's edges rather than wrap; Home and End are the kit's own.
    const next = step === undefined ? rovingIndex(event.key, at, cells.length) : at + step
    if (next === null || next < 0 || next >= cells.length) return
    event.preventDefault()
    cells[next]?.focus()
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
