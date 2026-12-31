<template>
    <!-- Native <dialog> like ConfirmDialog: focus trap, inert backdrop and Escape. It only fades:
         a scaled box would hold the fixed confetti inside itself. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(30rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card); scale: none"
        aria-labelledby="offer-accepted-heading"
        @close="onClose"
    >
        <div v-if="tracker" class="flex flex-col gap-4 p-5">
            <div class="flex items-center gap-3">
                <CompanyLogo v-if="company" :company="company" :size="48" />
                <div class="min-w-0">
                    <h2 id="offer-accepted-heading" class="text-lg font-semibold">
                        {{ $t('application.offerAcceptedDialog.title') }}
                    </h2>
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('application.offerAcceptedDialog.accepted') }}
                    </p>
                </div>
            </div>

            <div class="border-line rounded-lg border-[1px] border-solid px-3 py-2">
                <p class="m-0 font-semibold">
                    {{
                        tracker.jobListing.jobTitle ||
                        $t('application.offerAcceptedDialog.untitledJob')
                    }}
                </p>
                <p class="text-ink-soft m-0 text-sm">
                    {{ company?.name || $t('application.offerAcceptedDialog.unknownCompany') }}
                </p>
                <p v-if="pay" class="m-0 mt-1 text-sm">{{ pay }}</p>
            </div>

            <p v-if="soFar" class="text-ink-soft m-0 text-sm">{{ soFar }}</p>
            <p v-if="error" role="alert" class="text-danger m-0 text-sm">{{ error }}</p>

            <div class="flex flex-wrap justify-end gap-2">
                <AppButton
                    :variant="canFinish ? 'text' : 'flat'"
                    :color="canFinish ? undefined : 'primary'"
                    size="small"
                    :disabled="busy"
                    @click="dialog?.close()"
                >
                    {{ $t('common.close') }}
                </AppButton>
                <AppButton
                    v-if="canFinish"
                    variant="flat"
                    color="primary"
                    size="small"
                    :loading="busy"
                    @click="finish"
                >
                    {{ $t('application.offerAcceptedDialog.finishSearch') }}
                </AppButton>
            </div>

            <div class="border-line flex flex-col gap-2 border-0 border-t-[1px] border-solid pt-4">
                <p class="text-ink-soft m-0 text-sm">
                    {{ $t('application.offerAcceptedDialog.support') }}
                </p>
                <SupportLinks />
            </div>
        </div>
        <canvas ref="canvas" class="pointer-events-none fixed inset-0 h-full w-full" />
    </dialog>
</template>

<script setup lang="ts">
// Opens when the applications store's `celebrating` names a tracker: a step
// just became a done "accepted" one (see celebrateIfAccepted).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

import CompanyLogo from '../company/CompanyLogo.vue'
import SupportLinks from '../support/SupportLinks.vue'
import { afterFade } from '../../composables/afterFade'
import { launchConfetti } from '../../composables/confetti'
import { ipcErrorMessage } from '../../composables/ipcError'
import { prefersReducedMotion } from '../../composables/reducedMotion'
import { startOfDay } from '../../shared/applicationStats'
import { payHeadline, summaryCompensation } from '../../shared/compensation'
import { searchSoFar } from '../../shared/jobSearch'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useJobSearchStore } from '../../store/jobSearches'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'
import { formatNumber, t } from '../../i18n'

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()
const jobSearchStore = useJobSearchStore()
const userStore = useUserStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const busy = ref(false)
const error = ref<string | null>(null)
const finishing = ref(false)
let stopConfetti: (() => void) | null = null

const tracker = computed(
    () =>
        applicationStore.applicationTrackers.find((t) => t.id === applicationStore.celebrating) ??
        null,
)
const company = computed(() => companyStore.companyOf(tracker.value?.jobListing.company))
const search = computed(() => {
    const id = tracker.value?.jobSearchId
    return jobSearchStore.jobSearches.find((s) => s.id === id) ?? null
})
// Kept while finishing, so the button doesn't vanish as the dialog closes.
const canFinish = computed(() => !!search.value && (!search.value.endDate || finishing.value))

const pay = computed(() => {
    if (!tracker.value) return null
    const summary = summaryCompensation(tracker.value, userStore.autoCompleteStatuses)
    if (!summary) return null
    const { base, total } = payHeadline(summary.compensation)
    return [base, total].filter(Boolean).join(' · ') || null
})

const soFar = computed(() => {
    if (!search.value) return null
    const { days, applications } = searchSoFar(
        search.value,
        applicationStore.applicationTrackers,
        new Date(),
    )
    return t('application.offerAcceptedDialog.soFar', {
        name: search.value.name,
        days: t('application.offerAcceptedDialog.days', { count: formatNumber(days) }, days),
        applications: t(
            'application.offerAcceptedDialog.applications',
            { count: formatNumber(applications) },
            applications,
        ),
    })
})

async function show(id: string | null) {
    if (!id || !dialog.value || dialog.value.open) return
    error.value = null
    finishing.value = false
    stopConfetti?.()
    dialog.value.showModal()
    await nextTick()
    if (canvas.value && !prefersReducedMotion()) stopConfetti = launchConfetti(canvas.value)
}
watch(() => applicationStore.celebrating, show)
onMounted(() => show(applicationStore.celebrating))

function onClose() {
    afterFade(dialog.value, () => {
        stopConfetti?.()
        stopConfetti = null
        applicationStore.celebrating = null
    })
}
onBeforeUnmount(() => stopConfetti?.())

/** Ends the search today. Other open applications stay as they are. */
async function finish() {
    if (!search.value || busy.value) return
    busy.value = true
    finishing.value = true
    error.value = null
    try {
        await jobSearchStore.updateJobSearch({ ...search.value, endDate: startOfDay(new Date()) })
        dialog.value?.close()
    } catch (err) {
        finishing.value = false
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}
</script>
