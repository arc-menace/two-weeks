<template>
    <!-- A container, so the formatting buttons fold behind "Text options" by the pane's width, not the window's. -->
    <div
        class="border-line @container flex-none border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
    >
        <div class="flex min-h-8 flex-wrap items-center gap-x-3">
            <button
                type="button"
                :aria-expanded="textOpen"
                :aria-controls="toolbarId"
                :class="TOOL_CLASS"
                class="gap-1 px-2 @min-[600px]:hidden"
                @click="textOpen = !textOpen"
            >
                {{ $t('resume.documentHeader.textOptions') }}
                <IconChevronDown
                    class="h-2.5 w-2.5 transition-transform"
                    :class="textOpen && 'rotate-180'"
                    aria-hidden="true"
                />
            </button>
            <!-- Below the row when narrow, growing down from it (grid rows 0fr to 1fr) so the row
                 above stays put; hidden while shut so Tab skips it. Inline when wide. -->
            <div
                class="order-1 grid basis-full transition-[grid-template-rows,visibility] duration-200 ease-out @min-[600px]:visible @min-[600px]:order-none @min-[600px]:basis-auto @min-[600px]:grid-rows-[1fr]"
                :class="textOpen ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'"
            >
                <div
                    :id="toolbarId"
                    class="flex min-h-0 flex-wrap items-center gap-0.5 overflow-hidden pt-1 @min-[600px]:overflow-visible @min-[600px]:pt-0"
                    role="toolbar"
                    :aria-label="$t('resume.documentHeader.formatting')"
                >
                    <button
                        v-for="button in BUTTONS"
                        :key="button.format.label"
                        type="button"
                        :title="
                            button.shortcut
                                ? withKey(button.format.label, button.shortcut)
                                : button.format.label
                        "
                        :aria-label="button.format.label"
                        :class="TOOL_CLASS"
                        @click="emit('format', button.format)"
                    >
                        <span :class="button.class">{{ $t(button.glyph) }}</span>
                        <component :is="button.script" v-if="button.script">2</component>
                    </button>
                    <button
                        type="button"
                        :title="withKey($t('resume.documentHeader.link'), 'documents.link')"
                        :aria-label="$t('resume.documentHeader.link')"
                        :class="TOOL_CLASS"
                        @click="emit('link')"
                    >
                        <IconLink class="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        :title="heading.label"
                        :aria-label="heading.label"
                        :class="TOOL_CLASS"
                        @click="emit('lines', heading)"
                    >
                        <span class="font-bold">{{
                            $t('resume.documentHeader.glyphs.heading')
                        }}</span>
                    </button>
                    <button
                        type="button"
                        :title="bulletList.label"
                        :aria-label="bulletList.label"
                        :class="TOOL_CLASS"
                        @click="emit('lines', bulletList)"
                    >
                        <IconListUl class="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        :popovertarget="menuId"
                        :style="{ anchorName: `--${menuId}` }"
                        :class="TOOL_CLASS"
                        class="gap-1 px-2"
                        @click="kind = props.readKind()"
                    >
                        {{ $t('resume.documentHeader.insert') }}
                        <IconChevronDown class="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                    <AnchoredPopover
                        :id="menuId"
                        ref="menu"
                        :anchor="`--${menuId}`"
                        class="w-56 p-1"
                        :aria-label="$t('resume.documentHeader.insert')"
                    >
                        <ul class="m-0 flex list-none flex-col p-0">
                            <li v-for="snippet in snippetsFor(kind)" :key="snippet.id">
                                <button
                                    type="button"
                                    :class="MENU_ITEM_CLASS"
                                    @click="insert(snippet)"
                                >
                                    {{ snippet.label }}
                                </button>
                            </li>
                            <li class="border-line mt-1 border-0 border-t-[1px] border-solid pt-1">
                                <button
                                    type="button"
                                    :class="MENU_ITEM_CLASS"
                                    :disabled="!hasDetails"
                                    :title="
                                        hasDetails
                                            ? $t('resume.documentHeader.insertDetailsHint')
                                            : $t('resume.documentHeader.insertDetailsNeedsProfile')
                                    "
                                    @click="insertDetails"
                                >
                                    {{ $t('resume.documentHeader.insertDetails') }}
                                </button>
                            </li>
                        </ul>
                    </AnchoredPopover>
                </div>
            </div>
            <!-- min-h-8 holds the row's height whether or not the toolbar is open below it. -->
            <div class="flex min-h-8 min-w-0 flex-1 items-center justify-end gap-2">
                <slot name="status" />
                <button
                    v-if="chatOpen !== undefined"
                    type="button"
                    data-tour="document-ai-chat"
                    :title="$t('resume.documentHeader.aiChat')"
                    :aria-label="$t('resume.documentHeader.aiChat')"
                    :aria-pressed="chatOpen"
                    class="text-ai-text flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 transition-colors"
                    :class="chatOpen ? 'bg-ai-100' : 'hover:bg-ai-50 bg-transparent'"
                    @click="emit('toggleChat')"
                >
                    <IconSparkles class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                    v-if="hasListing"
                    type="button"
                    :title="$t('resume.documentHeader.jobDescription')"
                    :aria-label="$t('resume.documentHeader.jobDescription')"
                    class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                    @click="emit('openListing')"
                >
                    <IconBriefcase class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    :title="$t('resume.documentHeader.versionHistory')"
                    :aria-label="$t('resume.documentHeader.versionHistory')"
                    class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                    @click="emit('openHistory')"
                >
                    <IconClock class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    :title="$t('resume.documentHeader.editStyle')"
                    :aria-label="$t('resume.documentHeader.editStyle')"
                    class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                    @click="emit('openStyle')"
                >
                    <IconPalette class="h-3 w-3" aria-hidden="true" />
                </button>
                <button
                    type="button"
                    :title="$t('resume.documentHeader.openPdf')"
                    :aria-label="$t('resume.documentHeader.openPdf')"
                    class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                    @click="emit('openPdf')"
                >
                    <IconOpenInTab class="h-3 w-3" aria-hidden="true" />
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// The header over a markdown tab: formatting (folded behind "Text options" on a narrow pane), the
// Insert menu, the AI chat's switch (sc-292), and the PDF, the version history, the style (sc-318) or the
// linked application's job description in a tab of its own.
import { ref, useId, useTemplateRef } from 'vue'
import IconBriefcase from '../../assets/icons/briefcase.svg?component'
import IconOpenInTab from '../../assets/icons/arrow-up-right-from-square.svg?component'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconClock from '../../assets/icons/clock.svg?component'
import IconPalette from '../../assets/icons/palette.svg?component'
import IconListUl from '../../assets/icons/list-ul.svg?component'
import IconLink from '../../assets/icons/link.svg?component'
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import {
    LINE_FORMATS,
    MARKDOWN_FORMATS,
    type LineFormat,
    type MarkdownFormat,
} from '../../composables/markdownFormat'
import { formatBinding } from '../../composables/shortcuts'
import { t, type MessageKey } from '../../i18n'
import type { DocumentKind } from '../../shared/documents'
import { snippetsFor, type ResumeSnippet } from '../../shared/resumeSnippets'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AnchoredPopover from '../ui/AnchoredPopover.vue'

