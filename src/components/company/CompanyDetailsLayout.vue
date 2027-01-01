<template>
    <!-- One DOM for both layouts, switched by container width, so crossing the breakpoint
         never remounts a column and loses its edits. -->
    <div class="@container flex min-h-0 flex-1 flex-col">
        <!-- Outside the scroll box, so the scrollbar only runs beside what it scrolls. Ruled off
             like the application details header; pe-bar-gap lines its end up with the columns'. -->
        <div class="flex-none pe-bar-gap">
            <div class="max-w-6xl border-0 border-b-[1px] border-solid border-line pb-3">
                <slot name="header" />

                <PageTabs v-model="tab" :tabs="tabs" class="mt-4 @min-[800px]:hidden" />
            </div>
        </div>

        <!-- -ms-1/ps-1 give a field's 4px focus halo room inside the scroller without moving the
             content; pe-bar-gap keeps the profile clear of an overlay scrollbar. -->
        <div class="-ms-1 min-h-0 flex-1 overflow-y-auto ps-1 pe-bar-gap">
            <!-- Capped inside the scroller, so the scrollbar stays at the window edge while the
                 details column stops stretching into a gap before the profile on wide screens. -->
            <div class="flex max-w-6xl items-start gap-8 pt-4">
                <div class="min-w-0 flex-1" :class="{ '@max-[800px]:hidden': tab === 'profile' }">
                    <slot name="details" />
                </div>
                <aside
                    class="min-w-0 flex-1 @min-[800px]:w-[clamp(320px,38%,480px)] @min-[800px]:flex-none"
                    :class="{ '@max-[800px]:hidden': tab === 'details' }"
                >
                    <slot name="profile" />
                </aside>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../../i18n'
import PageTabs from '../ui/PageTabs.vue'

// Per viewer and per visit: not worth a db column or localStorage.
const tabs = computed(() => [
    { value: 'details' as const, label: t('company.detailsLayout.details') },
    {
        value: 'profile' as const,
        label: t('company.detailsLayout.profile'),
        tour: 'company-profile-tab',
    },
])
const tab = ref<'details' | 'profile'>('details')
</script>
