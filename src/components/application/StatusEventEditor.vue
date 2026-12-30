<template>
    <form :id="formId" class="flex flex-col gap-4" @submit.prevent="submit" @keydown.esc="onEscape">
        <!-- Up top so saving needs no scroll past the optional fields. -->
        <div v-if="!formId" class="flex items-center gap-2">
            <h3 class="text-ink me-auto text-base font-semibold">
                {{
                    isNew
                        ? $t('application.statusEventEditor.newTitle')
                        : $t('application.statusEventEditor.editTitle')
                }}
            </h3>
            <AppButton variant="text" size="small" :disabled="saving" @click="cancel">
                {{ $t('common.cancel') }}
            </AppButton>
            <AppButton
                variant="flat"
                color="primary"
                size="small"
                type="submit"
                :loading="saving"
                :disabled="!canSave"
            >
                {{ isNew ? $t('application.statusEventEditor.addEvent') : $t('common.save') }}
            </AppButton>
        </div>
        <p v-if="error" role="alert" class="text-danger text-xs">{{ error }}</p>

        <div class="grid grid-cols-2 gap-x-4 gap-y-3">
            <div class="col-span-2 flex flex-col">
                <SearchPicker
                    id="status-event-status"
                    :label="$t('application.statusEventEditor.status')"
                    :placeholder="$t('application.statusEventEditor.statusPlaceholder')"
                    :model-value="pickedId"
                    :items="statusItems"
                    autofocus
                    @update:model-value="onStatusPicked"
                    @create="onStatusCreated"
                >
                    <template #icon="{ item }">
                        <component
                            :is="iconFor(item.id)"
                            v-if="iconFor(item.id)"
                            class="h-3.5 w-3.5 flex-none"
                            :style="{ color: colorFor(item.id) }"
                            aria-hidden="true"
                        />
                    </template>
                </SearchPicker>
                <p v-if="draft.createStatus" class="text-ink-faint mt-1 text-xs">
                    {{ $t('application.statusEventEditor.createStatusHint') }}
                </p>
                <p v-if="!options.length" class="text-ink-soft mt-1 text-xs">
                    {{ $t('application.statusEventEditor.noStatuses') }}
                </p>
            </div>
            <TextField
                id="status-event-date"
                v-model="draft.eventDate"
                :label="$t('application.statusEventEditor.date')"
                type="date"
            />

            <div class="flex flex-col">
                <TextField
                    id="status-event-time"
                    v-model="draft.eventTime"
                    :label="$t('application.statusEventEditor.time')"
                    type="time"
                    :disabled="!draft.eventDate"
                />
                <p class="text-ink-faint mt-1 text-xs">
                    {{ $t('application.statusEventEditor.timeHint') }}
                </p>
            </div>
            <SelectField
                v-if="draft.eventDate && draft.eventTime"
                id="status-event-duration"
                v-model="draft.durationMinutes"
                :label="$t('application.statusEventEditor.duration')"
                :options="durationOptions(draft.durationMinutes)"
            />

            <TextField
                id="status-event-location"
                v-model="draft.location"
                class="col-span-2"
                :label="$t('application.statusEventEditor.location')"
                :placeholder="$t('application.statusEventEditor.locationPlaceholder')"
            />

            <div class="col-span-2">
                <SelectField
                    id="status-event-contact-method"
                    v-model="draft.contactMethod"
                    :label="$t('application.statusEventEditor.contactMethod')"
                    :options="CONTACT_METHOD_SELECT_OPTIONS"
                    dense
                />
                <p class="text-ink-faint mt-1 text-xs">
                    {{ $t('application.statusEventEditor.contactMethodHint') }}
                </p>
            </div>

            <div class="col-span-2">
                <TextField
                    id="status-event-title"
                    v-model="draft.title"
                    :label="$t('application.statusEventEditor.title')"
                    :placeholder="
                        draft.status || $t('application.statusEventEditor.titlePlaceholder')
                    "
                />
                <p class="text-ink-faint mt-1 text-xs">
                    {{ $t('application.statusEventEditor.titleHint') }}
                </p>
            </div>

            <div v-if="draft.status && !presetFor(draft.status)" class="col-span-2">
                <SelectField
                    id="status-event-kind"
                    v-model="kindValue"
                    :label="$t('application.statusEventEditor.countsAs')"
                    :options="KIND_SELECT_OPTIONS"
                    dense
                />
                <p class="text-ink-faint mt-1 text-xs">
                    {{ $t('application.statusEventEditor.countsAsHint') }}
                </p>
            </div>

            <ResumeSentPicker
                v-if="takesResumeSent(draft.kind)"
                v-model="draft.resumeSent"
                class="col-span-2"
                :tracker-id="trackerId"
            />

            <div class="col-span-2 flex flex-col">
                <span id="status-event-completed" class="text-ink text-sm font-medium">
                    {{ $t('application.statusEventEditor.happened') }}
                </span>
                <SegmentedControl
                    v-model="draft.completed"
                    :options="completionChoices"
                    labelledby="status-event-completed"
                    segment-class="px-3 py-1.5 text-sm"
                    class="mt-1.5 self-start"
                />
                <p class="text-ink-faint mt-1 text-xs">{{ completionHint }}</p>
            </div>

            <div class="flex flex-col">
                <span class="text-ink text-sm font-medium">{{
                    $t('application.statusEventEditor.icon')
                }}</span>
                <div class="mt-1.5">
                    <IconPicker v-model="draft.icon" />
                </div>
            </div>
            <div class="flex flex-col">
                <span class="text-ink text-sm font-medium">{{
                    $t('application.statusEventEditor.color')
                }}</span>
                <ColorSwatches v-model="draft.color" wrap class="mt-1.5" />
            </div>
        </div>
    </form>
