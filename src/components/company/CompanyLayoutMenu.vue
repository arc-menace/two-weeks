<template>
    <AppButton
        variant="text"
        icon
        density="comfortable"
        class="shrink-0"
        :aria-label="buttonLabel"
        :title="buttonLabel"
        aria-haspopup="menu"
        :popovertarget="menuId"
        :style="{ anchorName: `--${menuId}` }"
    >
        <component :is="ICONS[layout]" class="h-4 w-4" aria-hidden="true" />
    </AppButton>
    <AnchoredPopover :id="menuId" ref="menu" :anchor="`--${menuId}`" align="right" class="w-48 p-1">
        <div role="menu" :aria-label="$t('company.layoutMenu.label')" class="flex flex-col">
            <button
                v-for="choice in COMPANY_LAYOUTS"
                :key="choice"
                type="button"
                role="menuitemradio"
                :aria-checked="layout === choice"
                class="text-ink hover:bg-surface flex w-full cursor-pointer items-center gap-2 rounded-md border-none bg-transparent px-2 py-1.5 text-start text-sm"
                @click="choose(choice)"
            >
                <component
                    :is="ICONS[choice]"
                    class="text-ink-soft h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                />
                {{ $t(LABELS[choice]) }}
                <IconCheck
                    v-if="layout === choice"
                    class="ms-auto h-3 w-3 shrink-0"
                    aria-hidden="true"
                />
            </button>
        </div>
    </AnchoredPopover>
</template>

<script setup lang="ts">
// Card size, or a list, for the companies page. One button, as the header row has no room for a third group.
import { computed, useId, useTemplateRef, type Component } from 'vue'

import IconCheck from '../../assets/icons/check.svg?component'
import IconList from '../../assets/icons/list.svg?component'
import IconLarge from '../../assets/icons/square.svg?component'
import IconMedium from '../../assets/icons/table-cells-large.svg?component'
import IconSmall from '../../assets/icons/table-cells.svg?component'
import { COMPANY_LAYOUTS, type CompanyLayout } from '../../composables/companyLayout'
import { t, type MessageKey } from '../../i18n'
import AnchoredPopover from '../ui/AnchoredPopover.vue'
import AppButton from '../ui/AppButton.vue'

const layout = defineModel<CompanyLayout>({ required: true })

const ICONS: Record<CompanyLayout, Component> = {
    small: IconSmall,
    medium: IconMedium,
    large: IconLarge,
    list: IconList,
}
const LABELS: Record<CompanyLayout, MessageKey> = {
    small: 'company.layoutMenu.small',
    medium: 'company.layoutMenu.medium',
    large: 'company.layoutMenu.large',
    list: 'company.layoutMenu.list',
}

const menuId = `company-layout-${useId()}`
const menu = useTemplateRef<InstanceType<typeof AnchoredPopover>>('menu')

const buttonLabel = computed(() =>
    t('company.layoutMenu.button', { layout: t(LABELS[layout.value]) }),
)

function choose(choice: CompanyLayout) {
    menu.value?.hide()
    layout.value = choice
}
</script>
