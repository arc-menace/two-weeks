<template>
    <div class="flex flex-col">
        <label v-if="label" :id="`${id}-label`" :for="id" class="text-ink text-sm font-medium">
            {{ label }}
        </label>
        <div class="relative" :class="label ? 'mt-1.5' : ''">
            <!-- Typing filters the list; shows the picked label until it has focus. -->
            <input
                v-if="searchable"
                v-bind="fieldAttrs"
                type="text"
                aria-autocomplete="list"
                autocomplete="off"
                spellcheck="false"
                :class="fieldClass"
                :placeholder="selected?.label"
                :value="open ? query : (selected?.label ?? '')"
                @click="show()"
                @input="search(($event.target as HTMLInputElement).value)"
                @blur="hide"
                @keydown="onKeydown"
            />
            <button
                v-else
                v-bind="fieldAttrs"
                type="button"
                :class="fieldClass"
                @click="toggle"
                @blur="hide"
                @keydown="onKeydown"
            >
                <component
                    :is="selected.icon"
                    v-if="iconOnly && selected?.icon"
                    class="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                />
                <span :class="iconOnly ? 'sr-only' : 'min-w-0 truncate'">{{
                    selected?.label
                }}</span>
            </button>
            <!-- Over a search field it takes its own clicks, or it would show the text cursor. -->
            <span
                class="absolute inset-y-0 right-0 flex w-9 items-center justify-center"
                :class="searchable && !disabled ? 'cursor-pointer' : 'pointer-events-none'"
                aria-hidden="true"
                @mousedown.left.prevent="onCaret"
            >
                <IconChevronDown class="text-ink-faint h-3 w-3" />
            </span>

            <!-- A manual popover, so it opens in the top layer: nothing it sits in
                 (a card, a modal <dialog>) can clip it, and focus stays on the button. -->
            <ul
                :id="`${id}-list`"
                ref="list"
                popover="manual"
                role="listbox"
                class="tw-pop tw-select-list bg-paper border-line rounded-card shadow-card m-0 max-h-64 list-none overflow-y-auto border-[1px] border-solid p-1"
                :style="{ positionAnchor: anchorName }"
                @beforetoggle="markPopoverSide"
            >
                <li
                    v-if="!shown.length"
                    role="presentation"
                    class="text-ink-soft px-2 py-1.5 text-sm"
                >
                    {{ $t('ui.selectField.noMatches') }}
                </li>
                <li
                    v-for="(option, index) in shown"
                    :id="`${id}-option-${index}`"
                    :key="option.value"
                    :data-value="option.value"
                    role="option"
                    :aria-selected="option.value === model"
                    class="text-ink flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                    :class="index === active ? 'bg-brand-50' : ''"
                    :title="option.label"
                    @mousedown.prevent="choose(option.value)"
                    @mouseenter="active = index"
                >
                    <component
                        :is="option.icon"
                        v-if="option.icon"
                        class="text-ink-soft h-3.5 w-3.5 shrink-0"
                        aria-hidden="true"
                    />
                    <span class="min-w-0 flex-1 truncate" :style="fontStyle(option.font)">
                        {{ option.label }}
                    </span>
                    <!-- Its own title, so hovering it says what it marks rather than the label. -->
                    <span
                        v-if="option.badge"
                        class="text-ink-faint flex shrink-0"
                        :title="option.badge.title"
                    >
                        <component
                            :is="option.badge.icon"
                            class="h-3 w-3"
                            role="img"
                            :aria-label="option.badge.title"
                        />
                    </span>
                    <IconCheck
                        v-if="option.value === model"
                        class="text-brand-600 h-3 w-3 shrink-0"
                        aria-hidden="true"
                    />
                </li>
            </ul>
        </div>
    </div>
</template>

<script setup lang="ts">
// The app's select. A button and its own list rather than a native <select>:
// the native one paints a platform arrow, and its list is the OS menu, which
// on macOS opens over the field instead of below it. The label is optional so
// one can sit inline in another field's row.
// Lived under Onboarding/ until the contact form needed it, same move TextField made.
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef } from 'vue'
import IconCheck from '../../assets/icons/check.svg?component'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import { markPopoverSide } from '../../composables/popoverSide'
import type { SelectOption } from './selectOption'

const props = defineProps<{
    id: string
    label?: string
    /** Names the select when it has no visible label. */
    ariaLabel?: string
    /** The 2.25rem height of a row's inline inputs. */
    dense?: boolean
    /** Shows the picked option's icon without its label, at a toolbar's 2.5rem height. */
    iconOnly?: boolean
    disabled?: boolean
    /** A text field that filters the options, for lists too long to scroll. */
    searchable?: boolean
    options: readonly SelectOption[]
}>()

