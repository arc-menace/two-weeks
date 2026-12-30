<template>
    <div v-if="saved.length" class="flex w-full flex-col gap-1">
        <p :id="headingId" class="text-ink-soft m-0 text-xs">
            {{ $t('resume.savedSignatures.title') }}
        </p>
        <ul ref="list" class="m-0 flex list-none flex-wrap gap-2 p-0" :aria-labelledby="headingId">
            <li
                v-for="(signature, i) in saved"
                :key="signature.name"
                class="flex items-center"
                :data-focus-row="signature.name"
            >
                <button
                    type="button"
                    class="h-14 w-32 cursor-pointer rounded-lg border-[1px] overflow-hidden border-solid bg-transparent p-0 disabled:cursor-default disabled:opacity-40"
                    :class="
                        signature.used
                            ? 'border-brand-500 ring-brand-500 ring-1'
                            : 'border-line-strong'
                    "
                    :aria-current="signature.used || undefined"
                    :aria-label="$t('resume.savedSignatures.use', { number: i + 1 })"
                    :title="$t('resume.savedSignatures.use', { number: i + 1 })"
                    :disabled="disabled || busy"
                    @click="emit('pick', signature.bytes)"
                >
                    <span class="tw-signature-paper block h-full w-full bg-white p-1.5">
                        <img class="h-full w-full object-contain" :src="signature.url" alt="" />
                    </span>
                </button>
                <ConfirmButton
                    :label="$t('resume.savedSignatures.remove', { number: i + 1 })"
                    :prompt="$t('resume.savedSignatures.removePrompt')"
                    :confirm-label="$t('resume.savedSignatures.removeConfirm')"
                    :busy="busy"
                    color="error"
                    density="comfortable"
                    @confirm="remove(signature.name)"
                >
                    <IconTrash class="h-3 w-3" aria-hidden="true" />
                </ConfirmButton>
            </li>
        </ul>
    </div>
    <p v-if="error" class="text-danger m-0" role="alert">{{ error }}</p>
</template>

<script setup lang="ts">
// The signatures kept in the resume folder, to sign a letter with again (sc-792). The list is
// gone once empty, so the parent has its `data-focus-list` and fallback.
import { onBeforeUnmount, shallowRef, useId, useTemplateRef, watch } from 'vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useBusy } from '../../composables/busy'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import type { SavedSignature } from '../../shared/signature'
import ConfirmButton from '../ui/ConfirmButton.vue'

const props = defineProps<{
    /** The letter's folder. */
    path: string
    /** The letter's `signature-image`. */
    image: string
    disabled: boolean
}>()
const emit = defineEmits<{ pick: [bytes: Uint8Array] }>()

type Shown = SavedSignature & { url: string }

const headingId = useId()
const list = useTemplateRef<HTMLUListElement>('list')
const saved = shallowRef<Shown[]>([])
const { busy, error, run } = useBusy()
/** The last load started: an older one may mark an image the letter no longer uses. */
let latest = 0

function show(next: Shown[]) {
    for (const { url } of saved.value) URL.revokeObjectURL(url)
    saved.value = next
}

async function load() {
    const mine = ++latest
    try {
        const found = await window.api.savedSignatures(props.path, props.image)
        if (mine !== latest) return
        error.value = null
        show(
            found.map((signature) => ({
                ...signature,
                url: URL.createObjectURL(new Blob([new Uint8Array(signature.bytes)])),
            })),
        )
    } catch (err) {
        if (mine !== latest) return
        error.value = ipcErrorMessage(err)
    }
}

const remove = (name: string) =>
    removeRowById(list.value, name, () =>
        run(async () => {
            await window.api.removeSignature(name)
            await load()
        }),
    )

watch([() => props.path, () => props.image], load, { immediate: true })
onBeforeUnmount(() => {
    latest++
    show([])
})

defineExpose({ load })
</script>

<style scoped>
/* Light ink on grey in dark mode, where white paper drowned the picked one's outline. Only this
   preview: the file and the PDF keep their colors. The paper is filtered along with the image, so
   a photo of a signature on white matches a drawn one on no background; the hue turn keeps blue ink blue. */
:root[data-theme='dark'] .tw-signature-paper {
    filter: invert(0.8) hue-rotate(180deg);
}
</style>