const props = defineProps<{
    /** Read when the Insert menu opens, since the front matter can change any time. */
    readKind: () => DocumentKind
    hasDetails: boolean
    /** The document is linked to an application, so it has a job description to show. */
    hasListing?: boolean
    /** Whether the AI chat is open; left out when AI features are off, which hides its button. */
    chatOpen?: boolean
}>()
const emit = defineEmits<{
    format: [format: MarkdownFormat]
    lines: [format: LineFormat]
    link: []
    insert: [snippet: ResumeSnippet]
    insertDetails: []
    openPdf: []
    openListing: []
    openHistory: []
    openStyle: []
    toggleChat: []
}>()

const TOOL_CLASS =
    'text-ink-soft hover:text-ink hover:bg-paper flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent px-1 text-[13px] transition-colors'
const MENU_ITEM_CLASS =
    'text-ink hover:bg-surface w-full cursor-pointer rounded border-none bg-transparent px-2 py-1.5 text-start text-sm disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent'

const deviceStore = useDeviceSettingsStore()
const menuId = `insert-${useId()}`
const menu = useTemplateRef<InstanceType<typeof AnchoredPopover>>('menu')
const kind = ref<DocumentKind>('resume')
const toolbarId = `formatting-${useId()}`
const textOpen = ref(false)

/** "Bold (Ctrl+B)", or just the label when the action is unbound. */
function withKey(label: string, actionId: string) {
    const binding = deviceStore.shortcutBindings[actionId]
    return binding
        ? t('resume.documentHeader.withShortcut', { label, shortcut: formatBinding(binding) })
        : label
}

function insert(snippet: ResumeSnippet) {
    menu.value?.hide()
    emit('insert', snippet)
}

function insertDetails() {
    menu.value?.hide()
    emit('insertDetails')
}

const { bold, italic, underline, strikethrough, subscript, superscript, smallCaps } =
    MARKDOWN_FORMATS
const { heading, bulletList } = LINE_FORMATS

const BUTTONS: {
    format: MarkdownFormat
    /** A letter standing for the format, as word processors show it in the UI language. */
    glyph: MessageKey
    class?: string
    script?: 'sub' | 'sup'
    shortcut?: string
}[] = [
    {
        format: bold,
        glyph: 'resume.documentHeader.glyphs.bold',
        class: 'font-bold',
        shortcut: 'documents.bold',
    },
    {
        format: italic,
        glyph: 'resume.documentHeader.glyphs.italic',
        class: 'font-serif italic',
        shortcut: 'documents.italic',
    },
    { format: underline, glyph: 'resume.documentHeader.glyphs.underline', class: 'underline' },
    {
        format: strikethrough,
        glyph: 'resume.documentHeader.glyphs.strikethrough',
        class: 'line-through',
    },
    { format: subscript, glyph: 'resume.documentHeader.glyphs.variable', script: 'sub' },
    { format: superscript, glyph: 'resume.documentHeader.glyphs.variable', script: 'sup' },
    {
        format: smallCaps,
        glyph: 'resume.documentHeader.glyphs.smallCaps',
        class: '[font-variant:small-caps]',
    },
]
</script>
