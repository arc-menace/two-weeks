<template>
    <!-- The scroll margin leaves room above for the tour's rings round "Add event". -->
    <div ref="root" data-tour="application-timeline" class="scroll-mt-2">
        <TimelineRail
            :steps="steps"
            :selected-id="railSelection"
            :locked="editor.mode !== 'view'"
            :busy="busy"
            :show-add="editor.mode !== 'add'"
            @select="select"
            @add="startAdd()"
            @move="dropStep"
            @keydown="onRailKey"
            @contextmenu="openStepMenu"
        />
        <ContextMenu ref="stepMenu" />

        <div
            v-if="editor.mode === 'view' && nextEvents.length"
            role="group"
            :aria-label="$t('application.timelineDetails.nextEvents')"
            class="mt-2 mb-3 flex flex-wrap gap-2"
        >
            <button
                v-for="option in nextEvents"
                :key="option.id"
                type="button"
                class="border-line bg-card text-ink-soft hover:text-ink hover:bg-paper flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border-[1px] border-solid py-1 ps-1 pe-3 text-sm transition-colors disabled:cursor-default disabled:opacity-50"
                :disabled="busy"
                @click="startAdd(option)"
            >
                <TimelineMarker
                    :icon="option.icon"
                    :color="option.color"
                    complete
                    class="flex-none [--tw-marker-size:1.375rem]"
                />
                <span class="truncate">{{ option.status }}</span>
            </button>
        </div>

        <!-- Capped in one column; in the details page's two-column layout (@5xl) it fills its column. -->
        <div
            v-if="drafting"
            class="tw-panel max-w-[40rem] @5xl:max-w-none"
            data-tour="timeline-new-event"
        >
            <ChangedOutsideBar v-if="changedOutside" class="mb-3" @reload="reload" />
            <StatusEventEditor
                v-model="drafting.draft"
                :options="settingsStore.applicationStatusOptions"
                :auto-complete="userStore.autoCompleteStatuses"
                :tracker-id="trackerId"
                :is-new="drafting.mode === 'add'"
                :saving="busy"
                :error="error"
                @save="saveDraft"
                @cancel="cancelDraft"
            />
        </div>

        <div
            v-else-if="editor.mode === 'pay' && selected"
            class="tw-panel max-w-[40rem] @5xl:max-w-none"
        >
            <StatusPayForm
                ref="payForm"
                :status="selected"
                :statuses="statuses"
                :listing-pay="listingPay ?? null"
                :busy="busy"
                :error="error"
                @save="(pay, fromCompany) => savePay(selected!, pay, fromCompany)"
                @remove="removePay(selected!)"
                @cancel="closePay"
            />
        </div>

        <div v-else-if="selected" class="tw-panel max-w-[40rem] @5xl:max-w-none">
            <div class="flex items-center gap-3">
                <TimelineMarker
                    :icon="selected.icon"
                    :color="selected.color"
                    :complete="isComplete(selected)"
                    class="[--tw-marker-size:2.25rem]"
                />
                <div class="min-w-0">
                    <p class="truncate font-semibold">{{ selected.title ?? selected.status }}</p>
                    <div class="text-ink-soft mt-0.5 flex flex-wrap items-center gap-x-2 text-sm">
                        <span
                            v-if="selected.title"
                            class="tw-chip"
                            :style="{
                                '--tw-chip': selected.color
                                    ? statusText(selected.color)
                                    : 'var(--color-ink-soft)',
                            }"
                        >
                            {{ selected.status }}
                        </span>
                        <template v-if="selected.eventDate">
                            <span>{{ formatEventDate(selected.eventDate, now) }}</span>
                            <span v-if="selected.eventHasTime">
                                {{ formatEventTime(selected.eventDate, selected.durationMinutes) }}
                            </span>
                            <span class="text-ink-faint">
                                {{ relativeEventDay(selected.eventDate, now) }}
                            </span>
                        </template>
                        <span v-else class="text-ink-faint">{{
                            $t('application.timelineDetails.noDate')
                        }}</span>
                    </div>
                </div>
                <ConfirmButton
                    class="tw-delete ms-auto self-start"
                    :label="$t('application.timelineDetails.deleteEvent')"
                    :prompt="$t('application.timelineDetails.deletePrompt')"
                    :busy="busy"
                    :disabled="busy"
                    @confirm="remove(selected)"
                >
                    <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                </ConfirmButton>
            </div>

            <p v-if="selected.location" class="mt-3 flex items-center gap-1.5 text-sm">
                <IconLocation class="text-ink-soft h-3 w-3 flex-none" aria-hidden="true" />
                <a v-if="locationUrl" :href="locationUrl" target="_blank" class="truncate">{{
                    selected.location
                }}</a>
                <span v-else class="truncate">{{ selected.location }}</span>
            </p>
            <p v-if="selected.compensation" class="mt-3 text-sm">
                <span class="text-ink-soft">
                    {{
                        selected.compensationFromCompany
                            ? $t('application.timelineDetails.payFromCompany')
                            : $t('application.timelineDetails.yourCounter')
                    }}
                </span>
                {{ payLine(selected.compensation) }}
            </p>
            <p class="text-ink-faint mt-3 text-xs">{{ completionText(selected) }}</p>

            <div class="mt-2 flex flex-wrap items-center gap-2">
                <AppButton
                    v-if="!savedStep"
                    :variant="isComplete(selected) ? 'tonal' : 'flat'"
                    :color="isComplete(selected) ? undefined : 'primary'"
                    size="small"
                    :disabled="busy"
                    :style="{ anchorName: EARLIER_ANCHOR }"
                    @click="toggle(selected)"
                >
                    <IconCheck class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{
                        isComplete(selected)
                            ? $t('application.timelineDetails.markNotHappened')
                            : $t('application.timelineDetails.markHappened')
                    }}
                </AppButton>
                <AppButton
                    variant="tonal"
                    size="small"
                    :disabled="busy"
                    @click="startEdit(selected)"
                >
                    <IconPen class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('common.edit') }}
                </AppButton>
                <AppButton
                    v-if="canCarryPay(selected.kind)"
                    variant="tonal"
                    size="small"
                    :disabled="busy"
                    @click="startPay(selected)"
                >
                    <IconPen
                        v-if="selected.compensation"
                        class="me-1.5 h-3 w-3"
                        aria-hidden="true"
                    />
                    <IconPlus v-else class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{
                        selected.compensation
                            ? $t('application.timelineDetails.editPay')
                            : $t('application.timelineDetails.attachPay')
                    }}
                </AppButton>
                <AddToCalendarButton
                    v-if="selected.eventDate && tracker && !savedStep"
                    :key="selected.id"
                    :status="selected"
                    :tracker="tracker"
                />
            </div>
            <p v-if="error" role="alert" class="text-danger mt-2 text-xs">{{ error }}</p>

            <EarlierEventsPopover
                ref="earlierPopover"
                :anchor="EARLIER_ANCHOR"
                :earlier="earlier"
                :now="now"
                :busy="busy"
                @mark="markEarlier"
                @closed="earlier = []"
            />
        </div>

        <template v-else>
            <p v-if="error" role="alert" class="text-danger mt-2 text-xs">{{ error }}</p>
            <p v-if="!statuses.length" class="mt-2 text-sm text-ink-soft">
                {{ $t('application.timelineDetails.noEvents') }}
            </p>
        </template>

        <ConfirmDialog ref="confirmDialog" />
    </div>
