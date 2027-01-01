<template>
    <div class="flex flex-col">
        <label v-if="label" :for="id" class="text-ink text-sm font-medium">{{ label }}</label>
        <div :class="label ? 'mt-1.5' : ''">
            <input
                :id="id"
                v-model="model"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                :aria-expanded="open"
                :aria-controls="`${id}-list`"
                :aria-activedescendant="active === null ? undefined : `${id}-option-${active}`"
                autocomplete="off"
                class="tw-field text-ink placeholder:text-ink-faint bg-card h-11 w-full rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                :style="{ anchorName }"
                :placeholder="placeholder"
                @focus="show(false)"
                @click="show(false)"
                @input="show(true)"
                @blur="hide"
                @keydown="onKeydown"
            />

            <!-- A manual popover like SelectField's, so a card or modal can't clip it. -->
            <Transition name="tw-pop">
                <ul
                    v-if="listShown"
                    :id="`${id}-list`"
                    ref="list"
                    popover="manual"
                    role="listbox"
                    class="tw-pop tw-combo-list bg-paper border-line rounded-card shadow-card m-0 max-h-64 list-none overflow-y-auto border-[1px] border-solid p-1"
                    :style="{ positionAnchor: anchorName }"
                    @beforetoggle="markPopoverSide"
                >
                    <li
                        v-for="(option, index) in shown"
                        :id="`${id}-option-${index}`"
                        :key="option"
                        role="option"
                        :aria-selected="option === model"
                        class="text-ink cursor-pointer truncate rounded-md px-2 py-1.5 text-sm"
                        :class="index === active ? 'bg-brand-50' : ''"
                        @mousedown.prevent="choose(option)"
                        @mouseenter="active = index"
                    >
                        {{ option }}
                    </li>
                </ul>
            </Transition>
        </div>
    </div>
</template>

<script setup lang="ts">
// Free text with suggestions: the list offers, the field takes whatever is typed.
// SelectField is the one for a fixed set of choices.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'

import { markPopoverSide } from '../../composables/popoverSide'

const props = defineProps<{
    id: string
    label?: string
    placeholder?: string
    suggestions: readonly string[]
}>()

const model = defineModel<string>({ required: true })

const list = useTemplateRef<HTMLElement>('list')
const anchorName = `--combo-${useId().replace(/[^\w-]/g, '')}`
const open = ref(false)
/** Only once the user types: focusing a filled field still shows every suggestion. */
const filtering = ref(false)
const active = ref<number | null>(null)

const shown = computed(() => {
    const text = model.value.trim().toLowerCase()
    return filtering.value && text
        ? props.suggestions.filter((s) => s.toLowerCase().includes(text))
        : props.suggestions
})

const listShown = computed(() => open.value && shown.value.length > 0)
// Mounted by the v-if, then lifted into the top layer. jsdom has no popover API.
watch(listShown, (now) => now && list.value?.showPopover?.(), { flush: 'post' })

function show(typed: boolean) {
    if (typed || !open.value) active.value = null
    if (typed) filtering.value = true
    open.value = true
}

function hide() {
    open.value = false
    filtering.value = false
    active.value = null
}

function choose(option: string) {
    model.value = option
    hide()
}

function move(by: 1 | -1) {
    const count = shown.value.length
    if (!count) return
    active.value =
        active.value === null ? (by === 1 ? 0 : count - 1) : (active.value + by + count) % count
    void nextTick(() =>
        document
            .getElementById(`${props.id}-option-${active.value}`)
            ?.scrollIntoView?.({ block: 'nearest' }),
    )
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        if (!open.value) show(false)
        move(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Enter' && open.value && active.value !== null) {
        // Only when a suggestion is highlighted, so Enter otherwise still submits the form.
        event.preventDefault()
        choose(shown.value[active.value])
    } else if (event.key === 'Escape' && open.value && shown.value.length) {
        // Default prevented, so a dialog around it stays open.
        event.preventDefault()
        hide()
    }
}
</script>

<style scoped>
/* Under the field and at least as wide, flipping when there is no room. */
.tw-combo-list {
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
