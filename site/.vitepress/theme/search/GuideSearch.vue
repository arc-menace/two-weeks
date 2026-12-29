<script setup lang="ts">
import {
    computed,
    nextTick,
    onMounted,
    onUnmounted,
    ref,
    shallowRef,
    useTemplateRef,
    watch,
} from 'vue'
import { useText } from '../../i18n'
import type { Locale } from '../../i18n/locales'
import FaIcon from '../home/FaIcon.vue'
import type { GuideResult } from './guideIndex'

type Search = (query: string) => GuideResult[]

// One language's index is a few hundred KB, so it is fetched when the search first opens.
const INDEXES: Record<Locale, () => Promise<{ default: string }>> = {
    en: () => import('virtual:guide-index/en'),
    de: () => import('virtual:guide-index/de'),
    es: () => import('virtual:guide-index/es'),
    fr: () => import('virtual:guide-index/fr'),
}

const { t, locale } = useText()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const field = useTemplateRef<HTMLInputElement>('field')
const list = useTemplateRef<HTMLElement>('list')

const query = ref('')
const searches = shallowRef<Partial<Record<Locale, Search>>>({})
const failed = ref(false)

const search = computed(() => searches.value[locale.value])
const results = computed(() => search.value?.(query.value) ?? [])
const status = computed(() => {
    if (failed.value) return t.value.search.failed
    if (!query.value.trim()) return ''
    if (!search.value) return t.value.search.loading
    if (!results.value.length) return t.value.search.none({ query: query.value.trim() })
    return t.value.search.found({ count: results.value.length })
})

// The result Enter opens. The field keeps focus while the arrow keys move this.
const active = ref(0)
watch(results, () => {
    active.value = 0
    if (list.value) list.value.scrollTop = 0
})

async function load() {
    const wanted = locale.value
    failed.value = false
    if (searches.value[wanted]) return
    try {
        const [{ readGuideIndex, searchGuide }, { default: json }] = await Promise.all([
            import('./guideIndex'),
            INDEXES[wanted](),
        ])
        const index = readGuideIndex(json)
        searches.value = { ...searches.value, [wanted]: (text: string) => searchGuide(index, text) }
    } catch {
        // Offline, or a deploy since this page opened renamed the files.
        if (wanted === locale.value) failed.value = true
    }
}

function open() {
    if (!dialog.value?.open) dialog.value?.showModal()
    field.value?.focus()
    field.value?.select()
    void load()
}

const close = () => dialog.value?.close()

async function move(step: number) {
    const count = results.value.length
    if (!count) return
    active.value = (active.value + step + count) % count
    await nextTick()
    activeOption()?.scrollIntoView({ block: 'nearest' })
}

const activeOption = () => list.value?.querySelector<HTMLElement>('[aria-selected="true"]')

function onFieldKey(event: KeyboardEvent) {
    // An input method is using the key to pick its own suggestion.
    if (event.isComposing) return
    if (event.key === 'ArrowDown') void move(1)
    else if (event.key === 'ArrowUp') void move(-1)
    else if (event.key === 'Enter') activeOption()?.click()
    else return
    event.preventDefault()
}

// Closed at once, even for a section of this page: a modal dialog keeps focus from where the link
// leads (focus.ts). A click that opens a new tab leaves the results up.
function onResultClick(event: MouseEvent) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey) close()
}

function onKey(event: KeyboardEvent) {
    const command = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
    const shortcut = command && event.key.toLowerCase() === 'k'
    // By the character, since "/" needs Shift on some keyboards. In a field it is only typed.
    const slash =
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !(event.target as Element).closest?.('input, textarea, select, [contenteditable]')
    if (!shortcut && !slash) return
    event.preventDefault()
    open()
}

// VitePress swaps pages in place, so the browser's Back would leave the dialog open over the page or
// section it went to.
onMounted(() => {
    addEventListener('keydown', onKey)
    addEventListener('popstate', close)
})
onUnmounted(() => {
    removeEventListener('keydown', onKey)
    removeEventListener('popstate', close)
})
</script>

