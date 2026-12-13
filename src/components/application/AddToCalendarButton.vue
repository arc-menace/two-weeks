<template>
    <div class="inline-flex flex-col items-start">
        <div class="inline-flex items-center">
            <AppButton
                :variant="compact ? 'text' : 'tonal'"
                size="small"
                :icon="compact"
                :density="compact ? 'comfortable' : undefined"
                :loading="busy"
                :aria-label="
                    compact
                        ? $t('application.addToCalendarButton.addToCalendarNamed', {
                              calendar: CALENDAR_TARGET_LABELS[target],
                          })
                        : undefined
                "
                :title="
                    $t('application.addToCalendarButton.addTo', {
                        calendar: CALENDAR_TARGET_LABELS[target],
                    })
                "
                class="tw-split-main"
                @click="add(target)"
            >
                <IconCalendarPlus
                    :class="compact ? 'h-3.5 w-3.5' : 'me-1.5 h-3 w-3'"
                    aria-hidden="true"
                />
                <template v-if="!compact">{{
                    $t('application.addToCalendarButton.addToCalendar')
                }}</template>
            </AppButton>
            <AppButton
                :variant="compact ? 'text' : 'tonal'"
                size="small"
                :icon="compact"
                :density="compact ? 'comfortable' : undefined"
                :disabled="busy"
                :aria-label="$t('application.addToCalendarButton.chooseCalendar')"
                :popovertarget="menuId"
                :style="{ anchorName: `--${menuId}` }"
                class="tw-split-more"
            >
                <IconChevronDown class="h-2.5 w-2.5" aria-hidden="true" />
            </AppButton>
        </div>
        <AnchoredPopover :id="menuId" ref="menu" :anchor="`--${menuId}`" class="w-56 p-1">
            <div role="menu" class="flex flex-col">
                <button
                    v-for="choice in choices"
                    :key="choice"
                    type="button"
                    role="menuitem"
                    class="text-ink hover:bg-surface flex w-full cursor-pointer items-center rounded-md border-none bg-transparent px-2 py-1.5 text-start text-sm"
                    @click="choose(choice)"
                >
                    {{ CALENDAR_TARGET_LABELS[choice] }}
                    <span v-if="choice === target" class="text-ink-faint ms-auto ps-2 text-xs">
                        {{ $t('application.addToCalendarButton.default') }}
                    </span>
                </button>
            </div>
        </AnchoredPopover>
        <p v-if="message" class="mt-1 text-xs" :class="failed ? 'text-danger' : 'text-ink-soft'">
            {{ message }}
        </p>
    </div>
</template>

<script setup lang="ts">
// Export only (sc-390): the default target takes one click, so the menu holds the rest.
import { computed, ref, useId, useTemplateRef } from 'vue'

import AnchoredPopover from '../ui/AnchoredPopover.vue'
import IconCalendarPlus from '../../assets/icons/calendar-plus.svg?component'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import { ipcErrorMessage } from '../../composables/ipcError'
import { t } from '../../i18n'
import type { ApplicationTracker, ApplicationTrackerStatus } from '../../models'
import {
    CALENDAR_TARGETS,
    CALENDAR_TARGET_LABELS,
    calendarEventFor,
    calendarLinkUrl,
    type CalendarTarget,
} from '../../shared/calendar'
import { useJournalStore } from '../../store/journal'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'

const props = withDefaults(
    defineProps<{
        status: ApplicationTrackerStatus
        tracker: ApplicationTracker
        /** Icon only, for a row with no room for the label. */
        compact?: boolean
    }>(),
    { compact: false },
)

const userStore = useUserStore()
const journalStore = useJournalStore()

const menuId = `calendar-menu-${useId()}`
const menu = useTemplateRef<InstanceType<typeof AnchoredPopover>>('menu')

const customLink = computed(() => userStore.user?.calendarCustomLink ?? null)

/** Custom link is offered only once Settings has one. */
const choices = computed(() =>
    CALENDAR_TARGETS.filter((c) => c !== 'custom' || customLink.value !== null),
)

/** The user's pick, or the file when it is a custom link that isn't set. */
const target = computed<CalendarTarget>(() => {
    const picked = userStore.user?.calendarTarget ?? 'ics'
    return choices.value.includes(picked) ? picked : 'ics'
})

const busy = ref(false)
const message = ref<string | null>(null)
const failed = ref(false)

function show(text: string | null, isError = false) {
    message.value = text
    failed.value = isError
}

function choose(choice: CalendarTarget) {
    menu.value?.hide()
    return add(choice)
}

async function add(choice: CalendarTarget) {
    show(null)
    if (choice === 'ics') return openFile()
    const event = calendarEventFor(props.status, props.tracker, journalStore.contacts)
    if (!event) return show(t('application.addToCalendarButton.needsDate'), true)
    const url = calendarLinkUrl(choice, event, customLink.value)
    if (!url) return show(t('application.addToCalendarButton.badCustomLink'), true)
    window.open(url, '_blank')
}

async function openFile() {
    busy.value = true
    try {
        const result = await window.api.openCalendarFile(props.status.id)
        if (result === 'saved') show(t('application.addToCalendarButton.saved'))
    } catch (err) {
        show(ipcErrorMessage(err), true)
    } finally {
        busy.value = false
    }
}
</script>

<style scoped>
.tw-split-main:not(.tw-btn--icon) {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
}

.tw-split-more:not(.tw-btn--icon) {
    min-width: 0;
    padding-inline: 0.5rem;
    margin-inline-start: 1px;
    border-start-start-radius: 0;
    border-end-start-radius: 0;
}
</style>
