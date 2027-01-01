<template>
    <section class="flex flex-col gap-3">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">{{ $t('settings.localAi.title') }}</h3>
            <p class="text-ink-soft mt-0.5 text-sm">{{ $t('settings.localAi.hint') }}</p>
        </div>
        <form class="flex flex-wrap items-start gap-2" @submit.prevent="showIfFailed(connect())">
            <TextField
                id="settings-local-ai-url"
                v-model="url"
                type="url"
                :aria-label="$t('settings.localAi.url')"
                :placeholder="DEFAULT_LOCAL_AI_URL"
                input-class="w-72"
                :error="urlError"
            />
            <!-- The input's height, so the button centers on it and stays there under an error. -->
            <div class="flex h-11 items-center">
                <AppButton type="submit" size="small" color="primary" :loading="connecting">
                    {{ $t('settings.localAi.connect') }}
                </AppButton>
            </div>
        </form>
        <p v-if="local" class="text-ink-faint m-0 text-xs">
            <template v-if="local.installed">
                {{
                    local.version
                        ? $t('settings.localAi.foundOllama', { version: local.version })
                        : $t('settings.localAi.foundServer')
                }}
            </template>
            <template v-else>
                {{ $t('settings.localAi.notFound', { url: savedUrl }) }}
                <a
                    :href="local.installUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-brand-600 no-underline hover:underline"
                >
                    {{ $t('settings.localAi.getOllama') }}
                </a>
            </template>
        </p>

        <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h4 class="text-sm font-semibold">{{ $t('settings.localAi.context') }}</h4>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{
                        otherServer
                            ? $t('settings.localAi.contextNotOllama')
                            : $t('settings.localAi.contextHint')
                    }}
                </p>
            </div>
            <div class="mt-1 flex flex-none flex-col items-end gap-2">
                <SelectField
                    id="settings-local-ai-context"
                    v-model="contextChoice"
                    :aria-label="$t('settings.localAi.context')"
                    :options="contextOptions"
                    :disabled="otherServer"
                    class="w-28"
                />
                <TextField
                    v-if="contextChoice === CUSTOM"
                    id="settings-local-ai-context-custom"
                    v-model="customK"
                    type="number"
                    :aria-label="$t('settings.localAi.customContext')"
                    :suffix="$t('settings.localAi.k')"
                    input-class="w-28"
                    :min="MIN_LOCAL_AI_CONTEXT_K"
                    :max="MAX_LOCAL_AI_CONTEXT_K"
                    :error="customError"
                    :disabled="otherServer"
                />
            </div>
        </div>
        <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h4 class="text-sm font-semibold">{{ $t('settings.localAi.stall') }}</h4>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.localAi.stallHint') }}
                </p>
            </div>
            <SelectField
                id="settings-local-ai-stall"
                v-model="stallMinutes"
                :aria-label="$t('settings.localAi.stall')"
                :options="stallOptions"
                class="mt-1 w-28 flex-none"
            />
        </div>
        <p class="text-ink-faint m-0 text-xs">{{ $t('settings.localAi.smallModels') }}</p>
    </section>
</template>

<script setup lang="ts">
// The local model server's settings (sc-121), shown while it is the picked provider whether or not
// one answers yet, since a server on another port is only found once the url is changed here.
import { computed, ref, watch } from 'vue'

import AppButton from '../ui/AppButton.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import { formatNumber, t } from '../../i18n'
import { CLEARED_AI_MODELS } from '../../shared/aiTaskSettings'
import { showIfFailed } from '../../composables/failureNotice'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import {
    DEFAULT_LOCAL_AI_CONTEXT,
    DEFAULT_LOCAL_AI_URL,
    LOCAL_AI_CONTEXT_SIZES,
    LOCAL_AI_CONTEXT_UNIT,
    LOCAL_AI_PROVIDER,
    MAX_LOCAL_AI_CONTEXT_K,
    MAX_LOCAL_AI_STALL_MINUTES,
    MIN_LOCAL_AI_CONTEXT_K,
    MIN_LOCAL_AI_STALL_MINUTES,
    isLocalAiContextSize,
    isLocalAiStallMinutes,
    isLoopbackUrl,
} from '../../shared/localAi'

const STALL_CHOICES = [MIN_LOCAL_AI_STALL_MINUTES, 2, 3, 5, 10, 15, 20, MAX_LOCAL_AI_STALL_MINUTES]