</template>

<script setup lang="ts">
// The details page's timeline: a rail of every event and a panel for the
// selected one. Owns the mode and the drafts, and writes through the store.
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'

import AddToCalendarButton from './AddToCalendarButton.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import ContextMenu from '../ui/ContextMenu.vue'
import EarlierEventsPopover from './EarlierEventsPopover.vue'
import StatusEventEditor from './StatusEventEditor.vue'
import StatusPayForm from './StatusPayForm.vue'
import TimelineMarker from './TimelineMarker.vue'
import TimelineRail from './TimelineRail.vue'
import type { RailDrop } from './railStep'
import IconCheck from '../../assets/icons/check.svg?component'
import IconLocation from '../../assets/icons/location-dot.svg?component'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import type { compensationFromDraft } from '../../drafts/compensationDraft'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import { bindingFromEvent } from '../../composables/shortcuts'
import { useOutsideChange } from '../../composables/outsideChange'
import { statusText } from '../../composables/statusColor'
import { t, type MessageKey } from '../../i18n'
import { formatEventDate, formatEventTime, relativeEventDay } from '../../composables/eventDate'
import {
    draftFields,
    draftOf,
    newStatusDraft,
    toDateInputValue,
    type StatusDraft,
} from '../../drafts/statusDraft'
import {
    canCarryPay,
    compareStatuses,
    dateSlot,
    isClosed,
    isStatusComplete,
    sameDay,
    newStepSlot,
    slotKeepsDateOrder,
} from '../../shared/applicationStatus'
import { nextEventOptions } from '../../shared/nextEvents'
import { payHeadline } from '../../shared/compensation'
import { toSiteUrl } from '../../shared/externalLink'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { useUserStore } from '../../store/user'
import { useSettingsStore } from '../../store/settings'
import { useApplicationStore } from '../../store/applications'
import { sentResumePick, takesResumeSent, type ResumeSentPick } from '../../drafts/resumeSent'
import type { ApplicationStatusOption, ApplicationTrackerStatus, Compensation } from '../../models'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    trackerId: string
    statuses: ApplicationTrackerStatus[]
    /** Shared from the page so every step places "now" identically. */
    now: Date
    /** The listing's stated pay, where an event's first package starts. */
    listingPay?: Compensation | null
}>()

