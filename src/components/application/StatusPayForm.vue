<template>
    <form class="flex flex-col gap-4" @submit.prevent="save">
        <div>
            <p class="font-semibold">
                {{
                    status.compensation
                        ? $t('application.statusPayForm.payFor', {
                              step: status.title ?? status.status,
                          })
                        : $t('application.statusPayForm.attachPayFor', {
                              step: status.title ?? status.status,
                          })
                }}
            </p>
            <p v-if="startedFrom" class="text-ink-faint mt-0.5 text-xs">
                {{ startedFrom }}
            </p>
        </div>
        <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
        <CompensationEditor id="event-pay" v-model="draft" />
        <div>
            <ToggleSwitch
                v-model="counter"
                :label="$t('application.statusPayForm.counter')"
                label-side="end"
            />
            <p class="text-ink-faint mt-1 text-xs">
                {{ $t('application.statusPayForm.counterHint') }}
            </p>
        </div>
        <p v-if="error" role="alert" class="text-danger text-xs">{{ error }}</p>
        <div class="flex flex-wrap items-center gap-2">
            <AppButton
                color="primary"
                size="small"
                type="submit"
                :loading="busy"
                :disabled="!!problem"
            >
                {{ $t('common.save') }}
            </AppButton>
            <AppButton variant="text" size="small" :disabled="busy" @click="emit('cancel')">
                {{ $t('common.cancel') }}
            </AppButton>
            <ConfirmButton
                v-if="status.compensation"
                class="ms-auto"
                :label="$t('application.statusPayForm.removePay')"
                :prompt="$t('application.statusPayForm.removePayPrompt')"
                :busy="busy"
                :disabled="busy"
                @confirm="emit('remove')"
            />
        </div>
    </form>
</template>

<script setup lang="ts">
// A timeline event's pay package. Emits the result; the timeline writes it.
import { computed, ref } from 'vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import CompensationEditor from './CompensationEditor.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import {
    compensationCopyDraftOf,
    compensationDraftOf,
    compensationDraftProblem,
    compensationFromDraft,
    type CompensationDraft,
} from '../../drafts/compensationDraft'
import { priorPackage } from '../../shared/compensation'
import type { ApplicationTrackerStatus, Compensation } from '../../models'
import AppButton from '../ui/AppButton.vue'
import { useOutsideChange } from '../../composables/outsideChange'
import { t } from '../../i18n'

const props = defineProps<{
    status: ApplicationTrackerStatus
    /** The tracker's events, for the package a new one copies. */
    statuses: ApplicationTrackerStatus[]
    listingPay: Compensation | null
    busy: boolean
    error: string | null
}>()

const emit = defineEmits<{
    save: [pay: ReturnType<typeof compensationFromDraft>, fromCompany: boolean]
    remove: []
    cancel: []
}>()

/** An event with no package starts from a copy of the one before it, which is
 *  only written on save. */
function initialDraft(): { draft: CompensationDraft; startedFrom: string | null } {
    if (props.status.compensation) {
        return { draft: compensationDraftOf(props.status.compensation), startedFrom: null }
    }
    const start = priorPackage(props.statuses, props.status.id, props.listingPay)
    const from = start && props.statuses.find((s) => s.compensation?.id === start.id)
    return {
        draft: compensationCopyDraftOf(start),
        startedFrom: !start
            ? null
            : from
              ? t('application.statusPayForm.startsFromStep', { step: from.title ?? from.status })
              : t('application.statusPayForm.startsFromListing'),
    }
}

const initial = initialDraft()
const draft = ref(initial.draft)
/** What a new package was copied from, as the form says it. */
const startedFrom = initial.startedFrom
// A counter step's first pay is the user's ask, so it starts switched on.
const counter = ref(
    props.status.compensation
        ? !props.status.compensationFromCompany
        : props.status.kind === 'counter',
)

const problem = computed(() => compensationDraftProblem(draft.value))

type PayFormDraft = CompensationDraft & { counter: boolean }
const formOf = (pay: Compensation, fromCompany: boolean): PayFormDraft => ({
    ...compensationDraftOf(pay),
    counter: !fromCompany,
})
// The package and the switch as one flat draft, so a save rebases field by field.
const form = computed<PayFormDraft>({
    get: () => ({ ...draft.value, counter: counter.value }),
    set: ({ counter: c, ...pay }) => {
        draft.value = pay
        counter.value = c
    },
})
// A copied package has no row of its own to change outside.
const outside = useOutsideChange({
    draft: form,
    current: () =>
        props.status.compensation
            ? formOf(props.status.compensation, props.status.compensationFromCompany)
            : null,
    saving: () => props.busy,
})
outside.opened(form.value)
const { changedOutside, reload } = outside

const startValue = JSON.stringify(compensationFromDraft(initial.draft))
const startCounter = counter.value
/** Changed since the form opened, or since a change from outside it followed. */
const dirty = computed(() =>
    props.status.compensation
        ? outside.edited.value
        : counter.value !== startCounter ||
          JSON.stringify(compensationFromDraft(draft.value)) !== startValue,
)

/** What Save would emit, or null while the draft has a problem. */
function value() {
    if (problem.value) return null
    const { counter: c, ...pay } = outside.rebased(form.value).draft
    return { pay: compensationFromDraft(pay), fromCompany: !c }
}

function save() {
    const v = value()
    if (v) emit('save', v.pay, v.fromCompany)
}

defineExpose({ dirty, problem, value })
</script>
