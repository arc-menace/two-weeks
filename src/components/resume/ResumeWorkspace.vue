<template>
    <!-- Same insets as the sidebar, so the cards line up with it. -->
    <div
        ref="root"
        class="flex h-full min-h-0 w-full overflow-x-clip px-page-gap pt-page-top pb-page-gap"
        :class="{ 'flex-col': panelOnly }"
        data-tour="documents-page"
    >
        <!-- The page has no visible title; this one is for heading navigation, like Home's. -->
        <h1 class="sr-only">{{ $t('resume.resumeWorkspace.heading') }}</h1>
        <aside
            ref="panel"
            class="bg-card rounded-card shadow-card flex min-h-0 flex-col overflow-hidden"
            :class="[
                listOnly ? 'min-w-0 flex-1' : collapsed ? 'w-10 flex-none' : 'flex-none',
                { 'me-page-gap': collapsed || (listOnly && !panelOnly) },
            ]"
            :style="listOnly || collapsed ? undefined : { width: `${navWidth}px` }"
            :aria-label="$t('resume.resumeWorkspace.documents')"
        >
            <!-- The navigator scrolls its own list, so its tabs stay. Hidden, not removed, when
                 collapsed, so its search and scroll do too. -->
            <div
                v-show="!railed"
                ref="contents"
                class="flex min-h-0 flex-1 flex-col px-3 pt-1 pb-3"
                :style="slideStyle"
            >
                <slot name="navigator" />
            </div>
            <!-- Collapsed, the whole rail is the button. -->
            <button
                v-if="canCollapse"
                ref="toggleButton"
                type="button"
                class="text-ink-faint hover:text-ink hover:bg-paper focus-visible:outline-brand-600 flex cursor-pointer items-center border-none bg-transparent -outline-offset-2 transition-colors"
                :class="
                    railed
                        ? 'min-h-0 flex-1 flex-col justify-between py-3'
                        : 'border-line h-8 flex-none gap-3 border-0 border-t-[1px] border-solid px-4'
                "
                :style="slideStyle"
                :aria-label="toggleLabel"
                :title="railed ? toggleLabel : undefined"
                :aria-expanded="!collapsed"
                @click="toggle"
            >
                <IconFileLines v-if="railed" class="h-[18px] w-[18px]" aria-hidden="true" />
                <IconChevronDown
                    class="h-3 w-3 flex-none"
                    :class="railed ? '-rotate-90' : 'rotate-90'"
                    aria-hidden="true"
                />
                <span v-if="!railed" class="text-xs whitespace-nowrap">{{
                    $t('resume.resumeWorkspace.collapse')
                }}</span>
            </button>
        </aside>
        <ResizeHandle
            v-if="!collapsed && !listOnly"
            v-model="navWidth"
            :label="$t('resume.resumeWorkspace.resize')"
            grows="right"
            :min="NAV_MIN_WIDTH"
            :max="navMax"
            :default-size="NAV_DEFAULT_WIDTH"
            class="w-page-gap"
        />

        <!-- No card of its own: the tabs draw theirs, like the applications page. A div, since
             AppLayout's <main> already holds the page. With the panel alone, its notices go above it.
             Sliding, it runs off the window's end rather than being squeezed. -->
        <div
            class="flex flex-col"
            :class="[
                panelOnly ? 'order-first flex-none' : 'min-h-0 flex-1',
                slideWidth === null ? 'min-w-0' : 'pointer-events-none',
            ]"
            :style="slideWidth === null ? undefined : { minWidth: `${MIN_CONTENT_WIDTH}px` }"
        >
            <div
                v-if="missingTools.length"
                role="alert"
                class="bg-card rounded-card shadow-card mb-page-gap flex items-start gap-3 px-4 py-3 text-sm"
            >
                <IconTriangleExclamation
                    class="text-danger mt-0.5 h-4 w-4 flex-none"
                    aria-hidden="true"
                />
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                    <p class="m-0 font-medium">
                        {{ $t('resume.resumeWorkspace.cantRender') }}
                    </p>
                    <p
                        v-for="tool in missingTools"
                        :key="tool.name"
                        class="text-ink-soft m-0 break-words"
                    >
                        {{
                            $t('resume.resumeWorkspace.toolCantRun', {
                                tool: tool.name,
                                error: tool.error,
                            })
                        }}
                    </p>
                </div>
                <AppButton
                    variant="tonal"
                    size="small"
                    :loading="checking"
                    @click="emit('recheck')"
                >
                    {{ $t('resume.resumeWorkspace.checkAgain') }}
                </AppButton>
            </div>
            <slot name="notices" />
            <!-- Hidden, not removed, so its editors keep their state. -->
            <div v-show="!panelOnly" class="flex min-h-0 flex-1 flex-col">
                <slot />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// The resume page's frame: a resizable documents panel and the
