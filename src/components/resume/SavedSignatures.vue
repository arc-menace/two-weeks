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
                <!-- White in both themes, as the page it is printed on. -->
                <button
                    type="button"
                    class="h-14 w-32 cursor-pointer rounded-lg border-[1px] border-solid bg-white p-1.5 disabled:cursor-default disabled:opacity-40"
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
                    <img class="h-full w-full object-contain" :src="signature.url" alt="" />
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
