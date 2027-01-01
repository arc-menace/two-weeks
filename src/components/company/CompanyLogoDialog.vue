<template>
    <!-- Native <dialog> like ConfirmDialog: focus trap, inert backdrop and Escape come with showModal(). -->
    <dialog
        ref="dialog"
        class="bg-raised text-ink m-auto w-[min(28rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        style="border-radius: var(--radius-card); box-shadow: var(--shadow-card)"
        :aria-label="$t('pages.companyDetails.logoDialog.title')"
        @keydown="onKeydown"
        @cancel="onCancel"
        @close="afterFade(dialog, reset)"
    >
        <div class="flex flex-col gap-4 p-5">
            <div class="flex items-center gap-4">
                <ImageOrMonogram
                    :src="shownSrc"
                    :name="company.name"
                    :alt="$t('company.logo.alt', { name: company.name })"
                    :size="72"
                />
                <div class="flex min-w-0 flex-1 flex-col gap-2">
                    <p class="text-sm break-words text-ink-soft">{{ status }}</p>
                    <div class="flex items-center gap-1">
                        <AppButton
                            icon
                            variant="text"
                            size="small"
                            :loading="running === 'find'"
                            :disabled="busy || !company.url"
                            :aria-label="findLabel"
                            :title="findLabel"
                            @click="find"
                        >
                            <IconRefresh class="h-4 w-4" aria-hidden="true" />
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :loading="running === 'choose'"
                            :disabled="busy"
                            @click="choose"
                        >
                            {{ $t('pages.companyDetails.logoDialog.select') }}
                        </AppButton>
                        <AppButton
                            v-if="shownSrc"
                            icon
                            variant="text"
                            size="small"
                            color="error"
                            :disabled="busy"
                            :aria-label="$t('common.remove')"
                            :title="$t('common.remove')"
                            @click="remove"
                        >
                            <IconTrash class="h-4 w-4" aria-hidden="true" />
                        </AppButton>
                    </div>
                </div>
            </div>

            <!-- The mouse's shortcut to Select; keyboard users have the button. -->
            <div
                class="flex h-24 items-center justify-center rounded-lg border-2 border-dashed px-4 text-center text-sm text-ink-soft"
                :class="dragging ? 'border-brand-500 bg-brand-500/10' : 'border-line'"
                data-testid="logo-drop-zone"
                @dragenter.prevent="dragging = !busy"
                @dragover.prevent="onDragOver"
                @dragleave="dragging = false"
                @drop.prevent="onDrop"
            >
                {{
                    running === 'drop'
                        ? $t('pages.companyDetails.logo.reading')
                        : $t('pages.companyDetails.logoDialog.dropHere')
                }}
            </div>

            <div class="flex justify-end gap-2">
                <AppButton variant="text" size="small" @click="dialog?.close()">
                    {{ $t('common.cancel') }}
                </AppButton>
                <AppButton
                    color="primary"
                    size="small"
                    :loading="running === 'save'"
                    :disabled="busy && running !== 'save'"
                    @click="done"
                >
                    {{ $t('common.done') }}
                </AppButton>
            </div>
        </div>
        <ConfirmDialog ref="discardConfirm" />
    </dialog>
</template>

<script setup lang="ts">
// Find, select, drop and remove only change what the modal shows; Done saves it and Cancel
// leaves the logo as it was. Main holds a found or chosen image until then (images/logoDraft.ts).
import { computed, ref, useTemplateRef } from 'vue'

import IconRefresh from '../../assets/icons/arrows-rotate.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { afterFade } from '../../composables/afterFade'
import { useEscapeDiscard } from '../../composables/escapeDiscard'
import { ipcErrorMessage } from '../../composables/ipcError'
import { formatNumber, t } from '../../i18n'
import type { Company } from '../../models'
import { logoState, type CompanyLogoDraft } from '../../shared/companyLogo'
import { companyPlatformOf } from '../../shared/companyPlatform'
import { imageAssetSrc, MAX_PICKED_IMAGE_BYTES } from '../../shared/imageAsset'
import { useCompanyStore } from '../../store/companies'
import AppButton from '../ui/AppButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import ImageOrMonogram from '../ui/ImageOrMonogram.vue'

const props = defineProps<{ company: Company }>()

const companyStore = useCompanyStore()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')

/** What Done would save: a held image, the logo removed, or null for no change. */
type Pending = { kind: 'image'; draft: CompanyLogoDraft } | { kind: 'remove' }
const pending = ref<Pending | null>(null)
/** The last lookup found nothing, so the status can say why. */
const missed = ref<{ blocked: boolean } | null>(null)
const error = ref<string | null>(null)
const dragging = ref(false)

/** Only the pressed control spins; the rest go disabled, as each replaces what Done saves. */
type Action = 'find' | 'choose' | 'drop' | 'save'
const running = ref<Action | null>(null)
const busy = computed(() => running.value !== null)

