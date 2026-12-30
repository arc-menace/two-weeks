<template>
    <div class="flex flex-col gap-6">
        <p v-if="readError" class="text-danger text-sm" role="alert">{{ readError }}</p>
        <p v-else-if="state && state.kind !== 'switch'" class="text-ink-soft text-sm">
            {{ fixedText }}
        </p>
        <template v-else-if="state">
            <section class="tw-setting-row flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <h3 class="text-base font-semibold">
                        {{ $t('settings.commandLineSettings.title') }}
                    </h3>
                    <p class="text-ink-soft mt-0.5 text-sm">
                        {{ hint }}
                    </p>
                    <p v-if="state.needsAdmin" class="text-ink-soft mt-0.5 text-sm">
                        {{ $t('settings.commandLineSettings.adminHint') }}
                    </p>
                    <p v-if="change.error.value" class="text-danger mt-1 text-sm" role="alert">
                        {{ change.error.value }}
                    </p>
                    <p v-else-if="turnedOn" class="text-ink-soft mt-1 text-sm" role="status">
                        {{ $t('settings.commandLineSettings.newTerminal') }}
                    </p>
                </div>
                <ToggleSwitch
                    v-model="on"
                    :label="$t('settings.commandLineSettings.title')"
                    class="mt-1"
                />
            </section>

            <section v-if="state.on" class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <h3 class="text-base font-semibold">
                        {{ $t('settings.commandLineSettings.shortName') }}
                    </h3>
                    <p class="text-ink-soft mt-0.5 text-sm">
                        {{ $t('settings.commandLineSettings.shortNameHint') }}
                    </p>
                    <p v-if="state.shortNameTakenBy" class="mt-1 text-sm break-words" role="status">
                        {{
                            $t('settings.commandLineSettings.shortNameTaken', {
                                name: state.shortName,
                                file: state.shortNameTakenBy,
                            })
                        }}
                    </p>
                    <p
                        v-else-if="state.shortName && !state.shortNameLinked"
                        class="mt-1 text-sm"
                        role="status"
                    >
                        {{
                            $t('settings.commandLineSettings.shortNameNotLinked', {
                                name: state.shortName,
                            })
                        }}
                    </p>
                </div>
                <TextField
                    id="command-short-name"
                    v-model="shortName"
                    :aria-label="$t('settings.commandLineSettings.shortName')"
                    :maxlength="32"
                    :disabled="change.busy.value"
                    dense
                    input-class="w-28 font-mono"
                    class="flex-none"
                    @input="entered = null"
                    @change="saveOnChange"
                    @keydown.enter="saveOnEnter"
                />
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'

import { useBusy } from '../../composables/busy'
import { requestError, requestValue, useRequest } from '../../composables/request'
import { t } from '../../i18n'
import type { CommandLineChange, CommandLineState } from '../../shared/commandLine'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'

const read = useRequest<CommandLineState>()
/** What the last change answered, newer than the first read. */
const changed = shallowRef<CommandLineState | null>(null)
const state = computed(() => changed.value ?? requestValue(read.state.value))
const readError = computed(() => requestError(read.state.value))

const shortName = ref('')
const savedShortName = () => (state.value?.kind === 'switch' ? (state.value.shortName ?? '') : '')

onMounted(async () => {
    await read.run(undefined, () => window.api.getCommandLine())
    shortName.value = savedShortName()
})

/** A saved name that isn't linked can be saved again, which links it once it is free. */
const isDone = (name: string) =>
    name === savedShortName() &&
    (!name || (state.value?.kind === 'switch' && state.value.shortNameLinked))

const fixedText = computed(() => {
    const now = state.value
    if (now?.kind === 'moveToApplications') return t('settings.commandLineSettings.moveFirst')
    if (now?.kind !== 'package') return t('settings.commandLineSettings.unsupported')
    return now.shortName
        ? t('settings.commandLineSettings.packageBoth', { name: now.shortName })
        : t('settings.commandLineSettings.package')
})

const deviceStore = useDeviceSettingsStore()
const hint = computed(() =>
    deviceStore.aiEnabled
        ? t('settings.commandLineSettings.hintWithAi')
        : t('settings.commandLineSettings.hint'),
)

const change = useBusy()
const turnedOn = ref(false)

/** Changes run in turn: leaving the field by clicking the switch makes two at once. `next` reads the state
 *  when its turn comes, and null means there is nothing to change. */
let last: Promise<unknown> = Promise.resolve()
function apply(next: () => CommandLineChange | null): Promise<boolean> {
    const turn = last.then(() => {
        const wanted = next()
        if (!wanted) return false
        turnedOn.value = false
        return change.run(async () => {
            changed.value = await window.api.setCommandLine(wanted)
        })
    })
    last = turn
    return turn
}

const on = computed({
    get: () => state.value?.kind === 'switch' && state.value.on,
    set: (value: boolean) => {
        void apply(() => ({ on: value, shortName: savedShortName() || null })).then(() => {
            turnedOn.value = value && on.value
        })
    },
})

/** What Enter last sent. The browser fires `change` for that Enter too, which would ask again after a refusal
 *  or a cancelled password prompt. */
let entered: string | null = null
function saveOnEnter() {
    entered = shortName.value
    void saveShortName()
}
function saveOnChange() {
    if (shortName.value !== entered) void saveShortName()
}

async function saveShortName() {
    const name = shortName.value.trim()
    const saved = await apply(() => (isDone(name) ? null : { on: true, shortName: name || null }))
    // A refused name stays in the field to fix, under its error
    if (saved) shortName.value = savedShortName()
}
</script>
