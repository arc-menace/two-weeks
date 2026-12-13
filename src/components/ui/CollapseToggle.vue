<template>
    <button
        type="button"
        class="text-ink-soft hover:text-ink hover:bg-brand-50 flex h-7 w-7 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-colors"
        :aria-expanded="!collapsed"
        :aria-controls="controls"
        :aria-label="
            collapsed
                ? $t('ui.collapseToggle.expand', { label })
                : $t('ui.collapseToggle.collapse', { label })
        "
        @click="collapsed = !collapsed"
    >
        <IconChevronDown
            class="h-3 w-3 transition-transform"
            :class="collapsed ? '-rotate-90' : ''"
            aria-hidden="true"
        />
    </button>
</template>

<script setup lang="ts">
// The caret beside a collapsible header: points down when open, right when shut.
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'

defineProps<{ label: string; controls: string }>()

const collapsed = defineModel<boolean>({ required: true })
</script>