const userStore = useUserStore()
const settingsStore = useSettingsStore()
const applicationStore = useApplicationStore()

/** The id the unsaved step carries on the rail while it is being added. */
const DRAFT_ID = '__draft__'

type Drafting = {
    draft: StatusDraft
    /** The draft as it opened, so an untouched one isn't an edit. */
    start: string
    /** The resume the field opened on; only a change from it touches the sent marks. */
    resumeStart: ResumeSentPick | null
}

/** Each mode carries the data it needs, so none can be left half set. */
type Editor =
    | { mode: 'view' }
    | ({ mode: 'edit'; id: string } & Drafting)
    | ({ mode: 'add' } & Drafting)
    | { mode: 'pay'; id: string }

const editor = ref<Editor>({ mode: 'view' })
/** The step the view panel shows; edit and pay carry their own id. */
const selectedId = ref<string | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)

const EARLIER_ANCHOR = `--tw-earlier-${useId()}`
/** Earlier events not yet done, while the popup offering to mark them is up. */
const earlier = ref<ApplicationTrackerStatus[]>([])
const earlierPopover = useTemplateRef<InstanceType<typeof EarlierEventsPopover>>('earlierPopover')

function isComplete(
    status: Pick<
        ApplicationTrackerStatus,
        'completed' | 'eventDate' | 'eventHasTime' | 'objectCreated'
    >,
) {
    return isStatusComplete(status, userStore.autoCompleteStatuses, props.now)
}

/** The saved step the panel is about; none while adding. */
const panelId = computed(() => {
    const e = editor.value
    if (e.mode === 'edit' || e.mode === 'pay') return e.id
    return e.mode === 'add' ? null : selectedId.value
})
const selected = computed(() => props.statuses.find((s) => s.id === panelId.value) ?? null)
const railSelection = computed(() => (editor.value.mode === 'add' ? DRAFT_ID : panelId.value))
/** The edit or add state while the event form is open. */
const drafting = computed(() => {
    const e = editor.value
    return e.mode === 'edit' || e.mode === 'add' ? e : null
})
const tracker = computed(() =>
    applicationStore.applicationTrackers.find((tr) => tr.id === props.trackerId),
)

// An edit follows a change from outside to its step; a new step has no row to change.
const editDraft = computed<StatusDraft | null>({
    get: () => (editor.value.mode === 'edit' ? editor.value.draft : null),
    set: (d) => {
        const e = editor.value
        if (e.mode !== 'edit' || d === null) return
        e.draft = d
        e.start = JSON.stringify(d)
    },
})
const outside = useOutsideChange({
    draft: editDraft,
    current: () => {
        const e = editor.value
        return e.mode === 'edit' && selected.value ? draftOf(selected.value, e.resumeStart) : null
    },
    saving: () => busy.value,
})
const { changedOutside, reload } = outside

// Saving the listing is done when the step exists: nothing to mark or put on a calendar.
const savedStep = computed(() => selected.value?.kind === 'saved')

const locationUrl = computed(() => toSiteUrl(selected.value?.location ?? null)?.href ?? null)

