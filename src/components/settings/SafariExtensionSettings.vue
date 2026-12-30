<template>
    <p v-if="readError" class="text-danger text-sm" role="alert">{{ readError }}</p>
    <p v-else-if="state && state.kind !== 'ready'" class="text-ink-soft text-sm">
        {{ fixedText }}
    </p>
    <section v-else-if="state" class="flex items-start justify-between gap-4">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">
                {{ $t('settings.safariExtensionSettings.title') }}
            </h3>
            <p class="text-ink-soft mt-0.5 text-sm">
                {{ $t('settings.safariExtensionSettings.hint') }}
            </p>
            <p v-if="opening.error.value" class="text-danger mt-1 text-sm" role="alert">
                {{ opening.error.value }}
            </p>
        </div>
        <AppButton
            variant="text"
            size="small"
            class="shrink-0"
            :disabled="opening.busy.value"
            @click="opening.run(() => api.openSafariExtensionSettings())"
        >
            {{ $t('settings.safariExtensionSettings.open') }}
        </AppButton>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'

import { useBusy } from '../../composables/busy'
import { requestError, requestValue, useRequest } from '../../composables/request'
import { t } from '../../i18n'
import { MIN_SAFARI, type SafariExtensionState } from '../../shared/safariExtension'
import AppButton from '../ui/AppButton.vue'

const { api } = window

const read = useRequest<SafariExtensionState>()
const state = computed(() => requestValue(read.state.value))
const readError = computed(() => requestError(read.state.value))
onMounted(() => read.run(undefined, () => api.getSafariExtension()))

const opening = useBusy()

const fixedText = computed(() => {
    const now = state.value
    if (now?.kind === 'moveToApplications') return t('settings.safariExtensionSettings.moveFirst')
    if (now?.kind === 'oldSafari')
        return t('settings.safariExtensionSettings.oldSafari', {
            needed: MIN_SAFARI,
            version: now.version,
        })
    return t('settings.safariExtensionSettings.unsupported')
})
</script>
