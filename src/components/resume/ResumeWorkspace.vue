<template>
    <!-- Same insets as the sidebar, so the cards line up with it. -->
    <div
        class="flex h-full min-h-0 w-full px-page-gap pt-page-top pb-page-gap"
        data-tour="documents-page"
    >
        <!-- The page has no visible title; this one is for heading navigation, like Home's. -->
        <h1 class="sr-only">{{ $t('resume.resumeWorkspace.heading') }}</h1>
        <aside
            class="bg-card rounded-card shadow-card flex min-h-0 flex-none flex-col overflow-hidden"
            :style="{ width: `${layout.navWidth}px` }"
            :aria-label="$t('resume.resumeWorkspace.documents')"
        >
            <!-- The navigator scrolls its own list, so its tabs stay. -->
            <div class="flex min-h-0 flex-1 flex-col px-3 pt-1 pb-3">
                <slot name="navigator" />
            </div>
        </aside>
        <ResizeHandle
            v-model="layout.navWidth"
            :label="$t('resume.resumeWorkspace.resize')"
            grows="right"
            :min="NAV_MIN_WIDTH"
            :max="NAV_MAX_WIDTH"
            :default-size="NAV_DEFAULT_WIDTH"
            class="w-page-gap"
        />

        <!-- No card of its own: the tabs draw theirs, like the applications page. A div, since
             AppLayout's <main> already holds the page. -->
        <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-page-gap">
            <div
                v-if="missingTools.length"
                role="alert"
                class="bg-card rounded-card shadow-card flex items-start gap-3 px-4 py-3 text-sm"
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
                <AppButton variant="text" size="small" :loading="checking" @click="emit('recheck')">
                    {{ $t('resume.resumeWorkspace.checkAgain') }}
                </AppButton>
            </div>
            <div class="flex min-h-0 flex-1 flex-col">
                <slot />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// The resume page's frame: a resizable documents panel and the
// document area. The navigator (sc-255) and the tabs fill them.
import { computed } from 'vue'
import {
    NAV_DEFAULT_WIDTH,
    NAV_MAX_WIDTH,
    NAV_MIN_WIDTH,
    useResumeLayout,
} from '../../composables/resumeLayout'
import { RENDER_TOOLS, type RenderToolsStatus } from '../../shared/render'
import IconTriangleExclamation from '../../assets/icons/triangle-exclamation.svg?component'
import AppButton from '../ui/AppButton.vue'
import ResizeHandle from '../ui/ResizeHandle.vue'

const props = defineProps<{ tools: RenderToolsStatus | null; checking?: boolean }>()
const emit = defineEmits<{ recheck: [] }>()

const layout = useResumeLayout()

const missingTools = computed(() =>
    props.tools
        ? RENDER_TOOLS.flatMap((name) => {
              const status = props.tools![name]
              return status.ok ? [] : [{ name, error: status.error }]
          })
        : [],
)
</script>