const model = defineModel<string>({ required: true })

const list = useTemplateRef<HTMLElement>('list')
const anchorName = `--select-${useId().replace(/[^\w-]/g, '')}`
const open = ref(false)
const active = ref(0)
const query = ref('')

const selected = computed(() => props.options.find((o) => o.value === model.value))
const shown = computed(() => {
    const words = query.value.toLowerCase().split(/\s+/).filter(Boolean)
    return words.length
        ? props.options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)))
        : props.options
})

/** A family the computer lacks falls back to the UI font, not the browser's serif. */
const fontStyle = (font?: string) =>
    font ? { fontFamily: `${JSON.stringify(font)}, var(--font-ui)` } : undefined

const fieldAttrs = computed(() => ({
    id: props.id,
    role: 'combobox',
    'aria-haspopup': 'listbox' as const,
    'aria-expanded': open.value,
    'aria-controls': `${props.id}-list`,
    'aria-labelledby': props.label ? `${props.id}-label ${props.id}` : undefined,
    'aria-label': props.label ? undefined : props.ariaLabel,
    'aria-activedescendant':
        open.value && shown.value.length ? `${props.id}-option-${active.value}` : undefined,
    disabled: props.disabled,
    // While searching, the typed text stays in the UI font.
    style: { anchorName, ...(open.value ? {} : fontStyle(selected.value?.font)) },
    title: selected.value?.label,
}))
const fieldClass = computed(() => [
    'tw-field text-ink bg-card flex w-full items-center rounded-lg border-[1px] border-solid ps-3 text-start text-sm transition-colors',
    props.iconOnly ? 'h-10 pe-7' : props.dense ? 'h-9 pe-9' : 'h-11 pe-9',
    props.disabled
        ? 'cursor-default opacity-50'
        : props.searchable
          ? 'cursor-text'
          : 'cursor-pointer',
])

function search(text: string) {
    if (!open.value) return show(text)
    query.value = text
    move(0)
}

function show(text = open.value ? query.value : '') {
    // Cleared here, not on hide, so the list doesn't refill as it fades out.
    query.value = text
    active.value = Math.max(
        0,
        shown.value.findIndex((o) => o.value === model.value),
    )
    open.value = true
    // jsdom has no popover API.
    if (!list.value?.matches?.(':popover-open')) list.value?.showPopover?.()
    void nextTick(scrollActive)
}

function hide() {
    open.value = false
    if (list.value?.matches?.(':popover-open')) list.value.hidePopover()
}

function toggle() {
    if (open.value) hide()
    else show()
}

function onCaret() {
    document.getElementById(props.id)?.focus()
    toggle()
}

function choose(value: string) {
    model.value = value
    hide()
}

function scrollActive() {
    document
        .getElementById(`${props.id}-option-${active.value}`)
        ?.scrollIntoView?.({ block: 'nearest' })
}

function move(to: number) {
    active.value = Math.max(Math.min(to, shown.value.length - 1), 0)
    void nextTick(scrollActive)
}

function onKeydown(event: KeyboardEvent) {
    // In a search field Space, Home and End edit the text.
    if (props.searchable && [' ', 'Home', 'End'].includes(event.key)) return
    if (!open.value) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
            event.preventDefault()
            show()
        }
        return
    }
    switch (event.key) {
        case 'ArrowDown':
            move(active.value + 1)
            break
        case 'ArrowUp':
            move(active.value - 1)
            break
        case 'Home':
            move(0)
            break
        case 'End':
            move(shown.value.length - 1)
            break
        case 'Enter':
        case ' ': {
            const option = shown.value[active.value]
            if (option) choose(option.value)
            break
        }
        case 'Tab':
            hide()
            return
        case 'Escape':
            // Default prevented below, so a dialog around it stays open.
            hide()
            break
        default:
            return
    }
    event.preventDefault()
}

onBeforeUnmount(hide)
</script>

<style scoped>
/* Under the field and at least as wide, flipping when there is no room. */
.tw-select-list {
    inset: auto;
    margin: 4px 0 0;
    top: anchor(bottom);
    left: anchor(left);
    min-width: anchor-size(width);
    max-width: min(24rem, calc(100vw - 16px));
    position-try-fallbacks:
        flip-block,
        flip-inline,
        flip-block flip-inline;
}
</style>