/** An all-day step left on its day keeps its stored time (older and imported steps carry one). */
function withDraft(original: ApplicationTrackerStatus, d: StatusDraft): ApplicationTrackerStatus {
    const fields = draftFields(d)
    // A timed step whose time was cleared moves to midnight, so it completes and sorts as all-day.
    const sameDay =
        !fields.eventHasTime &&
        !original.eventHasTime &&
        original.eventDate &&
        d.eventDate === toDateInputValue(original.eventDate)
    return { ...original, ...fields, eventDate: sameDay ? original.eventDate : fields.eventDate }
}

const ordered = computed(() => [...props.statuses].sort(compareStatuses))

/** The pills under the rail; each opens the new event form with its status picked. */
const nextEvents = computed(() =>
    nextEventOptions(
        props.statuses,
        settingsStore.applicationStatusOptions,
        userStore.autoCompleteStatuses,
        props.now,
    ),
)

/** What the rail draws, with the step being edited or added previewing the
 *  draft where the handler will place it. */
const steps = computed(() => {
    const live = [...ordered.value]
    const e = editor.value
    const index = e.mode === 'edit' ? live.findIndex((s) => s.id === e.id) : -1
    const original = live[index]
    if (e.mode === 'edit' && original) {
        const drafted = withDraft(original, e.draft)
        // Mirrors the handler, so the preview's "done" matches what saving will show.
        const dayMoved =
            drafted.eventDate &&
            (!original.eventDate || !sameDay(drafted.eventDate, original.eventDate))
        const edited = dayMoved ? { ...drafted, eventDateSetAt: props.now } : drafted
        live.splice(index, 1)
        const redated =
            edited.eventDate && edited.eventDate.getTime() !== original.eventDate?.getTime()
        live.splice(redated ? dateSlot(live, edited.eventDate!) : index, 0, edited)
    }
    if (e.mode === 'add') {
        const fields = draftFields(e.draft)
        live.splice(newStepSlot(live, fields.eventDate), 0, {
            id: DRAFT_ID,
            objectCreated: props.now,
            eventDateSetAt: props.now,
            // Placed by the splice above and never sorted, so it needs no real key.
            position: '',
            compensation: null,
            compensationFromCompany: true,
            ...fields,
        })
    }
    return live.map((s) => ({
        id: s.id,
        title: s.title ?? (s.status || t('application.timelineDetails.newEvent')),
        date: s.eventDate
            ? formatEventDate(s.eventDate, props.now)
            : t('application.timelineDetails.noDate'),
        complete: isComplete(s),
        icon: s.icon,
        color: s.color,
    }))
})

const COMPLETION: Record<'done' | 'notDone', Record<'marked' | 'byDate' | 'plain', MessageKey>> = {
    done: {
        marked: 'application.timelineDetails.completion.happenedMarked',
        byDate: 'application.timelineDetails.completion.happenedByDate',
        plain: 'application.timelineDetails.completion.happened',
    },
    notDone: {
        marked: 'application.timelineDetails.completion.notHappenedMarked',
        byDate: 'application.timelineDetails.completion.notHappenedByDate',
        plain: 'application.timelineDetails.completion.notHappened',
    },
}

function completionText(status: ApplicationTrackerStatus) {
    const done = COMPLETION[isComplete(status) ? 'done' : 'notDone']
    if (status.completed !== null) return t(done.marked)
    return t(userStore.autoCompleteStatuses ? done.byDate : done.plain)
}

/** Back to the view panel, on the step given. */
function toView(id: string | null) {
    outside.closed()
    editor.value = { mode: 'view' }
    selectedId.value = id
}

// Nothing open at first: the panel takes room the page needs more.
function reset() {
    error.value = null
    toView(null)
}

watch(() => props.trackerId, reset, { immediate: true })

// Undo or a delete elsewhere can drop the step an open form is about; without
// this the rail stays locked with no Cancel to unlock it.
watch(
    () => {
        const e = editor.value
        return (e.mode === 'edit' || e.mode === 'pay') && !selected.value
    },
    (lost) => {
        if (!lost) return
        toView(null)
        // Shown when the step under an open edit or pay form goes away.
        error.value = t('application.timelineDetails.lostStep')
    },
)

