<template>
    <!-- Owns its group so "Reset all" can sit on the heading line, beside the title. -->
    <SettingsGroup id="shortcuts" :title="$t('settings.shortcutSettings.title')">
        <template #action>
            <AppButton
                variant="tonal"
                size="small"
                :disabled="!hasOverrides || busy"
                @click="resetAll"
            >
                {{ $t('settings.shortcutSettings.resetAll') }}
            </AppButton>
        </template>

        <div class="flex flex-col gap-3">
            <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>

            <div v-for="group in groups" :key="group.scope" class="flex flex-col gap-1">
                <h3 class="text-ink-soft text-xs font-semibold tracking-wide uppercase">
                    {{ group.label }}
                </h3>
                <ul class="m-0 flex list-none flex-col gap-1 p-0">
                    <li
                        v-for="action in group.actions"
                        :key="action.id"
                        class="border-line flex items-center gap-3 rounded-lg border-[1px] border-solid px-3 py-1.5"
                    >
                        <span class="min-w-0 flex-1 truncate text-sm">{{ action.label }}</span>
                        <kbd v-if="bindings[action.id]" class="tw-kbd">
                            {{ formatBinding(bindings[action.id]!) }}
                        </kbd>
                        <span v-else class="text-ink-faint text-sm">
                            {{ $t('settings.shortcutSettings.unassigned') }}
                        </span>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="map(action)"
                        >
                            {{ $t('settings.shortcutSettings.map') }}
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="!(action.id in overrides) || busy"
                            @click="set(action.id, null)"
                        >
                            {{ $t('settings.shortcutSettings.reset') }}
                        </AppButton>
                    </li>
                    <!-- Not an action in the registry: packaged builds leave the key free. -->
                    <li
                        v-if="group.scope === 'global' && isDevBuild"
                        class="border-line flex items-center gap-3 rounded-lg border-[1px] border-dashed px-3 py-1.5"
                    >
                        <span class="min-w-0 flex-1 truncate text-sm">
                            {{ $t('settings.shortcutSettings.devTools') }}
                        </span>
                        <kbd class="tw-kbd">{{ formatBinding(DEV_TOOLS_BINDING) }}</kbd>
                        <span class="text-ink-faint text-sm">
                            {{ $t('settings.shortcutSettings.reservedInDev') }}
                        </span>
                    </li>
                    <!-- Monaco's own key (sc-664), listed so nobody maps over it unaware. -->
                    <li
                        v-if="group.scope === 'resumes'"
                        class="border-line flex items-center gap-3 rounded-lg border-[1px] border-dashed px-3 py-1.5"
                    >
                        <span class="min-w-0 flex-1 truncate text-sm">
                            {{ $t('settings.shortcutSettings.tabFocus') }}
                        </span>
                        <kbd class="tw-kbd">{{ formatBinding(tabFocusBinding(IS_MAC)) }}</kbd>
                        <span class="text-ink-faint text-sm">
                            {{ $t('settings.shortcutSettings.fixed') }}
                        </span>
                    </li>
                </ul>
            </div>
        </div>

        <ShortcutMapDialog ref="dialog" />
    </SettingsGroup>
</template>

<script setup lang="ts">
// Lists every shortcut action with its binding. Map opens the capture dialog;
// saving there unbinds whatever the new key took.
import { computed, ref, useTemplateRef } from 'vue'
import SettingsGroup from './SettingsGroup.vue'
import ShortcutMapDialog from './ShortcutMapDialog.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatBinding, IS_MAC } from '../../composables/shortcuts'
import {
    DEV_TOOLS_BINDING,
    SHORTCUT_ACTIONS,
    SHORTCUT_SCOPE_LABELS,
    tabFocusBinding,
    type ShortcutAction,
    type ShortcutScope,
} from '../../shared/shortcuts'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import AppButton from '../ui/AppButton.vue'

const isDevBuild = import.meta.env.DEV
const deviceStore = useDeviceSettingsStore()
const dialog = useTemplateRef<InstanceType<typeof ShortcutMapDialog>>('dialog')

const overrides = computed(() => deviceStore.settings?.keyboardShortcuts ?? {})
const bindings = computed(() => deviceStore.shortcutBindings)
const hasOverrides = computed(() => Object.keys(overrides.value).length > 0)

const groups = computed(() =>
    (Object.keys(SHORTCUT_SCOPE_LABELS) as ShortcutScope[])
        .map((scope) => ({
            scope,
            label: SHORTCUT_SCOPE_LABELS[scope],
            actions: SHORTCUT_ACTIONS.filter((a) => a.scope === scope),
        }))
        .filter((g) => g.actions.length),
)

const busy = ref(false)
const error = ref<string | null>(null)

async function run(write: () => Promise<unknown>) {
    busy.value = true
    error.value = null
    try {
        await write()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

function set(actionId: string, binding: string | null) {
    return run(() => deviceStore.setShortcut(actionId, binding))
}

function resetAll() {
    return run(() => deviceStore.resetShortcuts())
}

async function map(action: ShortcutAction) {
    const binding = await dialog.value?.ask(action)
    if (binding) await set(action.id, binding)
}
</script>
