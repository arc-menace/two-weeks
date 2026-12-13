<template>
    <div class="border-line rounded-xl border-[1px] border-solid p-4">
        <p class="text-ink m-0 text-sm font-semibold">
            {{ $t('ui.aiSignIn.notSignedIn', { provider: provider.label }) }}
        </p>

        <template v-if="state === 'idle'">
            <p class="text-ink-soft m-0 mt-1 text-sm">
                {{ $t('ui.aiSignIn.needsSignIn') }}
            </p>
            <p v-if="error" class="text-danger m-0 mt-2 text-sm" role="alert">{{ error }}</p>
            <AppButton class="mt-3" size="small" color="primary" @click="start">
                {{ $t('ui.aiSignIn.signIn') }}
            </AppButton>
        </template>

        <template v-else-if="state === 'starting'">
            <p class="text-ink-soft m-0 mt-1 text-sm">{{ $t('ui.aiSignIn.opening') }}</p>
            <AppButton class="mt-2" size="small" variant="text" @click="cancel">
                {{ $t('common.cancel') }}
            </AppButton>
        </template>

        <template v-else>
            <p class="text-ink-soft m-0 mt-1 text-sm">
                {{ $t('ui.aiSignIn.finishInBrowser') }}
                <a
                    v-if="url"
                    :href="url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-brand-600 no-underline hover:underline"
                >
                    {{ $t('ui.aiSignIn.openPage') }}
                </a>
            </p>
            <form v-if="takesCode" class="mt-3 flex items-start gap-2" @submit.prevent="sendCode">
                <TextField
                    :id="`ai-sign-in-code-${provider.id}`"
                    v-model="code"
                    :label="$t('ui.aiSignIn.codeLabel')"
                    class="min-w-0 flex-1"
                    :error="error ?? undefined"
                    :disabled="state === 'checking'"
                />
            </form>
            <div class="mt-2 flex gap-2">
                <AppButton
                    v-if="takesCode"
                    size="small"
                    color="primary"
                    :disabled="!code.trim()"
                    :loading="state === 'checking'"
                    @click="sendCode"
                >
                    {{ $t('ui.aiSignIn.submitCode') }}
                </AppButton>
                <AppButton size="small" variant="text" @click="cancel">
                    {{ $t('common.cancel') }}
                </AppButton>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
// Onboarding and Settings, for a provider that isn't signed in but can be from the app (sc-391).
import { onBeforeUnmount, ref } from 'vue'

import TextField from './TextField.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import type { AiProviderInfo } from '../../shared/ai'
import AppButton from './AppButton.vue'

const props = defineProps<{ provider: AiProviderInfo }>()
const emit = defineEmits<{ signedIn: [] }>()

const state = ref<'idle' | 'starting' | 'waiting' | 'checking'>('idle')
const url = ref<string | null>(null)
// False where the page's redirect always reaches the CLI, so it never shows a code (sc-741).
const takesCode = ref(true)
const code = ref('')
const error = ref<string | null>(null)
// Bumped by each start and cancel, so a finish from an older run can't change this one.
let run = 0

async function start() {
    const mine = ++run
    state.value = 'starting'
    error.value = null
    code.value = ''
    try {
        const started = await window.api.startAiSignIn(props.provider.id)
        if (mine !== run) return
        url.value = started.url
        takesCode.value = started.takesCode
        // Main's window-open handler sends it to the default browser.
        if (!started.opensPage && started.url) window.open(started.url, '_blank', 'noopener')
        state.value = 'waiting'
        await window.api.finishAiSignIn(props.provider.id)
        if (mine === run) emit('signedIn')
    } catch (err) {
        if (mine !== run) return
        state.value = 'idle'
        error.value = ipcErrorMessage(err)
    }
}

async function sendCode() {
    if (!code.value.trim() || state.value !== 'waiting') return
    state.value = 'checking'
    error.value = null
    try {
        await window.api.sendAiSignInCode(props.provider.id, code.value)
    } catch (err) {
        state.value = 'waiting'
        error.value = ipcErrorMessage(err)
    }
}

function cancel() {
    run++
    state.value = 'idle'
    error.value = null
    void window.api.cancelAiSignIn(props.provider.id)
}

// Leaving the page mid sign-in stops the CLI rather than leaving it waiting.
onBeforeUnmount(() => {
    if (state.value !== 'idle') cancel()
})
</script>