const { onKeydown, onCancel } = useEscapeDiscard({
    dirty: () => pending.value !== null,
    busy: () => busy.value,
})

function reset() {
    pending.value = null
    missed.value = null
    error.value = null
    dragging.value = false
}

const savedSrc = computed(() =>
    props.company.logoFileName ? imageAssetSrc(props.company.logoFileName) : null,
)
const shownSrc = computed(() => {
    if (pending.value?.kind === 'image') return pending.value.draft.src
    if (pending.value?.kind === 'remove') return null
    return savedSrc.value
})

const findLabel = computed(() =>
    savedSrc.value || pending.value?.kind === 'image'
        ? t('pages.companyDetails.findLogoAgain')
        : t('pages.companyDetails.findLogo'),
)

async function run(name: Action, action: () => Promise<void>) {
    if (busy.value) return
    running.value = name
    error.value = null
    try {
        await action()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        running.value = null
    }
}

function hold(draft: CompanyLogoDraft) {
    pending.value = { kind: 'image', draft }
    missed.value = null
}

const find = () =>
    run('find', async () => {
        const found = await companyStore.draftCompanyLogoFromSite(props.company.id)
        if (found.draft) hold(found.draft)
        else missed.value = { blocked: found.blocked }
    })

const choose = () =>
    run('choose', async () => {
        const draft = await companyStore.pickCompanyLogo(props.company.id)
        if (draft) hold(draft)
    })

function remove() {
    // Removing an image that was never saved just puts the saved state back.
    pending.value = savedSrc.value ? { kind: 'remove' } : null
    missed.value = null
    error.value = null
}

function onDragOver(event: DragEvent) {
    if (event.dataTransfer) event.dataTransfer.dropEffect = busy.value ? 'none' : 'copy'
}

const megabytes = (bytes: number) =>
    formatNumber(bytes / 1024 / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function onDrop(event: DragEvent) {
    dragging.value = false
    const file = event.dataTransfer?.files[0]
    if (!file || busy.value) return
    // Main checks too; this keeps a huge file from crossing IPC just to be refused.
    if (file.size > MAX_PICKED_IMAGE_BYTES) {
        error.value = t('errors.images.imageStore.tooLarge.logo', {
            size: megabytes(file.size),
            limit: megabytes(MAX_PICKED_IMAGE_BYTES),
        })
        return
    }
    void run('drop', async () => {
        const bytes = new Uint8Array(await file.arrayBuffer())
        hold(await companyStore.dropCompanyLogo(props.company.id, bytes))
    })
}

function done() {
    const choice = pending.value
    if (!choice) return dialog.value?.close()
    void run('save', async () => {
        if (choice.kind === 'image') {
            await companyStore.saveCompanyLogo(props.company.id, choice.draft.token)
        } else {
            await companyStore.clearCompanyLogo(props.company.id)
        }
        dialog.value?.close()
    })
}

/** Says where the shown logo came from, and — the case worth explaining —
 *  why a lookup changed nothing when it came back empty. */
const status = computed(() => {
    if (error.value) return error.value
    const current = props.company
    if (running.value === 'find') return t('pages.companyDetails.logo.looking')
    if (running.value === 'choose') return t('pages.companyDetails.logo.waiting')
    if (running.value === 'drop') return t('pages.companyDetails.logo.reading')
    if (running.value === 'save') return t('pages.companyDetails.logo.saving')
    const foundOn = () => t('pages.companyDetails.logo.foundOn', { url: current.url ?? '' })
    /** Why a lookup found nothing: the url is a page on another platform, the site refused, or it has no logo. */
    const notFound = (blocked: boolean) => {
        const platform = companyPlatformOf(current.url, current.name)
        if (platform) return t('pages.companyDetails.logo.platform', { platform })
        if (blocked) return t('pages.companyDetails.logo.blocked')
        return t('pages.companyDetails.logo.notFound')
    }
    if (missed.value) return notFound(missed.value.blocked)
    if (pending.value?.kind === 'image') {
        return pending.value.draft.source === 'site'
            ? foundOn()
            : t('pages.companyDetails.logo.chosen')
    }
    if (pending.value?.kind === 'remove') return t('pages.companyDetails.logo.none')

    const state = logoState(current)
    if (state.kind === 'user') return t('pages.companyDetails.logo.chosen')
    if (state.kind === 'site' || state.kind === 'pending') return foundOn()
    if (state.kind === 'failed') {
        // A miss keeps the image an earlier lookup found, so that is what the modal is showing.
        return state.hasImage ? foundOn() : notFound(state.blocked)
    }
    if (!current.url) return t('pages.companyDetails.logo.noWebsite')
    return t('pages.companyDetails.logo.none')
})

defineExpose({
    open: () => {
        reset()
        dialog.value?.showModal()
    },
})
</script>
