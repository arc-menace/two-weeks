<template>
    <!-- Native <dialog> like the navigator's color dialog; closedby="any" adds closing on a click outside. -->
    <dialog
        ref="dialog"
        :aria-labelledby="titleId"
        closedby="any"
        class="bg-raised text-ink rounded-card shadow-card m-auto w-[min(22rem,90vw)] border-0 p-0 backdrop:bg-black/40"
        @close="onClose"
    >
        <div v-if="shown" class="flex flex-col gap-3 p-4">
            <h2 :id="titleId" class="text-ink m-0 truncate text-base font-semibold">
                {{ $t('resume.navigatorMoveDialog.title', { name: shown.name }) }}
            </h2>
            <ul class="m-0 flex max-h-[50vh] list-none flex-col gap-0.5 overflow-y-auto p-0">
                <li v-for="target in shown.targets" :key="target.folder?.id ?? ''">
                    <button
                        type="button"
                        class="text-ink-soft hover:bg-paper flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-none bg-transparent py-1.5 pe-2 text-start text-sm disabled:cursor-default disabled:hover:bg-transparent"
                        :style="{ paddingInlineStart: `calc(${indent(target.depth)} + 0.5rem)` }"
                        :disabled="target.current"
                        :aria-current="target.current || undefined"
                        @click="emit('move', target.folder?.id ?? null)"
                    >
                        <IconFolder
                            class="h-3.5 w-3.5 flex-none"
                            :style="{ color: folderShade(target.folder?.color) }"
                            aria-hidden="true"
                        />
                        <span class="min-w-0 flex-1 truncate">{{
                            target.folder?.name ?? shown.topName
                        }}</span>
                        <span v-if="target.current" class="text-ink-faint flex-none text-xs">{{
                            $t('resume.navigatorMoveDialog.current')
                        }}</span>
                    </button>
                </li>
            </ul>
            <div class="flex justify-end">
                <AppButton variant="text" size="small" @click="emit('close')">{{
                    $t('common.cancel')
                }}</AppButton>
            </div>
        </div>
    </dialog>
</template>

<script setup lang="ts">
// "Move to…" in the Documents panel (sc-432): the folders a row can go into, for
// filing it without dragging. The navigator works out the list and does the move.
import { shallowRef, useId, useTemplateRef, watch } from 'vue'
import { afterFade } from '../../composables/afterFade'
import { indent } from '../../composables/documentNavigator'
import { folderShade } from '../../composables/statusColor'
import IconFolder from '../../assets/icons/folder.svg?component'
import AppButton from '../ui/AppButton.vue'
import type { MoveRequest } from './moveRequest'

const props = defineProps<{
    /** Shown while set. */
    request: MoveRequest | null
}>()
const emit = defineEmits<{
    move: [folderId: string | null]
    close: []
}>()

// Names the dialog by its heading; useId since a page can mount more than one.
const titleId = useId()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
/** The request, kept until the dialog has faded out. */
const shown = shallowRef(props.request)
watch(
    () => props.request,
    (request) => {
        if (request) shown.value = request
        if (request && !dialog.value?.open) dialog.value?.showModal()
        else if (!request && dialog.value?.open) dialog.value.close()
    },
)

function onClose() {
    emit('close')
    afterFade(dialog.value, () => (shown.value = null))
}
</script>
