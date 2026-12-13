<template>
    <!-- Native <dialog> like ConfirmDialog: focus trap, inert backdrop and Escape. -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(32rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        aria-labelledby="bug-report-heading"
    >
        <div class="flex flex-col gap-4 p-5">
            <div>
                <h2 id="bug-report-heading" class="text-lg font-semibold">
                    {{ $t('support.bugReportDialog.title') }}
                </h2>
                <p class="text-ink-soft m-0 text-sm">
                    {{ $t('support.bugReportDialog.intro') }}
                </p>
            </div>

            <p
                v-if="details.state.value.status === 'failed'"
                role="alert"
                class="text-danger m-0 text-sm"
            >
                {{ details.state.value.error }}
            </p>

            <ul class="m-0 flex list-none flex-col gap-3 p-0">
                <li class="flex items-center justify-between gap-3">
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('support.bugReportDialog.issueHint') }}
                    </p>
                    <AppButton
                        :href="issueUrl ?? undefined"
                        target="_blank"
                        rel="noopener noreferrer"
                        variant="flat"
                        color="primary"
                        size="small"
                        class="flex-none"
                        :disabled="!issueUrl"
                        :loading="details.state.value.status === 'loading'"
                    >
                        <IconExternal class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        {{ $t('support.bugReportDialog.openIssue') }}
                    </AppButton>
                </li>
                <li class="flex items-center justify-between gap-3">
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('support.bugReportDialog.copyHint') }}
                    </p>
                    <AppButton
                        variant="tonal"
                        size="small"
                        class="flex-none"
                        :disabled="details.state.value.status !== 'done'"
                        @click="copy"
                    >
                        <IconCopy class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        {{ $t('support.bugReportDialog.copy') }}
                    </AppButton>
                </li>
                <li class="flex items-center justify-between gap-3">
                    <p class="text-ink-soft m-0 text-sm">
                        {{ $t('support.bugReportDialog.saveHint') }}
                    </p>
                    <AppButton
                        variant="tonal"
                        size="small"
                        class="flex-none"
                        :loading="saving.busy.value"
                        @click="save"
                    >
                        <IconFileZipper class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        {{ $t('support.bugReportDialog.save') }}
                    </AppButton>
                </li>
            </ul>

            <p v-if="saving.error.value" role="alert" class="text-danger m-0 text-sm">
                {{ saving.error.value }}
            </p>
            <p v-else-if="status" role="status" class="text-ink-soft m-0 text-sm">{{ status }}</p>

            <div class="flex justify-end">
                <AppButton variant="text" size="small" @click="dialog?.close()">
                    {{ $t('common.close') }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// The sidebar's "Report a bug" (sc-86). Main builds and scrubs everything; this only
// picks how it leaves. The issue link goes out through the window's link guard.
import { computed, ref, useTemplateRef } from 'vue'

import IconCopy from '../../assets/icons/copy.svg?component'
import IconFileZipper from '../../assets/icons/file-zipper.svg?component'
import IconExternal from '../../assets/icons/arrow-up-right-from-square.svg?component'
import { useBusy } from '../../composables/busy'
import { useRequest } from '../../composables/request'
import { t } from '../../i18n'
import { bugReportText, bugReportUrl, type BugReportDetails } from '../../shared/bugReport'
import AppButton from '../ui/AppButton.vue'

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const details = useRequest<BugReportDetails>()
const saving = useBusy()
const status = ref<string | null>(null)

const issueUrl = computed(() =>
    details.state.value.status === 'done'
        ? bugReportUrl(details.state.value.value.diagnostics)
        : null,
)

/** Reads the details fresh each time, so the log lines are the latest. */
function open() {
    if (!dialog.value || dialog.value.open) return
    status.value = null
    saving.error.value = null
    dialog.value.showModal()
    void details.run(undefined, () => window.api.getBugReportDetails())
}

async function copy() {
    if (details.state.value.status !== 'done') return
    try {
        await navigator.clipboard.writeText(bugReportText(details.state.value.value))
        status.value = t('support.bugReportDialog.copied')
    } catch {
        status.value = t('support.bugReportDialog.copyFailed')
    }
}

async function save() {
    status.value = null
    let saved = false
    await saving.run(async () => {
        saved = await window.api.saveBugReport()
    })
    if (saved) status.value = t('support.bugReportDialog.saved')
}

defineExpose({ open })
</script>
