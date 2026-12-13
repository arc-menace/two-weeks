<template>
    <!-- Native <dialog> like ConfirmDialog: focus trap, inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(26rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="export-events-title"
    >
        <form class="flex flex-col gap-4 p-5" @submit.prevent="save">
            <h2 id="export-events-title" class="text-lg font-semibold">
                {{ $t('home.exportEventsDialog.title') }}
            </h2>

            <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
                <legend class="text-ink-soft mb-1 p-0 text-sm">
                    {{ $t('home.exportEventsDialog.description') }}
                </legend>
                <label
                    v-for="option in options"
                    :key="option.kind"
                    class="flex cursor-pointer items-center gap-2 text-sm"
                >
                    <input
                        v-model="kind"
                        type="radio"
                        name="export-events-kind"
                        :value="option.kind"
                        class="tw-radio m-0"
                    />
                    {{ option.label }}
                </label>
            </fieldset>

            <div v-if="kind === 'range'" class="flex flex-wrap gap-3">
                <TextField
                    id="export-events-from"
                    v-model="from"
                    type="date"
                    :label="$t('home.exportEventsDialog.from')"
                    input-class="w-[9.5rem]"
                />
                <TextField
                    id="export-events-to"
                    v-model="to"
                    type="date"
                    :label="$t('home.exportEventsDialog.to')"
                    input-class="w-[9.5rem]"
                />
            </div>

            <p class="text-sm" :class="problem || error ? 'text-danger' : 'text-ink-soft'">
                {{ error ?? problem ?? countText }}
            </p>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="close">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    type="submit"
                    color="primary"
                    size="small"
                    :loading="busy"
                    :disabled="!events.length"
                >
                    {{ $t('home.exportEventsDialog.export') }}
                </AppButton>
            </div>
        </form>
    </dialog>
</template>

<script setup lang="ts">
// The bulk sibling of "Add to calendar" (sc-424): the renderer picks the steps, main builds the file from the database.
import { computed, ref, useTemplateRef, watch } from 'vue'

import TextField from '../ui/TextField.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { parseDateInput } from '../../drafts/onboardingDraft'
import { toDateInputValue } from '../../drafts/statusDraft'
import { formatNumber, t } from '../../i18n'
import type { ApplicationTracker } from '../../models'
import {
    addDays,
    eventsToExport,
    startOfDay,
    type EventExportChoice,
} from '../../shared/applicationStats'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    trackers: ApplicationTracker[]
    autoComplete: boolean
    now: Date
}>()

const emit = defineEmits<{ exported: [count: number] }>()

const options = computed(
    () =>
        [
            { kind: 'upcoming', label: t('home.exportEventsDialog.options.upcoming') },
            { kind: 'all', label: t('home.exportEventsDialog.options.all') },
            { kind: 'range', label: t('home.exportEventsDialog.options.range') },
        ] as const satisfies { kind: EventExportChoice['kind']; label: string }[],
)

/** A new range starts at today and runs a month, the span most people plan ahead. */
const RANGE_DAYS = 30

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const kind = ref<EventExportChoice['kind']>('upcoming')
const from = ref('')
const to = ref('')
const busy = ref(false)
const error = ref<string | null>(null)

// A failed export's message is about the old choice; a new one gets its own count or problem.
watch([kind, from, to], () => {
    error.value = null
})

const choice = computed<EventExportChoice | null>(() => {
    if (kind.value !== 'range') return { kind: kind.value }
    const start = parseDateInput(from.value)
    const end = parseDateInput(to.value)
    return start && end && start <= end ? { kind: 'range', from: start, to: end } : null
})

const problem = computed(() => {
    if (kind.value !== 'range' || choice.value) return null
    if (!parseDateInput(from.value) || !parseDateInput(to.value))
        return t('home.exportEventsDialog.pickBothDates')
    return t('home.exportEventsDialog.endBeforeStart')
})

const events = computed(() =>
    choice.value ? eventsToExport(props.trackers, choice.value, props.autoComplete, props.now) : [],
)

const countText = computed(() => {
    const n = events.value.length
    if (n === 0) return t('home.exportEventsDialog.noEvents')
    return t('home.exportEventsDialog.count', { count: formatNumber(n) }, n)
})

/** Every open starts fresh, so a range left from yesterday doesn't silently carry over. */
function open() {
    error.value = null
    kind.value = 'upcoming'
    const today = startOfDay(props.now)
    from.value = toDateInputValue(today)
    to.value = toDateInputValue(addDays(today, RANGE_DAYS))
    dialog.value?.showModal()
}

function close() {
    dialog.value?.close()
}

async function save() {
    if (!events.value.length || busy.value) return
    busy.value = true
    error.value = null
    try {
        const count = await window.api.saveCalendarFile(events.value.map((e) => e.status.id))
        if (count === null) return
        close()
        emit('exported', count)
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

defineExpose({ open })
</script>

<style scoped>
.tw-radio {
    accent-color: var(--color-brand-500);
}
</style>
