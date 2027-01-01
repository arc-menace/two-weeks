<template>
    <!-- A manual popover, so it draws over an open modal too, though its Close can't be
         clicked until the modal shuts. Always mounted: an alert region
         added along with its text is often not read. -->
    <div
        ref="notice"
        popover="manual"
        role="alert"
        class="bg-raised border-line shadow-card inset-x-0 top-auto bottom-6 mx-auto w-fit max-w-[min(32rem,90vw)] rounded-lg border p-0"
    >
        <div v-if="failureNotice" class="flex items-start gap-3 px-4 py-3">
            <p class="text-danger m-0 min-w-0 text-sm [overflow-wrap:anywhere]">
                {{ failureNotice.text }}
            </p>
            <AppButton
                icon
                variant="text"
                size="small"
                :aria-label="$t('common.close')"
                :title="$t('common.close')"
                @click="failureNotice = null"
            >
                <IconClose class="h-3.5 w-3.5" aria-hidden="true" />
            </AppButton>
        </div>
    </div>
</template>

<script setup lang="ts">
// A write that failed with no error line of its own. It stays until closed, since nothing else
// on screen says the change was lost.
import { onMounted, useTemplateRef, watch } from 'vue'

import IconClose from '../../assets/icons/xmark.svg?component'
import { failureNotice } from '../../composables/failureNotice'
import AppButton from '../ui/AppButton.vue'

const notice = useTemplateRef<HTMLElement>('notice')

// jsdom has no popover API.
function sync() {
    // Hidden first, so a second failure comes up over a modal opened since.
    if (notice.value?.matches?.(':popover-open')) notice.value.hidePopover()
    if (failureNotice.value) notice.value?.showPopover?.()
}
watch(failureNotice, sync, { flush: 'post' })
onMounted(sync)
</script>