</template>

<script setup lang="ts">
// The add/edit form under the details timeline. Edits the draft in place so the
// rail previews it. The caller does the saving.
import { computed } from 'vue'

import ColorSwatches from '../ui/ColorSwatches.vue'
import IconPicker from '../ui/IconPicker.vue'
import ResumeSentPicker from './ResumeSentPicker.vue'
import SearchPicker from '../ui/SearchPicker.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import { iconComponent } from '../../composables/icons'
import { hasOpenPopover } from '../../composables/popoverFocus'
import {
    KIND_SELECT_OPTIONS,
    durationOptions,
    kindFromSelect,
    type StatusDraft,
} from '../../drafts/statusDraft'
import { statusShade } from '../../composables/statusColor'
import { guessStatusKind } from '../../shared/applicationStatus'
import { CONTACT_METHOD_SELECT_OPTIONS } from '../../shared/contactMethod'
import { takesResumeSent } from '../../drafts/resumeSent'
import type { ApplicationStatusOption } from '../../models'
import AppButton from '../ui/AppButton.vue'
import { t } from '../../i18n'

const props = withDefaults(
    defineProps<{
        options: ApplicationStatusOption[]
        autoComplete: boolean
        /** The application the step is on, for "Resume sent". */
        trackerId: string
        isNew?: boolean
        saving?: boolean
        error?: string | null
        /** Names the form for a caller that draws the heading and the buttons itself, as a dialog
         *  does in its own title and footer: a button there submits it with `form="<id>"`. */
        formId?: string
    }>(),
    { isNew: false, saving: false, error: null, formId: undefined },
)

const emit = defineEmits<{ save: []; cancel: [] }>()

const draft = defineModel<StatusDraft>({ required: true })

const completionChoices = computed(
    () =>
        [
            { label: t('application.statusEventEditor.byDate'), value: null },
            { label: t('common.yes'), value: true },
            { label: t('application.statusEventEditor.notYet'), value: false },
        ] as const,
)

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** The user's options, plus the event's own status when none matches it (typed
 *  just now, or since removed from Settings). Keyed by text. */
const statusItems = computed(() => {
    const items = props.options
        .filter((o, i, all) => all.findIndex((x) => sameText(x.status, o.status)) === i)
        .map((o) => ({ id: o.status, label: o.status }))
    const current = draft.value.status
    if (current && !items.some((i) => sameText(i.id, current))) {
        items.unshift({
            id: current,
            label: current,
            ...(draft.value.createStatus ? { detail: t('application.statusEventEditor.new') } : {}),
        })
    }
    return items
})

/** The item for the draft's status, which may differ from it in case. */
const pickedId = computed(() => {
    const current = draft.value.status
    return current ? (statusItems.value.find((i) => sameText(i.id, current))?.id ?? null) : null
})

/** The option's icon and color, or the draft's own when it has no option. */
function lookFor(status: string) {
    const preset = presetFor(status)
    if (preset) return preset
    return sameText(status, draft.value.status) ? draft.value : null
}
const iconFor = (status: string) => iconComponent(lookFor(status)?.icon)
const colorFor = (status: string) => statusShade(lookFor(status)?.color ?? 'var(--color-ink-soft)')

const kindValue = computed({
    get: () => draft.value.kind ?? '',
    set: (value: string) => (draft.value.kind = kindFromSelect(value)),
})

const canSave = computed(() => !!draft.value.status.trim())

const completionHint = computed(() => {
    if (draft.value.completed === true)
        return t('application.statusEventEditor.completion.happened')
    if (draft.value.completed === false)
        return t('application.statusEventEditor.completion.notHappened')
    return props.autoComplete
        ? t('application.statusEventEditor.completion.byDate')
        : t('application.statusEventEditor.completion.autoCompleteOff')
})

const presetFor = (status: string) => props.options.find((o) => sameText(o.status, status))

/** Copies the picked status's kind, and its icon and color unless the user changed them. */
function onStatusPicked(next: string | null) {
    if (next === null) {
        draft.value.status = ''
        draft.value.createStatus = false
        return
    }
    const d = draft.value
    d.createStatus = false
    const previous = presetFor(d.status)
    const untouched = d.icon === (previous?.icon ?? null) && d.color === (previous?.color ?? null)
    d.status = next
    const preset = presetFor(next)
    if (preset) d.kind = preset.kind
    if (preset && untouched) {
        d.icon = preset.icon
        d.color = preset.color
    }
}

/** Nothing is written until the event is saved. */
function onStatusCreated(name: string) {
    draft.value.status = name
    draft.value.kind = guessStatusKind(name)
    draft.value.createStatus = true
}

function submit() {
    if (canSave.value && !props.saving) emit('save')
}

/** A list or popover in the form takes its own Escape; only one nothing used cancels. */
function onEscape(event: KeyboardEvent) {
    if (event.defaultPrevented || hasOpenPopover(event.currentTarget as Element)) return
    event.preventDefault()
    cancel()
}

function cancel() {
    if (!props.saving) emit('cancel')
}
</script>