<template>
    <search class="guide-search">
        <button
            type="button"
            class="search-button"
            aria-haspopup="dialog"
            aria-keyshortcuts="/ Control+K Meta+K"
            @click="open"
        >
            <FaIcon name="magnifying-glass" />
            <span class="search-button-text">{{ t.search.button }}</span>
            <kbd aria-hidden="true">/</kbd>
        </button>
        <!-- The panel fills the dialog, so a click on the dialog itself is one on the backdrop. -->
        <dialog ref="dialog" class="search-dialog" :aria-label="t.search.title" @click.self="close">
            <div class="search-panel">
                <div class="search-row">
                    <FaIcon name="magnifying-glass" />
                    <!-- Text, not search: there, Esc clears the field before it closes the dialog.
                         Not v-model, which waits for a composed word to end: Android's keyboards
                         compose every word, so nothing would be found while typing one. -->
                    <input
                        ref="field"
                        :value="query"
                        type="text"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-controls="guide-search-results"
                        :aria-expanded="results.length > 0"
                        :aria-activedescendant="
                            results.length ? `guide-search-result-${active}` : undefined
                        "
                        :aria-label="t.search.title"
                        :placeholder="t.search.title"
                        enterkeyhint="go"
                        autocapitalize="none"
                        autocomplete="off"
                        autocorrect="off"
                        spellcheck="false"
                        maxlength="200"
                        autofocus
                        @input="query = ($event.target as HTMLInputElement).value"
                        @keydown="onFieldKey"
                    />
                    <button type="button" class="search-close" @click="close">
                        <FaIcon name="xmark" /><span class="visually-hidden">{{
                            t.search.close
                        }}</span>
                    </button>
                </div>
                <!-- Seen only when there is nothing else to see; always read out. -->
                <p
                    class="search-status"
                    :class="{ 'visually-hidden': !status || results.length }"
                    role="status"
                >
                    {{ status }}
                </p>
                <div
                    v-show="results.length"
                    id="guide-search-results"
                    ref="list"
                    class="search-results"
                    role="listbox"
                    :aria-label="t.search.results"
                >
                    <!-- Out of the tab order: the arrow keys reach them from the field. -->
                    <a
                        v-for="(result, at) in results"
                        :id="`guide-search-result-${at}`"
                        :key="result.link"
                        :href="result.link"
                        class="search-result"
                        role="option"
                        tabindex="-1"
                        :aria-selected="at === active"
                        @pointermove="active = at"
                        @click="onResultClick"
                    >
                        <span v-if="result.parents.length" class="search-parents">{{
                            result.parents.join(' › ')
                        }}</span>
                        <span class="search-heading"
                            ><component
                                :is="part.hit ? 'mark' : 'span'"
                                v-for="(part, i) in result.heading"
                                :key="i"
                                >{{ part.text }}</component
                            ></span
                        >
                        <span v-if="result.excerpt.length" class="search-excerpt"
                            ><component
                                :is="part.hit ? 'mark' : 'span'"
                                v-for="(part, i) in result.excerpt"
                                :key="i"
                                >{{ part.text }}</component
                            ></span
                        >
                    </a>
                </div>
            </div>
        </dialog>
    </search>
</template>

<style scoped>
.guide-search {
    flex: none;
    margin-inline-start: auto;
}

/* An icon like the header's others until there is room to draw it as a field. */
.search-button {
    display: grid;
    place-items: center;
    width: var(--icon-button);
    height: var(--icon-button);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ink-soft);
    cursor: pointer;
}

.search-button:hover {
    background: var(--surface);
    color: var(--ink);
}

.search-button-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
}

kbd {
    display: none;
    padding: 0 0.4rem;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--surface);
    font-family: var(--font-ui);
    font-size: 0.8125rem;
    line-height: 1.4;
}

@media (min-width: 60rem) {
    .search-button {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        width: 13rem;
        padding-inline: 0.75rem;
        /* A field's edge has to be 3:1 against the page to be found. */
        border: 1px solid var(--ink-faint);
        border-radius: var(--radius);
        font-size: 0.9375rem;
    }

    .search-button-text {
        position: static;
        width: auto;
        height: auto;
        clip-path: none;
    }

    kbd {
        display: block;
        margin-inline-start: auto;
    }
}

.search-dialog {
    width: min(40rem, 100% - 1rem);
    max-width: none;
    max-height: none;
    /* Near the top, so the field stays put as the results change and clears a phone's keyboard. */
    margin: 0.5rem auto auto;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    background: var(--bg);
    color: var(--ink);
    box-shadow: var(--shadow-lift);
}

.search-dialog::backdrop {
    background: rgb(0 0 0 / 0.45);
}

@media (min-width: 40.0625rem) {
    .search-dialog {
        margin-top: 10dvh;
    }
}

/* The page behind stays where it was. */
:global(html:has(.search-dialog[open])) {
    overflow: hidden;
}

.search-panel {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 1rem);
}

@media (min-width: 40.0625rem) {
    .search-panel {
        max-height: 75dvh;
    }
}

.search-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.5rem 0.5rem 1rem;
    color: var(--ink-soft);
}

input {
    flex: 1;
    min-width: 0;
    padding: 0.5rem 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    /* Alone in the dialog with the caret in it, it needs no ring; the row's line marks it below. */
    outline: none;
}

input::placeholder {
    color: var(--ink-faint);
    opacity: 1;
}

.search-row:has(input:focus-visible) {
    box-shadow: inset 0 -2px var(--link);
}

.search-close {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ink-soft);
    cursor: pointer;
}

.search-close:hover {
    background: var(--surface);
    color: var(--ink);
}

.search-status {
    margin: 0;
    padding: 1rem;
    color: var(--ink-soft);
    overflow-wrap: anywhere;
}

.search-results {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0.5rem;
}

.search-result {
    display: block;
    padding: 0.6rem 0.75rem;
    /* The active one's bar sits in this border, so no text shifts when it moves. */
    border-inline-start: 3px solid transparent;
    border-radius: 4px;
    color: var(--ink);
    line-height: 1.4;
    text-decoration: none;
}

/* Barred as well as tinted: color alone isn't a mark everyone can see. */
.search-result[aria-selected='true'] {
    border-inline-start-color: var(--link);
    background: var(--surface);
}

.search-parents,
.search-heading,
.search-excerpt {
    display: block;
    overflow-wrap: anywhere;
}

.search-parents {
    color: var(--ink-soft);
    font-size: 0.8125rem;
}

.search-heading {
    font-weight: 700;
}

.search-excerpt {
    margin-top: 0.15rem;
    color: var(--ink-soft);
    font-size: 0.9375rem;
}

mark {
    background: none;
    color: var(--link);
    font-weight: 700;
}

.search-heading mark {
    text-decoration: underline;
    text-underline-offset: 0.15em;
}

@media (pointer: coarse) {
    .search-close {
        width: 2.75rem;
        height: 2.75rem;
    }
}
</style>