function select(id: string) {
    if (editor.value.mode !== 'view') return
    error.value = null
    selectedId.value = selectedId.value === id ? null : id
}

function startAdd(picked?: ApplicationStatusOption) {
    error.value = null
    const fresh = newStatusDraft(props.now)
    // Today would land before a future-dated step; undated, it starts last.
    if (dateSlot(ordered.value, props.now) < ordered.value.length) fresh.eventDate = ''
    // With only Saved on the timeline, applying is almost always the next step.
    const applied = settingsStore.applicationStatusOptions.find((o) => o.kind === 'applied')
    const onlySaved = ordered.value.length === 1 && ordered.value[0]?.kind === 'saved'
    const preset = picked ?? (onlySaved ? applied : undefined)
    if (preset) {
        Object.assign(fresh, {
            status: preset.status,
            icon: preset.icon,
            color: preset.color,
            kind: preset.kind,
        })
    }
    // An ending is logged once it happened; by date, it wouldn't count undated or with auto-complete off.
    if (picked && isClosed(picked.kind)) fresh.completed = true
    // Opens on the resume already sent, so leaving it alone leaves the mark alone.
    const resumeStart = sentResumePick(applicationStore.documentsOf(props.trackerId))
    fresh.resumeSent = resumeStart
    outside.closed()
    editor.value = { mode: 'add', draft: fresh, start: JSON.stringify(fresh), resumeStart }
}

function startEdit(status: ApplicationTrackerStatus) {
    error.value = null
    const resumeStart = sentResumePick(applicationStore.documentsOf(props.trackerId))
    const opened = draftOf(status, resumeStart)
    outside.opened(opened)
    editor.value = {
        mode: 'edit',
        id: status.id,
        draft: opened,
        start: JSON.stringify(opened),
        resumeStart,
    }
}

function cancelDraft() {
    const e = editor.value
    error.value = null
    if (e.mode === 'edit') toView(e.id)
    else if (e.mode === 'add') toView(null)
}

/** Resolves to whether the action went through. */
async function run(action: () => Promise<void>) {
    busy.value = true
    error.value = null
    try {
        await action()
        return true
    } catch (err) {
        error.value = ipcErrorMessage(err)
        return false
    } finally {
        busy.value = false
    }
}

// --- Pay ----------------------------------------------------------------------

function payLine(pkg: Compensation) {
    const { base, total } = payHeadline(pkg)
    return [base, total].filter(Boolean).join(' · ') || t('application.timelineDetails.noFigures')
}

function startPay(status: ApplicationTrackerStatus) {
    error.value = null
    editor.value = { mode: 'pay', id: status.id }
}

function closePay() {
    const e = editor.value
    // A save that finishes after the step was lost must keep the lost-step message.
    if (e.mode !== 'pay') return
    error.value = null
    toView(e.id)
}

function savePay(
    status: ApplicationTrackerStatus,
    pay: ReturnType<typeof compensationFromDraft>,
    fromCompany: boolean,
) {
    return run(async () => {
        await applicationStore.setApplicationTrackerStatusPay(
            props.trackerId,
            status,
            pay,
            fromCompany,
        )
        closePay()
    })
}

function removePay(status: ApplicationTrackerStatus) {
    return run(async () => {
        await applicationStore.setApplicationTrackerStatusPay(props.trackerId, status, null, true)
        closePay()
    })
}

// --- Events -------------------------------------------------------------------

function saveDraft() {
    // Read before any await: the form can't be cancelled mid-save, but this
    // must not depend on that.
    const e = drafting.value
    const original = e?.mode === 'edit' ? selected.value : null
    if (!e || (e.mode === 'edit' && !original)) return Promise.resolve(false)
    const { resumeStart } = e
    // An edit saves only the fields the user changed, on top of the step as it is now.
    const current = original ? outside.rebased(e.draft).draft : e.draft
    return run(async () => {
        const fields = draftFields(current)
        let id: string
        let markedDone = fields.completed === true
        if (original) {
            id = original.id
            markedDone &&= original.completed !== true
            await applicationStore.updateApplicationTrackerStatus(
                props.trackerId,
                withDraft(original, current),
            )
        } else {
            id = await applicationStore.createApplicationTrackerStatus({
                ...fields,
                applicationTrackerId: props.trackerId,
                compensationId: null,
            })
        }
        // Lost mid-save: the lost-step watcher already cleared the selection.
        if (original && !props.statuses.some((s) => s.id === id)) return
        toView(id)
        if (markedDone) offerEarlier(id)
        // After the event, so a failed event save leaves Settings untouched.
        if (current.createStatus) await addStatusOption(current)
        if (takesResumeSent(current.kind)) await saveResumeSent(current.resumeSent, resumeStart)
    })
}

