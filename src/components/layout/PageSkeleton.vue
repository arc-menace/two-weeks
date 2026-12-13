<template>
    <!-- Each variant mirrors its page's outer layout and insets, so the real page
         lands where the placeholders were instead of jumping. Opaque, as it covers the page
         rendering under it (`lazyPage`). -->
    <div
        class="tw-skeleton-reveal bg-page h-full min-h-0 w-full overflow-hidden"
        :style="reveal"
        role="status"
        aria-busy="true"
        :aria-label="$t('layout.pageSkeleton.loading')"
        data-testid="page-skeleton"
    >
        <div v-if="variant === 'list'" class="flex h-full flex-col ps-page-gap">
            <div class="mt-page-top me-page-gap flex h-9 shrink-0 items-center gap-3">
                <div class="tw-skeleton h-9 w-[360px]"></div>
                <div class="tw-skeleton ms-auto h-7 w-24"></div>
            </div>
            <div class="flex min-h-0 flex-1 gap-page-gap">
                <div class="flex w-[400px] shrink-0 flex-col gap-4 pt-page-gap pe-bar-gap">
                    <div
                        v-for="i in 5"
                        :key="i"
                        class="bg-card rounded-card shadow-card flex flex-col gap-3 p-4"
                    >
                        <div class="flex items-center gap-3">
                            <div class="tw-skeleton h-9 w-9 flex-none"></div>
                            <div class="flex flex-1 flex-col gap-2">
                                <div class="tw-skeleton h-3.5 w-3/5"></div>
                                <div class="tw-skeleton h-3 w-2/5"></div>
                            </div>
                        </div>
                        <div class="tw-skeleton h-3 w-1/3"></div>
                    </div>
                </div>
                <div class="min-w-0 flex-1 pt-page-gap pe-page-gap pb-page-gap">
                    <div class="bg-card rounded-card shadow-card flex h-full flex-col gap-4 p-6">
                        <div class="tw-skeleton h-5 w-1/3"></div>
                        <div class="tw-skeleton h-3.5 w-1/4"></div>
                        <div class="tw-skeleton mt-4 h-32 w-full"></div>
                        <div class="tw-skeleton h-3.5 w-2/3"></div>
                        <div class="tw-skeleton h-3.5 w-1/2"></div>
                    </div>
                </div>
            </div>
        </div>

        <div v-else-if="variant === 'grid'" class="flex h-full flex-col p-page-gap">
            <div class="mb-4 flex h-9 items-center gap-3">
                <div class="tw-skeleton me-auto h-6 w-32"></div>
                <div class="tw-skeleton h-9 w-56"></div>
                <div class="tw-skeleton h-7 w-28"></div>
            </div>
            <div class="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4 pe-bar-gap">
                <div
                    v-for="i in 8"
                    :key="i"
                    class="bg-card rounded-card shadow-card flex flex-col items-center gap-3 p-4"
                >
                    <div class="tw-skeleton h-12 w-12"></div>
                    <div class="tw-skeleton h-3.5 w-2/3"></div>
                    <div class="tw-skeleton h-3 w-1/2"></div>
                </div>
            </div>
        </div>

        <!-- Journal, Settings and a company's page: a centered column of sections. -->
        <div v-else-if="variant === 'column'" class="h-full py-page-gap pe-page-gap">
            <div class="mx-auto flex max-w-4xl flex-col gap-8 px-page-gap">
                <div class="flex flex-col gap-2">
                    <div class="tw-skeleton h-6 w-40"></div>
                    <div class="tw-skeleton h-3.5 w-96 max-w-full"></div>
                </div>
                <div v-for="i in 3" :key="i" class="flex flex-col gap-3">
                    <div class="tw-skeleton h-5 w-48"></div>
                    <div class="bg-card rounded-card shadow-card flex flex-col gap-3 p-5">
                        <div class="tw-skeleton h-3.5 w-1/2"></div>
                        <div class="tw-skeleton h-3.5 w-5/6"></div>
                        <div class="tw-skeleton h-3.5 w-2/3"></div>
                    </div>
                </div>
            </div>
        </div>

        <div v-else class="flex h-full px-page-gap pt-page-top pb-page-gap">
            <div
                class="bg-card rounded-card shadow-card flex flex-none flex-col gap-3 p-4"
                :style="{ width: `${navWidth}px` }"
            >
                <div
                    v-for="i in 7"
                    :key="i"
                    class="tw-skeleton h-3.5"
                    :class="ROW_WIDTHS[i % 3]"
                ></div>
            </div>
            <div class="w-page-gap flex-none"></div>
            <!-- Hidden from assistive tech: the editor's own Loading status would nest in this one. -->
            <div class="min-w-0 flex-1" aria-hidden="true">
                <EditorSkeleton :reveal="false" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import EditorSkeleton from './EditorSkeleton.vue'
import { useResumeLayout } from '../../composables/resumeLayout'
import { useSkeletonReveal } from '../../composables/skeletonReveal'

// The user's saved width, so the real navigator doesn't land at a different size.
const { navWidth } = useResumeLayout() // Read once: the skeleton is gone before it could change.

defineProps<{
    /** list: Applications. grid: Companies. column: Journal, Settings, a company.
     *  workspace: Resumes. */
    variant: 'list' | 'grid' | 'column' | 'workspace'
}>()

// Uneven widths, so the rows read as names rather than a block.
const ROW_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3']

const reveal = useSkeletonReveal()
</script>
