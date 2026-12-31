<template>
    <section class="flex flex-col gap-4">
        <div>
            <h3 class="text-base font-semibold">
                {{ $t('settings.browserExtensionSettings.title') }}
            </h3>
            <p v-if="readError" class="text-danger mt-0.5 text-sm" role="alert">{{ readError }}</p>
            <p v-else-if="state && state.kind !== 'browsers'" class="text-ink-soft mt-0.5 text-sm">
                {{
                    state.kind === 'moveToApplications'
                        ? $t('settings.browserExtensionSettings.moveFirst')
                        : $t('settings.browserExtensionSettings.unsupported')
                }}
            </p>
            <div v-else-if="state" class="text-ink-soft mt-0.5 text-sm">
                <p>{{ $t('settings.browserExtensionSettings.hint') }}</p>
                <p v-if="state.mayBeSandboxed" class="mt-0.5">
                    {{ $t('settings.browserExtensionSettings.sandboxed') }}
                </p>
                <!-- Until a bot check is refused rather than saved (sc-824). -->
                <p class="mt-2">{{ $t('settings.browserExtensionSettings.knownIssue') }}</p>
            </div>
        </div>
        <template v-if="state?.kind === 'browsers'">
            <div
                v-for="browser in BROWSERS"
                :key="browser"
                class="flex items-start justify-between gap-4"
            >
                <div class="min-w-0">
                    <h4 class="text-sm font-semibold">{{ BROWSER_NAMES[browser] }}</h4>
                    <p
                        v-if="failed === browser && change.error.value"
                        class="text-danger mt-0.5 text-sm"
                        role="alert"
                    >
                        {{ change.error.value }}
                    </p>
                    <p
                        v-else-if="browser === 'edge' && state.edgeUsesChrome"
                        class="text-ink-soft mt-0.5 text-sm"
                    >
                        {{ $t('settings.browserExtensionSettings.edgeUsesChrome') }}
                    </p>
                    <p
                        v-else-if="browser === 'firefox' && restartFirefox"
                        class="text-ink-soft mt-0.5 text-sm"
                        role="status"
                    >
                        {{ $t('settings.browserExtensionSettings.restartFirefox') }}
                    </p>
                </div>
                <ToggleSwitch
                    :model-value="state.connected[browser]"
                    :label="BROWSER_NAMES[browser]"
                    @update:model-value="(on) => connect({ browser, on })"
                />
            </div>
        </template>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'

import { useBusy } from '../../composables/busy'
import { requestError, requestValue, useRequest } from '../../composables/request'
import {
    BROWSER_NAMES,
    BROWSERS,
    type Browser,
    type BrowserChange,
    type BrowserConnections,
} from '../../shared/browserExtension'
import ToggleSwitch from '../ui/ToggleSwitch.vue'

const read = useRequest<BrowserConnections>()
/** What the last change answered, newer than the first read. */
const changed = shallowRef<BrowserConnections | null>(null)
const state = computed(() => changed.value ?? requestValue(read.state.value))
const readError = computed(() => requestError(read.state.value))

onMounted(() => read.run(undefined, () => window.api.getBrowserConnections()))

const change = useBusy()
/** The browser of the last change, whose row shows its error. */
const failed = ref<Browser | null>(null)
/** Firefox alone keeps what it found at its start. */
const restartFirefox = ref(false)

/** In turn, so switching two browsers quickly does both. */
let last: Promise<unknown> = Promise.resolve()
function connect(wanted: BrowserChange) {
    last = last.then(async () => {
        failed.value = wanted.browser
        const done = await change.run(async () => {
            changed.value = await window.api.setBrowserConnection(wanted)
        })
        if (done && wanted.browser === 'firefox') restartFirefox.value = wanted.on
    })
}
</script>
