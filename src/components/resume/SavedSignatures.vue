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
                    class="border-line-strong h-14 w-32 cursor-pointer rounded-lg border-[1px] border-solid bg-white p-1.5 disabled:cursor-default disabled:opacity-40"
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
import { onBeforeUnmount, shallowRef, useId, useTemplateRef } from 'vue'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useBusy } from '../../composables/busy'
import { removeRowById } from '../../composables/deleteFocus'
import { ipcErrorMessage } from '../../composables/ipcError'
import ConfirmButton from '../ui/ConfirmButton.vue'

defineProps<{ disabled: boolean }>()
const emit = defineEmits<{ pick: [bytes: Uint8Array] }>()

type Shown = { name: string; bytes: Uint8Array; url: string }

const headingId = useId()
const list = useTemplateRef<HTMLUListElement>('list')
const saved = shallowRef<Shown[]>([])
const { busy, error, run } = useBusy()
let gone = false

function show(next: Shown[]) {
    for (const { url } of saved.value) URL.revokeObjectURL(url)
    saved.value = next
}

async function load() {
    try {
        const found = await window.api.savedSignatures()
        if (gone) return
        error.value = null
        show(
            found.map(({ name, bytes }) => ({
                name,
                bytes,
                url: URL.createObjectURL(new Blob([new Uint8Array(bytes)])),
            })),
        )
    } catch (err) {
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

void load()
onBeforeUnmount(() => {
    gone = true
    show([])
})

defineExpose({ load })
</script>
