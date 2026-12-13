<template>
    <div class="flex flex-none items-center gap-0.5">
        <button
            v-for="b in [
                {
                    label: $t('resume.navigatorHeader.collapseAll'),
                    icon: IconAnglesUp,
                    event: 'collapseAll' as const,
                },
                {
                    label: $t('resume.navigatorHeader.expandAll'),
                    icon: IconAnglesDown,
                    event: 'expandAll' as const,
                },
            ]"
            :key="b.event"
            type="button"
            :class="BUTTON"
            :aria-label="b.label"
            :title="b.label"
            @click="b.event === 'collapseAll' ? emit('collapseAll') : emit('expandAll')"
        >
            <component :is="b.icon" class="h-3 w-3" aria-hidden="true" />
        </button>
        <span class="flex-1"></span>
        <template v-if="sortable">
            <button
                type="button"
                :class="BUTTON"
                :aria-label="$t('resume.navigatorHeader.sort')"
                :title="$t('resume.navigatorHeader.sort')"
                @click="emit('sort', $event)"
            >
                <IconArrowDownWideShort class="h-3 w-3" aria-hidden="true" />
            </button>
            <button
                type="button"
                :class="[BUTTON, { 'text-brand-500': filtering }]"
                :aria-label="$t('resume.navigatorHeader.filter')"
                :title="
                    filtering
                        ? $t('resume.navigatorHeader.filterOn')
                        : $t('resume.navigatorHeader.filter')
                "
                @click="emit('filter', $event)"
            >
                <IconFilter class="h-3 w-3" aria-hidden="true" />
            </button>
        </template>
        <button
            type="button"
            :class="BUTTON"
            :aria-label="$t('resume.navigatorHeader.journal')"
            :title="$t('resume.navigatorHeader.journal')"
            @click="emit('journal')"
        >
            <IconBook class="h-3 w-3" aria-hidden="true" />
        </button>
        <button
            type="button"
            :class="BUTTON"
            :aria-label="$t('resume.navigatorHeader.restoreDeleted')"
            :title="$t('resume.navigatorHeader.restoreDeleted')"
            :disabled="disabled"
            @click="emit('restore')"
        >
            <IconClockRotateLeft class="h-3 w-3" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
// The strip under the Documents panel's tabs (sc-375): fold everything on the left,
// sort, filter, the work journal and restore on the right, icons only to keep it one short line.
import IconAnglesDown from '../../assets/icons/angles-down.svg?component'
import IconAnglesUp from '../../assets/icons/angles-up.svg?component'
import IconBook from '../../assets/icons/book.svg?component'
import IconArrowDownWideShort from '../../assets/icons/arrow-down-wide-short.svg?component'
import IconClockRotateLeft from '../../assets/icons/clock-rotate-left.svg?component'
import IconFilter from '../../assets/icons/filter.svg?component'

const BUTTON =
    'text-ink-faint hover:text-ink flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-transparent disabled:cursor-default disabled:opacity-40'

defineProps<{
    /** Sort and filter apply to the Documents tab only. */
    sortable: boolean
    /** A filter is hiding something, so the button says so. */
    filtering: boolean
    disabled?: boolean
}>()

const emit = defineEmits<{
    collapseAll: []
    expandAll: []
    sort: [event: MouseEvent]
    filter: [event: MouseEvent]
    restore: []
    journal: []
}>()
</script>
