<template>
    <section class="flex items-start justify-between gap-4">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">
                {{ $t('settings.safariExtensionSettings.title') }}
            </h3>
            <p v-if="readError" class="text-danger mt-0.5 text-sm" role="alert">{{ readError }}</p>
            <p v-else-if="state" class="text-ink-soft mt-0.5 text-sm">{{ text }}</p>
            <p v-if="opening.error.value" class="text-danger mt-1 text-sm" role="alert">
                {{ opening.error.value }}
            </p>
        </div>
        <AppButton
            v-if="state?.kind === 'ready' || state?.kind === 'unsupported'"
            variant="text"
            size="small"
            class="shrink-0"
            :disabled="opening.busy.value || state.kind === 'unsupported'"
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

const text = computed(() => {
    const now = state.value
    if (now?.kind === 'ready') return t('settings.safariExtensionSettings.hint')
    if (now?.kind === 'moveToApplications') return t('settings.safariExtensionSettings.moveFirst')
    if (now?.kind === 'oldSafari')
        return t('settings.safariExtensionSettings.oldSafari', {
            needed: MIN_SAFARI,
            version: now.version,
        })
    return t('settings.safariExtensionSettings.unsupported')
})
</script>
