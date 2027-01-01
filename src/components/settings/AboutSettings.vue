<template>
    <section class="flex flex-col gap-3">
        <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <p class="text-ink-soft text-sm">
                    {{ $t('settings.aboutSettings.version', { version }) }}
                </p>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.aboutSettings.license') }}
                </p>
                <p v-if="version" class="mt-0.5 text-sm">
                    <a
                        :href="`${REPO_URL}/tree/v${version}`"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-brand-600 no-underline hover:underline"
                    >
                        {{ $t('settings.aboutSettings.sourceCode') }}
                    </a>
                </p>
                <p class="text-ink-soft mt-0.5 text-sm">{{ accepted }}</p>
                <!-- A short prefix, so two laptops can be told apart in a future sync device list. -->
                <p v-if="deviceId" class="text-ink-soft mt-0.5 text-sm">
                    <i18n-t scope="global" keypath="settings.aboutSettings.deviceId" tag="span">
                        <template #id>
                            <span class="font-mono">{{ deviceId }}</span>
                        </template>
                    </i18n-t>
                </p>
            </div>
            <div class="mt-1 flex shrink-0 gap-2">
                <AppButton variant="tonal" size="small" @click="open('license')">
                    {{ $t('settings.aboutSettings.licenseButton') }}
                </AppButton>
                <AppButton variant="tonal" size="small" @click="open('notices')">
                    {{ $t('settings.aboutSettings.noticesButton') }}
                </AppButton>
            </div>
        </div>

        <!-- Nothing until main answers, so an installed build never flashes the dev line. -->
        <template v-if="update">
            <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p class="text-ink-soft text-sm" role="status">{{ updateText }}</p>
                <div v-if="update.kind !== 'unsupported'" class="flex shrink-0 gap-2">
                    <AppButton
                        v-if="update.kind === 'ready'"
                        color="primary"
                        size="small"
                        @click="installUpdate"
                    >
                        {{ $t('settings.aboutSettings.restartToUpdate') }}
                    </AppButton>
                    <AppButton
                        v-else-if="update.kind === 'available'"
                        :href="update.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        color="primary"
                        size="small"
                    >
                        {{ $t('settings.aboutSettings.downloadUpdate') }}
                    </AppButton>
                    <AppButton
                        v-else
                        variant="tonal"
                        size="small"
                        :loading="update.kind === 'checking'"
                        :disabled="update.kind === 'downloading'"
                        @click="checkForUpdates"
                    >
                        {{ $t('settings.aboutSettings.checkForUpdates') }}
                    </AppButton>
                </div>
            </div>
            <ToggleSwitch
                v-if="update.kind !== 'unsupported'"
                v-model="automaticUpdates"
                label-side="end"
                :label="$t('settings.aboutSettings.automaticUpdates')"
            />
        </template>

        <ul class="m-0 flex list-none flex-col gap-1 p-0">
            <li
                v-for="tool in RENDER_TOOLS"
                :key="tool"
                class="border-line flex items-baseline gap-3 rounded-lg border-[1px] border-solid px-3 py-1.5 text-sm"
            >
                <span class="w-16 shrink-0">{{ tool }}</span>
                <span v-if="!tools" class="text-ink-faint">
                    {{ $t('settings.aboutSettings.checking') }}
                </span>
                <span
                    v-else
                    class="min-w-0 break-words"
                    :class="tools[tool].ok ? 'text-ink-soft' : 'text-danger'"
                >
                    {{ describe(tools[tool]) }}
                </span>
            </li>
        </ul>

        <dialog
            ref="dialog"
            :aria-labelledby="titleId"
            class="bg-raised text-ink m-auto w-[min(48rem,90vw)] border-0 p-0 backdrop:bg-black/40"
            style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        >
            <div class="flex max-h-[80vh] flex-col gap-4 p-5">
                <h2 :id="titleId" class="text-lg font-semibold">{{ $t(DOCS[shown].title) }}</h2>
                <p v-if="docs[shown].error" class="text-danger text-sm" role="alert">
                    {{ docs[shown].error }}
                </p>
                <pre
                    v-else
                    class="text-ink-soft min-h-0 flex-1 overflow-y-auto text-xs whitespace-pre-wrap"
                    >{{ docs[shown].text }}</pre>
                <div class="flex justify-end">
                    <AppButton variant="text" size="small" @click="dialog?.close()">
                        {{ $t('common.close') }}
                    </AppButton>
                </div>
            </div>
        </dialog>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId, useTemplateRef } from 'vue'

