<template>
    <div
        class="group hover:bg-paper flex items-center gap-1 rounded-md"
        :style="{ paddingInlineStart: indent(depth) }"
        :draggable="!disabled"
        @contextmenu="emit('menu', $event)"
        @dragstart="emit('dragstart', $event)"
        @dragend="emit('dragend', $event)"
    >
        <button
            type="button"
            data-focus-fallback
            class="text-ink flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 border-none bg-transparent px-1 py-1 text-start text-sm"
            :title="tooltip"
            :aria-expanded="expanded"
            @click="emit('toggle')"
        >
            <IconChevronRight
                class="text-ink-faint h-2.5 w-2.5 flex-none transition-transform"
                :class="{ 'rotate-90': expanded }"
                aria-hidden="true"
            />
            <CompanyLogo v-if="company" :company="company" :size="18" aria-hidden="true" />
            <span
                v-else
                class="bg-paper text-ink-faint flex h-[18px] w-[18px] flex-none items-center justify-center rounded"
                aria-hidden="true"
            >
                <IconBuilding class="h-2.5 w-2.5" />
            </span>
            <span class="min-w-0 flex-1 truncate">{{ title }}</span>
            <TimelineMarker
                v-if="status"
                :icon="status.icon"
                :color="status.color"
                complete
                class="tw-nav-status"
                role="img"
                :aria-label="status.status"
                :title="status.status"
            />
        </button>
        <button
            type="button"
            class="text-ink-faint hover:text-ink flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
            :aria-label="$t('resume.navigatorApplicationRow.actionsFor', { name: title })"
            :title="$t('resume.navigatorApplicationRow.actions')"
            :disabled="disabled"
            @click="emit('menu', $event)"
        >
            <IconEllipsisVertical class="h-3 w-3" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
// An application in the Documents panel's tree (sc-375): its logo, job title and
// status as a small circle; its documents and questions open under it.
import { computed } from 'vue'
import type { Company } from '../../models'
import { indent } from '../../composables/documentNavigator'
import { formatNumber, t } from '../../i18n'
import CompanyLogo from '../company/CompanyLogo.vue'
import TimelineMarker from '../application/TimelineMarker.vue'
import IconBuilding from '../../assets/icons/building.svg?component'
import IconChevronRight from '../../assets/icons/chevron-right.svg?component'
import IconEllipsisVertical from '../../assets/icons/ellipsis-vertical.svg?component'

const props = defineProps<{
    title: string
    company: Company | null
    documentCount: number
    status: { status: string; icon: string | null; color: string | null } | null
    expanded: boolean
    depth: number
    disabled?: boolean
}>()

const emit = defineEmits<{
    toggle: []
    menu: [event: MouseEvent]
    dragstart: [event: DragEvent]
    dragend: [event: DragEvent]
}>()

// The row has room for the title only, so the rest is in the tooltip.
const tooltip = computed(() => {
    const count = t(
        'resume.navigatorApplicationRow.documentCount',
        { count: formatNumber(props.documentCount) },
        props.documentCount,
    )
    const company = props.company?.name.trim() || t('resume.navigatorApplicationRow.unknownCompany')
    return [props.title, company, count].join(' · ')
})
</script>

<style scoped>
.tw-nav-status {
    --tw-marker-size: 1rem;
}
</style>