async function saveResumeSent(pick: ResumeSentPick | null, resumeStart: ResumeSentPick | null) {
    try {
        await applicationStore.setResumeSent(props.trackerId, pick, resumeStart)
    } catch (err) {
        const reason = ipcErrorMessage(err)
        throw new Error(t('application.timelineDetails.resumeSentFailed', { reason }), {
            cause: err,
        })
    }
}

// --- Unsaved drafts -----------------------------------------------------------

const payForm = useTemplateRef<InstanceType<typeof StatusPayForm>>('payForm')

/** An open event or pay form with changes, so the tab treats it as an edit. */
const dirty = computed(() => {
    if (editor.value.mode === 'pay') return !!payForm.value?.dirty
    const e = drafting.value
    return !!e && JSON.stringify(e.draft) !== e.start
})

/** Saves the open form for the tab's leave prompt. True when nothing was open. */
async function save(): Promise<boolean> {
    if (!dirty.value) return true
    if (editor.value.mode === 'pay') {
        const status = selected.value
        const v = payForm.value?.value()
        if (!status || !v) {
            error.value = payForm.value?.problem ?? t('application.timelineDetails.fixPay')
            return false
        }
        return savePay(status, v.pay, v.fromCompany)
    }
    if (!drafting.value?.draft.status.trim()) {
        error.value = t('application.timelineDetails.statusRequired')
        return false
    }
    return saveDraft()
}

function discard() {
    if (editor.value.mode === 'pay') closePay()
    // Guarded so discarding other sections leaves a view-panel error up.
    else if (drafting.value) cancelDraft()
}

defineExpose({ dirty, save, discard })

/** Adds a typed status to the user's options, unless one of that name exists. */
async function addStatusOption(typed: StatusDraft) {
    const name = typed.status.trim()
    const lower = name.toLowerCase()
    if (settingsStore.applicationStatusOptions.some((o) => o.status.toLowerCase() === lower)) return
    try {
        await settingsStore.createApplicationStatusOption({
            status: name,
            icon: typed.icon,
            color: typed.color,
            kind: typed.kind,
        })
    } catch (err) {
        const reason = ipcErrorMessage(err)
        throw new Error(t('application.timelineDetails.statusOptionFailed', { name, reason }), {
            cause: err,
        })
    }
}

function toggle(status: ApplicationTrackerStatus) {
    return run(async () => {
        const updated = await applicationStore.toggleApplicationTrackerStatusComplete(
            props.trackerId,
            status,
            props.now,
        )
        if (updated.completed) offerEarlier(updated.id)
    })
}

/** The step just marked done, whose earlier steps are offered once the popup is rendered. */
const offerAfter = ref<string | null>(null)

/** Offers to mark the earlier events that aren't done. Only after an explicit "yes". */
function offerEarlier(id: string) {
    offerAfter.value = id
}

// Post-flush, so the store update has reached `ordered` and the view panel holding the popup is mounted.
watch(
    offerAfter,
    (id) => {
        const popover = earlierPopover.value
        if (!id) return
        offerAfter.value = null
        // Left the view panel in the same tick (an edit opened): the offer goes with it.
        if (!popover) return
        const index = ordered.value.findIndex((s) => s.id === id)
        if (index === -1) return
        earlier.value = ordered.value.slice(0, index).filter((s) => !isComplete(s))
        if (earlier.value.length) popover.show()
    },
    { flush: 'post' },
)

function markEarlier() {
    const pending = earlier.value
    return run(async () => {
        try {
            await applicationStore.markApplicationTrackerStatusesComplete(props.trackerId, pending)
        } finally {
            // Closed on failure too, so the error under the panel is visible.
            earlierPopover.value?.hide()
        }
    })
}

const root = useTemplateRef<HTMLElement>('root')