// document area. The navigator (sc-255) and the tabs fill them.
import { computed, toRef, useTemplateRef } from 'vue'
import { MIN_CONTENT_WIDTH, useCollapsibleList } from '../../composables/collapsibleList'
import {
    NAV_DEFAULT_WIDTH,
    NAV_MAX_WIDTH,
    NAV_MIN_WIDTH,
    useResumeLayout,
} from '../../composables/resumeLayout'
import { t } from '../../i18n'
import { RENDER_TOOLS, type RenderToolsStatus } from '../../shared/render'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconFileLines from '../../assets/icons/file-lines.svg?component'
import IconTriangleExclamation from '../../assets/icons/triangle-exclamation.svg?component'
import AppButton from '../ui/AppButton.vue'
import ResizeHandle from '../ui/ResizeHandle.vue'

const props = defineProps<{
    tools: RenderToolsStatus | null
    checking?: boolean
    /** Something is open in the document area, or about to be. */
    documentOpen?: boolean
}>()
const emit = defineEmits<{ recheck: [] }>()

const layout = useResumeLayout()

const root = useTemplateRef<HTMLElement>('root')
const panel = useTemplateRef<HTMLElement>('panel')
const contents = useTemplateRef<HTMLElement>('contents')
const toggleButton = useTemplateRef<HTMLElement>('toggleButton')

/** The page's side insets and the gap beside the panel, 8px each. */
const GAPS = 24
const {
    width,
    canCollapse,
    collapsed,
    listOnly,
    railed,
    slideWidth,
    toggle,
    showContent: showDocument,
} = useCollapsibleList({
    row: root,
    list: panel,
    contents,
    // By the panel's default width, not the user's, or widening it would collapse it mid-drag.
    narrowBelow: () => GAPS + NAV_DEFAULT_WIDTH + MIN_CONTENT_WIDTH,
    collapsedWhenWide: toRef(layout, 'navCollapsed'),
    canCollapse: () => !!props.documentOpen,
    keepFocus: () => () => toggleButton.value?.focus(),
})
/** The document area is out of the way, which waits for the slide to end. */
const panelOnly = computed(() => listOnly.value && slideWidth.value === null)
const slideStyle = computed(() =>
    slideWidth.value === null ? undefined : { width: `${slideWidth.value}px` },
)
const toggleLabel = computed(() =>
    collapsed.value
        ? t('resume.resumeWorkspace.expandPanel')
        : t('resume.resumeWorkspace.collapsePanel'),
)

/** A panel saved wide gives way in a smaller window, and gets its width back in a larger one. */
const navMax = computed(() => Math.min(NAV_MAX_WIDTH, width.value - GAPS - MIN_CONTENT_WIDTH))
const navWidth = computed({
    get: () => Math.min(layout.navWidth, navMax.value),
    set: (value) => (layout.navWidth = value),
})

// For the page, when a document was picked in the panel.
defineExpose({ showDocument })

const missingTools = computed(() =>
    props.tools
        ? RENDER_TOOLS.flatMap((name) => {
              const status = props.tools![name]
              return status.ok ? [] : [{ name, error: status.error }]
          })
        : [],
)
</script>