const emit = defineEmits<{ changed: [] }>()
const deviceStore = useDeviceSettingsStore()

const url = ref<string | number | null>(deviceStore.settings?.localAiUrl ?? '')
watch(
    () => deviceStore.settings?.localAiUrl,
    (saved) => (url.value = saved ?? ''),
)
const typed = computed(() => String(url.value ?? '').trim())
const urlError = computed(() =>
    typed.value && !isLoopbackUrl(typed.value)
        ? t('errors.data.userHandler.localAiUrlNotLocal', { url: DEFAULT_LOCAL_AI_URL })
        : undefined,
)

const local = computed(() => deviceStore.aiProviders.find((p) => p.id === LOCAL_AI_PROVIDER))
// Only Ollama takes a context per request; another server sets it when it loads the model.
const otherServer = computed(() => !!local.value?.installed && !local.value.version)
const savedUrl = computed(() => deviceStore.settings?.localAiUrl ?? DEFAULT_LOCAL_AI_URL)
const connecting = ref(false)

async function connect() {
    if (urlError.value) return
    const localAiUrl = typed.value || null
    connecting.value = true
    try {
        if (localAiUrl !== (deviceStore.settings?.localAiUrl ?? null)) {
            // Another server has other models, so the local model choices go back to its defaults.
            await deviceStore.updateDeviceSettings({ localAiUrl, ...CLEARED_AI_MODELS })
        }
        emit('changed')
    } finally {
        connecting.value = false
    }
}

const CUSTOM = 'custom'
const savedContext = computed(() => deviceStore.settings?.localAiContextTokens ?? null)
const isPreset = (n: number | null) => LOCAL_AI_CONTEXT_SIZES.some((size) => size === n)

const contextOptions = computed(() => [
    ...LOCAL_AI_CONTEXT_SIZES.map((n) => ({
        value: String(n),
        label: t('settings.localAi.contextSize', {
            size: formatNumber(n / LOCAL_AI_CONTEXT_UNIT),
        }),
    })),
    { value: CUSTOM, label: t('settings.localAi.custom') },
])

// Picking Custom saves nothing until a valid size is typed, so it is held here rather than read back.
const customPicked = ref(savedContext.value !== null && !isPreset(savedContext.value))
const contextChoice = computed({
    get: () => (customPicked.value ? CUSTOM : String(savedContext.value ?? '')),
    set: (value: string) => {
        customPicked.value = value === CUSTOM
        if (customPicked.value) {
            customK.value = (savedContext.value ?? DEFAULT_LOCAL_AI_CONTEXT) / LOCAL_AI_CONTEXT_UNIT
            return
        }
        const n = Number(value)
        if (isLocalAiContextSize(n) && n !== savedContext.value)
            showIfFailed(deviceStore.updateDeviceSettings({ localAiContextTokens: n }))
    },
})

const customK = ref<string | number | null>(
    (savedContext.value ?? DEFAULT_LOCAL_AI_CONTEXT) / LOCAL_AI_CONTEXT_UNIT,
)
const customTokens = computed(() => Number(customK.value) * LOCAL_AI_CONTEXT_UNIT)
// Ungrouped, like the number the field takes.
const customError = computed(() =>
    isLocalAiContextSize(customTokens.value)
        ? undefined
        : t('errors.data.userHandler.localAiContext', {
              min: formatNumber(MIN_LOCAL_AI_CONTEXT_K, { useGrouping: false }),
              max: formatNumber(MAX_LOCAL_AI_CONTEXT_K, { useGrouping: false }),
          }),
)
watch(customK, () => {
    if (customPicked.value && !customError.value && customTokens.value !== savedContext.value)
        showIfFailed(deviceStore.updateDeviceSettings({ localAiContextTokens: customTokens.value }))
})

const stallOptions = computed(() => {
    const saved = deviceStore.settings?.localAiStallMinutes
    const choices =
        saved && !STALL_CHOICES.includes(saved) ? [...STALL_CHOICES, saved] : STALL_CHOICES
    return [...choices]
        .sort((a, b) => a - b)
        .map((n) => ({ value: String(n), label: t('settings.localAi.minutes', { n }, n) }))
})
const stallMinutes = computed({
    get: () => String(deviceStore.settings?.localAiStallMinutes ?? ''),
    set: (value: string) => {
        const n = Number(value)
        if (isLocalAiStallMinutes(n))
            showIfFailed(deviceStore.updateDeviceSettings({ localAiStallMinutes: n }))
    },
})
</script>