function remove(status: ApplicationTrackerStatus) {
    return removeRowById(root.value, status.id, () =>
        run(async () => {
            await applicationStore.deleteApplicationTrackerStatus(props.trackerId, status.id)
            selectedId.value = null
        }),
    )
}

// --- Reordering ---------------------------------------------------------------

const confirmDialog = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirmDialog')

function dropStep(id: string, at: RailDrop) {
    const moving = ordered.value.find((s) => s.id === id)
    if (!moving) return
    const from = ordered.value.indexOf(moving)
    const others = ordered.value.filter((s) => s !== moving)
    const slot = others.findIndex((s) => s.id === at.id) + (at.after ? 1 : 0)
    if (slot === from) return
    return move(moving, others, slot)
}

const deviceStore = useDeviceSettingsStore()
const stepMenu = useTemplateRef<InstanceType<typeof ContextMenu>>('stepMenu')

/** The saved step an event on the rail is for; none while a form is open, when nothing moves. */
function stepOf(event: Event): string | null {
    if (editor.value.mode !== 'view' || busy.value) return null
    const step = (event.target as Element).closest<HTMLElement>('[data-step-id]')
    return step?.dataset.stepId ?? null
}

/** The step one place along the rail, to move past. */
function neighborOf(id: string, by: 1 | -1) {
    return ordered.value[ordered.value.findIndex((s) => s.id === id) + by]
}

/** The keyboard's drag: one place along the rail, the focus staying on the step. */
async function nudgeStep(id: string, by: 1 | -1) {
    const neighbor = neighborOf(id, by)
    if (!neighbor) return
    await dropStep(id, { id: neighbor.id, after: by === 1 })
    await nextTick()
    root.value?.querySelector<HTMLElement>(`[data-step-id="${CSS.escape(id)}"]`)?.focus()
}

function onRailKey(event: KeyboardEvent) {
    const id = stepOf(event)
    const binding = bindingFromEvent(event)
    if (!id || !binding) return
    const bindings = deviceStore.shortcutBindings
    const earlier = binding === bindings['applications.stepEarlier']
    if (!earlier && binding !== bindings['applications.stepLater']) return
    event.preventDefault()
    void nudgeStep(id, earlier ? -1 : 1)
}

function openStepMenu(event: MouseEvent) {
    const id = stepOf(event)
    if (!id) return
    const item = (label: string, by: 1 | -1) => ({
        label,
        disabled: !neighborOf(id, by),
        run: () => void nudgeStep(id, by),
    })
    void stepMenu.value?.open(event, [
        item(t('application.timelineRail.moveEarlier'), -1),
        item(t('application.timelineRail.moveLater'), 1),
    ])
}

/** A dated step dropped out of date order loses its date, after asking. */
async function move(
    moving: ApplicationTrackerStatus,
    others: ApplicationTrackerStatus[],
    slot: number,
) {
    const clearDate = !slotKeepsDateOrder(others, moving, slot)
    if (clearDate) {
        const yes = await confirmDialog.value?.ask({
            title: t('application.timelineDetails.confirmClearDate.title'),
            message: t('application.timelineDetails.confirmClearDate.message', {
                name: moving.title ?? moving.status,
                date: formatEventDate(moving.eventDate!, props.now),
            }),
            confirm: t('application.timelineDetails.confirmClearDate.confirm'),
            danger: true,
        })
        if (!yes) return
    }
    return run(() =>
        applicationStore.moveApplicationTrackerStatus(
            props.trackerId,
            moving.id,
            others[slot]?.id ?? null,
            clearDate,
        ),
    )
}
</script>

<style scoped>
.tw-panel {
    margin-top: 0.75rem;
    padding: 1rem;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-card);
    background: var(--color-paper);
    color: var(--color-ink);
}

.tw-delete :deep(.tw-btn:not(:disabled):hover) {
    color: var(--color-danger);
}

.tw-chip {
    display: inline-flex;
    align-items: center;
    padding: 0 0.5rem;
    border-radius: 9999px;
    font-size: 0.75rem;
    /* Toward ink: a raw palette color as text is under 4.5:1 (amber on white is 2:1). */
    color: color-mix(in srgb, var(--tw-chip) 60%, var(--color-ink));
    border: 1px solid color-mix(in srgb, var(--tw-chip) 45%, transparent);
    background: color-mix(in srgb, var(--tw-chip) 10%, transparent);
}
</style>
