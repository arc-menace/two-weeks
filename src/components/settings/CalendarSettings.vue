<template>
    <section class="flex items-center justify-between gap-4">
        <p class="text-ink-soft min-w-0 text-sm">
            {{ $t('settings.calendarSettings.intro') }}
        </p>
        <SelectField
            id="settings-calendar-target"
            v-model="target"
            :aria-label="$t('settings.calendarSettings.defaultCalendar')"
            :options="TARGET_OPTIONS"
            class="w-48 flex-none"
        />
    </section>

    <section v-if="target === 'custom'" class="flex flex-col gap-3">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">
                {{ $t('settings.calendarSettings.customLink') }}
            </h3>
            <p class="text-ink-soft mt-0.5 text-sm">
                {{ $t('settings.calendarSettings.customLinkHint') }}
            </p>
        </div>
        <TextField
            id="settings-calendar-custom-link"
            v-model="link"
            :label="$t('settings.calendarSettings.link')"
            :placeholder="LINK_EXAMPLE"
            class="max-w-xl"
            :error="linkError"
        />
        <dl class="m-0 grid max-w-xl grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            <template v-for="p in PLACEHOLDERS" :key="p.name">
                <dt class="text-ink font-mono">{{ p.token }}</dt>
                <dd class="text-ink-soft m-0">{{ p.about }}</dd>
            </template>
        </dl>
    </section>
</template>

<script setup lang="ts">
// The link waits for a pause in typing so a half-typed template isn't saved or flagged.
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import {
    CALENDAR_PLACEHOLDERS,
    CALENDAR_TARGETS,
    CALENDAR_TARGET_LABELS,
    customLinkProblem,
    isCalendarTarget,
} from '../../shared/calendar'
import { showIfFailed } from '../../composables/failureNotice'
import { useUserStore } from '../../store/user'
import { tm } from '../../i18n'

const SAVE_DELAY_MS = 500

// A URL, the same in every language, so it stays out of the catalog.
const LINK_EXAMPLE = 'https://calendar.example.com/new?title={title}&start={start}'

// Braced here: a brace inside a template interpolation ends it early.
const PLACEHOLDERS = CALENDAR_PLACEHOLDERS.map((p) => ({ ...p, token: `{${p.name}}` }))

const TARGET_OPTIONS = CALENDAR_TARGETS.map((t) => ({ value: t, label: CALENDAR_TARGET_LABELS[t] }))

const userStore = useUserStore()

const target = computed({
    get: () => userStore.user?.calendarTarget ?? 'ics',
    set: (value: string) => {
        if (isCalendarTarget(value)) showIfFailed(userStore.updateUser({ calendarTarget: value }))
    },
})

const link = ref<string | number | null>(userStore.user?.calendarCustomLink ?? '')
const linkText = computed(() => String(link.value ?? '').trim())

/** Blank is allowed: it clears the link, and the button falls back to the file. */
const linkError = computed(() => {
    const problem = linkText.value ? customLinkProblem(linkText.value) : null
    return problem ? tm(problem) : undefined
})

let pending: ReturnType<typeof setTimeout> | null = null

function save() {
    pending = null
    if (linkError.value) return
    const text = linkText.value || null
    if (text !== (userStore.user?.calendarCustomLink ?? null))
        showIfFailed(userStore.updateUser({ calendarCustomLink: text }))
}

watch(link, () => {
    if (pending) clearTimeout(pending)
    pending = setTimeout(save, SAVE_DELAY_MS)
})

// Leaving the page mid-pause still saves what was typed.
onBeforeUnmount(() => {
    if (!pending) return
    clearTimeout(pending)
    save()
})
</script>
