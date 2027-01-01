<template>
    <section class="flex flex-col gap-3">
        <ul class="m-0 flex list-none flex-col gap-4 p-0">
            <li v-for="check in VALIDATION_CHECKS" :key="check.id" class="flex flex-col gap-2">
                <div class="tw-setting-row flex items-start justify-between gap-4">
                    <div class="min-w-0">
                        <h3 class="text-base font-semibold">{{ check.label }}</h3>
                        <p v-if="check.description" class="text-ink-soft mt-0.5 text-sm">
                            {{ check.description }}
                        </p>
                    </div>
                    <ToggleSwitch
                        :model-value="!disabled.includes(check.id)"
                        :label="check.label"
                        class="mt-1"
                        @update:model-value="(on) => setEnabled(check.id, on)"
                    />
                </div>
                <TextField
                    v-if="check.id === 'pages' && !disabled.includes('pages')"
                    id="settings-resume-max-pages"
                    v-model="maxPages"
                    type="number"
                    :label="$t('settings.resumeValidationSettings.pageLimit')"
                    :suffix="$t('settings.resumeValidationSettings.pages')"
                    input-class="w-20"
                    min="1"
                    :max="MAX_PAGE_LIMIT"
                    :error="pagesError"
                />
                <TextField
                    v-if="check.id === 'fileSize' && !disabled.includes('fileSize')"
                    id="settings-resume-max-size"
                    v-model="maxFileSizeKb"
                    type="number"
                    :label="$t('settings.resumeValidationSettings.sizeLimit')"
                    :suffix="$t('settings.resumeValidationSettings.kb')"
                    input-class="w-24"
                    min="1"
                    :max="MAX_FILE_SIZE_LIMIT_KB"
                    :error="sizeError"
                />
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
// Which resume checks run and their limits (sc-368). Written straight through
// like the page's other switches; the limits keep their own copy so an invalid
// value can sit in the field without being saved.
import { computed, ref, watch } from 'vue'

import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import {
    DEFAULT_VALIDATION_SETTINGS,
    MAX_FILE_SIZE_LIMIT_KB,
    MAX_PAGE_LIMIT,
    VALIDATION_CHECKS,
    isValidFileSizeLimit,
    isValidPageLimit,
    type ResumeValidationChange,
    resumeValidationPatch,
    type ValidationCheckId,
} from '../../shared/resumeValidation'
import { showIfFailed } from '../../composables/failureNotice'
import { useUserStore } from '../../store/user'
import { formatNumber, t } from '../../i18n'

const userStore = useUserStore()

const settings = computed(() => userStore.user?.resumeValidation ?? DEFAULT_VALIDATION_SETTINGS)
const disabled = computed(() => settings.value.disabled)

function setEnabled(id: ValidationCheckId, on: boolean) {
    showIfFailed(
        userStore.updateUser({ resumeValidation: resumeValidationPatch({ checks: { [id]: on } }) }),
    )
}

const maxPages = ref<string | number | null>(settings.value.maxPages)
const maxFileSizeKb = ref<string | number | null>(settings.value.maxFileSizeKb)

// Ungrouped, like the number the field takes
const pagesError = computed(() =>
    isValidPageLimit(maxPages.value)
        ? undefined
        : t('settings.resumeValidationSettings.pagesError', {
              max: formatNumber(MAX_PAGE_LIMIT, { useGrouping: false }),
          }),
)
const sizeError = computed(() =>
    isValidFileSizeLimit(maxFileSizeKb.value)
        ? undefined
        : t('settings.resumeValidationSettings.sizeError', {
              max: formatNumber(MAX_FILE_SIZE_LIMIT_KB, { useGrouping: false }),
          }),
)

watch([maxPages, maxFileSizeKb], ([pages, size]) => {
    if (!isValidPageLimit(pages) || !isValidFileSizeLimit(size)) return
    // Only the limit that changed, so one saved elsewhere meanwhile isn't overwritten.
    const change: ResumeValidationChange = {}
    if (Number(pages) !== settings.value.maxPages) change.maxPages = Number(pages)
    if (Number(size) !== settings.value.maxFileSizeKb) change.maxFileSizeKb = Number(size)
    if (Object.keys(change).length)
        showIfFailed(userStore.updateUser({ resumeValidation: resumeValidationPatch(change) }))
})
</script>
