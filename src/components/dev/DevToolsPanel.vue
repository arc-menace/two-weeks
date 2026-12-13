<template>
    <!-- A manual popover sits in the top layer, above every dialog and menu, without a modal's focus trap. -->
    <!-- open:flex, not flex: any display utility overrides the UA's display:none on a closed popover. -->
    <section
        ref="panel"
        popover="manual"
        :aria-label="$t('dev.toolsPanel.label')"
        class="tw-dev-tools bg-raised border-line shadow-card text-ink open:flex w-80 flex-col gap-3 rounded-xl border-[1px] border-solid p-3"
        @keydown.esc="onEscape"
    >
        <header class="flex items-center gap-2">
            <IconScrewdriverWrench class="text-brand-600 size-4 flex-none" aria-hidden="true" />
            <h2 class="text-sm font-semibold">{{ $t('dev.toolsPanel.heading') }}</h2>
            <code class="text-ink-faint min-w-0 flex-1 truncate text-xs" :title="route.fullPath">
                {{ route.fullPath }}
            </code>
            <kbd class="tw-kbd">{{ formatBinding(DEV_TOOLS_BINDING) }}</kbd>
            <button
                type="button"
                class="text-ink-faint hover:text-ink flex size-6 cursor-pointer items-center justify-center rounded-full border-none bg-transparent"
                :aria-label="$t('dev.toolsPanel.close')"
                @click="devToolsOpen = false"
            >
                <IconXmark class="size-3.5" aria-hidden="true" />
            </button>
        </header>

        <div class="flex max-h-[60vh] min-h-0 flex-col gap-3 overflow-y-auto">
            <p v-if="devSections.length === 0" class="text-ink-soft text-sm">
                {{ $t('dev.toolsPanel.empty') }}
            </p>
            <div v-for="section in devSections" :key="section.id" class="flex flex-col gap-2">
                <h3 class="text-ink-soft text-xs font-semibold tracking-wide uppercase">
                    {{ section.title }}
                </h3>
                <template v-for="(item, i) in section.items" :key="i">
                    <ToggleSwitch
                        v-if="item.kind === 'toggle'"
                        v-model="item.value.value"
                        :label="item.label"
                        label-side="start"
                        class="justify-between"
                    />
                    <SelectField
                        v-else-if="item.kind === 'choice'"
                        :id="`dev-option-${section.id}-${i}`"
                        v-model="item.value.value"
                        :label="item.label"
                        dense
                        :options="item.options.map((o) => ({ value: o, label: o }))"
                    />
                    <AppButton v-else variant="tonal" size="small" @click="void item.run()">
                        {{ item.label }}
                    </AppButton>
                </template>
            </div>

            <div class="flex flex-col gap-2">
                <h3 class="text-ink-soft text-xs font-semibold tracking-wide uppercase">
                    {{ $t('dev.toolsPanel.app') }}
                </h3>
                <ToggleSwitch
                    v-model="pretendNoAi"
                    :label="$t('dev.toolsPanel.pretendNoAi')"
                    label-side="start"
                    class="justify-between"
                />
                <ToggleSwitch
                    v-model="darkTheme"
                    :label="$t('dev.toolsPanel.darkTheme')"
                    label-side="start"
                    class="justify-between"
                />
                <DevUpdatePreview id="dev-panel-update-preview" />
            </div>

            <div class="flex flex-col gap-2">
                <h3 class="text-ink-soft text-xs font-semibold tracking-wide uppercase">
                    {{ $t('dev.toolsPanel.slowMachine') }}
                </h3>
                <DevThrottleOptions id-prefix="dev-panel-throttle" />
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
// Dev builds only (mounted from App.vue behind import.meta.env.DEV). Lists the
// options the open page registered with useDevOptions; Mod+D or the sidebar's
// wrench toggles it.
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import IconScrewdriverWrench from '../../assets/icons/screwdriver-wrench.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import DevThrottleOptions from './DevThrottleOptions.vue'
import DevUpdatePreview from './DevUpdatePreview.vue'
import SelectField from '../ui/SelectField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { devSections, devToolsOpen } from '../../composables/devTools'
import { usePretendNoAiProviders } from '../../composables/devFeatures'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { useEffectiveDark } from '../../composables/theme'
import { bindingFromEvent, formatBinding } from '../../composables/shortcuts'
import { DEV_TOOLS_BINDING } from '../../shared/shortcuts'
import AppButton from '../ui/AppButton.vue'

const route = useRoute()
const panel = useTemplateRef<HTMLElement>('panel')
const deviceStore = useDeviceSettingsStore()
const pretendNoAi = usePretendNoAiProviders(deviceStore)
const isDark = useEffectiveDark()
// Saves this machine's theme, same as onboarding's toggle, so a check in either theme survives a reload.
const darkTheme = computed({
    get: () => isDark.value,
    set: (dark: boolean) =>
        void deviceStore.updateDeviceSettings({ theme: dark ? 'dark' : 'light' }),
})

/** Where focus was when the panel opened, to hand it back on close. */
let returnFocus: HTMLElement | null = null

function sync(open: boolean) {
    const el = panel.value
    if (!el) return
    const shown = el.matches(':popover-open')
    if (open && !shown) {
        returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
        el.showPopover()
    } else if (!open && shown) {
        // Only when focus is inside: hiding drops it to body, but focus elsewhere is the user's.
        const hadFocus = el.contains(document.activeElement)
        el.hidePopover()
        if (hadFocus) returnFocus?.focus()
        returnFocus = null
    }
}

watch(devToolsOpen, sync)

// A select inside closes its own list first and marks the key handled.
function onEscape(event: KeyboardEvent) {
    if (event.defaultPrevented) return
    event.stopPropagation()
    devToolsOpen.value = false
}

// Capture phase, so the key reaches the panel before the page or Monaco claims it.
function onKeydown(event: KeyboardEvent) {
    if (event.isComposing || bindingFromEvent(event) !== DEV_TOOLS_BINDING) return
    // A modal makes everything outside it inert, the panel included, so leave the key to
    // the modal (Settings' key mapper reads it to say it's reserved).
    if (!devToolsOpen.value && document.querySelector('dialog:modal')) return
    event.preventDefault()
    event.stopPropagation()
    // Claimed but ignored, so holding the key doesn't flicker the panel or reach Monaco.
    if (event.repeat) return
    devToolsOpen.value = !devToolsOpen.value
}

onMounted(() => {
    // The sidebar button can open it before this lazy chunk lands.
    sync(devToolsOpen.value)
    window.addEventListener('keydown', onKeydown, { capture: true })
})
onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeydown, { capture: true })
    devToolsOpen.value = false
})
</script>

<style scoped>
/* Undo the UA popover's centring; bottom-left keeps it off the undo toast and page actions. */
.tw-dev-tools {
    position: fixed;
    inset: auto auto 1rem 1rem;
    margin: 0;
}
</style>