import { ipcErrorMessage } from '../../composables/ipcError'
import { formatDate, t, type MessageKey } from '../../i18n'
import { RENDER_TOOLS, type RenderToolStatus, type RenderToolsStatus } from '../../shared/render'
import { REPO_URL } from '../../shared/support'
import { useAppUpdate } from '../../composables/appUpdate'
import type { UpdateState } from '../../shared/appUpdate'
import { showIfFailed } from '../../composables/failureNotice'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const DOCS: Record<'license' | 'notices', { title: MessageKey; load: () => Promise<string> }> = {
    license: { title: 'settings.aboutSettings.licenseButton', load: () => window.api.getLicense() },
    notices: {
        title: 'settings.aboutSettings.noticesButton',
        load: () => window.api.getThirdPartyNotices(),
    },
}
type Doc = keyof typeof DOCS

const userStore = useUserStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const version = ref('')
const deviceId = ref('')
const tools = ref<RenderToolsStatus | null>(null)
const shown = ref<Doc>('license')
const docs = reactive({
    license: { text: '', error: null as string | null },
    notices: { text: '', error: null as string | null },
})

const accepted = computed(() => {
    const at = userStore.user?.acceptedTosTimeStamp
    if (!at) return t('settings.aboutSettings.termsNotAccepted')
    return t('settings.aboutSettings.termsAccepted', { day: formatDate(at, { dateStyle: 'long' }) })
})

onMounted(() => {
    void window.api.getAppVersion().then((v) => (version.value = v))
    void window.api.getDeviceIdPrefix().then((id) => (deviceId.value = id))
    window.api.getRenderToolsStatus().then(
        (status) => (tools.value = status),
        // A failed check fails both rows, so they never stay on "Checking…".
        (err: unknown) => {
            const failed: RenderToolStatus = { ok: false, error: ipcErrorMessage(err) }
            tools.value = { pandoc: failed, typst: failed }
        },
    )
})

const { state: update, check: checkForUpdates, install: installUpdate } = useAppUpdate()
const deviceStore = useDeviceSettingsStore()
const automaticUpdates = computed({
    get: () => deviceStore.settings?.updateChecksEnabled ?? true,
    set: (value: boolean) =>
        showIfFailed(deviceStore.updateDeviceSettings({ updateChecksEnabled: value })),
})

function describeUpdate(state: UpdateState): string {
    switch (state.kind) {
        case 'unsupported':
            return t('settings.aboutSettings.updateUnsupported')
        case 'idle':
            return ''
        case 'checking':
            return t('settings.aboutSettings.updateChecking')
        case 'upToDate':
            return t('settings.aboutSettings.updateUpToDate')
        case 'downloading':
            return t('settings.aboutSettings.updateDownloading')
        case 'ready':
            return state.version
                ? t('settings.aboutSettings.updateReady', { version: state.version })
                : t('settings.aboutSettings.updateReadyUnnamed')
        case 'available':
            return t('settings.aboutSettings.updateAvailable', { version: state.version })
        case 'failed':
            return t('settings.aboutSettings.updateFailed')
    }
}
const updateText = computed(() => (update.value ? describeUpdate(update.value) : ''))

const describe = (status: RenderToolStatus) =>
    status.ok ? status.version : t('settings.aboutSettings.cantRun', { error: status.error })

async function open(doc: Doc) {
    shown.value = doc
    dialog.value?.showModal()
    const state = docs[doc]
    if (state.text) return
    try {
        state.text = await DOCS[doc].load()
        state.error = null
    } catch (err) {
        state.error = ipcErrorMessage(err)
    }
}
</script>
