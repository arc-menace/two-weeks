<template>
    <!-- Native <dialog> like ConfirmDialog: focus trap, inert backdrop and Escape. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        :aria-describedby="`${titleId}-message`"
        class="bg-raised text-ink m-auto w-[min(28rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        @close="settle(false)"
    >
        <div v-if="!asked.active" class="flex flex-col gap-4 p-5">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('application.finishedSearchDialog.noSearchTitle') }}
            </h2>
            <p :id="`${titleId}-message`" class="text-ink-soft text-sm">
                {{ $t('application.finishedSearchDialog.noSearchMessage') }}
            </p>
            <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>

            <div class="flex flex-wrap justify-end gap-2">
                <AppButton variant="text" size="small" :disabled="busy" @click="choose(false)">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    :loading="busy"
                    @click="switchSearch"
                >
                    {{ $t('application.finishedSearchDialog.startSearch') }}
                </AppButton>
            </div>
        </div>
        <div v-else-if="finished" class="flex flex-col gap-4 p-5">
            <h2 :id="titleId" class="text-lg font-semibold">
                {{ $t('application.finishedSearchDialog.finishedTitle', { name: finished.name }) }}
            </h2>
            <p :id="`${titleId}-message`" class="text-ink-soft text-sm">
                {{
                    open
                        ? $t('application.finishedSearchDialog.endedSwitch', {
                              date: endedLabel,
                              name: open.name,
                          })
                        : $t('application.finishedSearchDialog.endedStart', { date: endedLabel })
                }}
            </p>
            <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>

            <div class="flex flex-wrap justify-end gap-2">
                <AppButton variant="text" size="small" :disabled="busy" @click="choose(false)">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton variant="text" size="small" :disabled="busy" @click="choose(true)">
                    {{ $t('application.finishedSearchDialog.addAnyway') }}
                </AppButton>
                <AppButton
                    variant="flat"
                    color="primary"
                    size="small"
                    :loading="busy"
                    @click="switchSearch"
                >
                    {{
                        open
                            ? $t('application.finishedSearchDialog.switchTo', { name: open.name })
                            : $t('application.finishedSearchDialog.startNew')
                    }}
                </AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// Asked before Add when there is no search or the current one has an end date.
// Resolves true when Add should open, in whichever search is current by then.
import { computed, ref, shallowRef, useId, useTemplateRef } from 'vue'

import { formatEventDate } from '../../composables/eventDate'
import { ipcErrorMessage } from '../../composables/ipcError'
import { confirmLeave } from '../../composables/leaveGuard'
import { sortJobSearches } from '../../shared/jobSearch'
import { useJobSearchStore } from '../../store/jobSearches'
import AppButton from '../ui/AppButton.vue'

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const jobSearchStore = useJobSearchStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const busy = ref(false)
const error = ref<string | null>(null)

const searches = () => ({
    active: jobSearchStore.activeJobSearch,
    open: sortJobSearches(jobSearchStore.jobSearches).find((s) => !s.endDate) ?? null,
})
/** As they were when asked: switching changes them while this is still fading out. */
const asked = shallowRef(searches())
const finished = computed(() => (asked.value.active?.endDate ? asked.value.active : null))
const open = computed(() => asked.value.open)
const endedLabel = computed(() =>
    finished.value?.endDate ? formatEventDate(finished.value.endDate, new Date()) : '',
)

let resolve: ((add: boolean) => void) | null = null

function settle(add: boolean) {
    resolve?.(add)
    resolve = null
}

function choose(add: boolean) {
    settle(add)
    dialog.value?.close()
}

/** Unsaved edits on the current search's tabs get their prompt first. */
async function switchSearch() {
    if (busy.value) return
    busy.value = true
    error.value = null
    try {
        if (!(await confirmLeave())) return
        if (open.value) await jobSearchStore.setActiveJobSearch(open.value.id)
        else await jobSearchStore.startJobSearch()
        choose(true)
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

/** True straight away when the current search is open. */
function ask(): Promise<boolean> {
    asked.value = searches()
    if (asked.value.active && !finished.value) return Promise.resolve(true)
    settle(false)
    error.value = null
    dialog.value?.showModal()
    return new Promise((r) => (resolve = r))
}

defineExpose({ ask })
</script>
