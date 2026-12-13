<template>
    <p class="text-ink-soft flex items-center gap-1.5 text-sm">
        {{ text }}
        <IconCheck v-if="state === 'saved'" class="h-3 w-3" aria-hidden="true" />
        <!-- Only "Saved" is announced, so "Saving…" doesn't chatter. -->
        <span role="status" aria-live="polite" class="sr-only">
            {{ state === 'saved' ? text : '' }}
        </span>
    </p>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import IconCheck from '../../assets/icons/check.svg?component'
import { useSaveStatusStore, type SaveState } from '../../store/saveStatus'
import { t, type MessageKey } from '../../i18n'

// Nothing at rest: the status only matters while a save is happening or just finished.
const TEXT = {
    idle: null,
    saving: 'common.saving',
    saved: 'settings.settingsSaveStatus.saved',
} as const satisfies Record<SaveState, MessageKey | null>

const { state } = storeToRefs(useSaveStatusStore())
const text = computed(() => {
    const key = TEXT[state.value]
    return key ? t(key) : ''
})
</script>
