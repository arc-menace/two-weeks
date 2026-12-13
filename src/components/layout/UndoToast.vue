<template>
    <Transition name="tw-undo-toast">
        <div
            v-if="shown"
            :key="shown.id"
            aria-hidden="true"
            class="tw-undo-toast bg-raised border-line shadow-card pointer-events-none fixed right-6 bottom-6 z-50 flex size-11 items-center justify-center rounded-full border"
            :class="{ 'tw-undo-toast--shake': !shown.ok }"
        >
            <IconReply
                class="size-5"
                :class="[
                    shown.ok ? 'text-brand-500' : 'text-ink-faint',
                    { '-scale-x-100': shown.direction === 'redo' },
                ]"
            />
        </div>
    </Transition>
    <!-- Always mounted: a live region added along with its text is often not read. -->
    <p class="sr-only" role="status">{{ announced }}</p>
</template>

<script setup lang="ts">
// One icon per undo or redo press, no text. Greyed and shaking when the change
// could not be reversed.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import IconReply from '../../assets/icons/reply.svg?component'
import { undoSignal, type UndoSignal } from '../../composables/undo'
import { t } from '../../i18n'

const SHOWN_MS = 900

const shown = ref<UndoSignal | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

const announced = ref('')

watch(undoSignal, async (signal) => {
    clearTimeout(timer)
    shown.value = signal
    timer = setTimeout(() => (shown.value = null), SHOWN_MS)
    // Cleared first, so a second Undo in a row is read again rather than ignored as unchanged.
    announced.value = ''
    await nextTick()
    announced.value = label.value ?? ''
})
onBeforeUnmount(() => clearTimeout(timer))

const label = computed(() => {
    const s = shown.value
    if (!s) return undefined
    if (s.direction === 'undo') {
        return s.ok ? t('layout.undoToast.undo') : t('layout.undoToast.undoFailed')
    }
    return s.ok ? t('layout.undoToast.redo') : t('layout.undoToast.redoFailed')
})
</script>

<style scoped>
.tw-undo-toast-enter-active,
.tw-undo-toast-leave-active {
    transition: opacity 150ms ease;
}
.tw-undo-toast-enter-from,
.tw-undo-toast-leave-to {
    opacity: 0;
}

.tw-undo-toast--shake {
    animation: tw-undo-shake 300ms ease-in-out;
}
/* The raised surface sits close to the page in dark mode; a lighter edge sets it apart. */
:global(:root[data-theme='dark']) .tw-undo-toast {
    border-color: var(--color-ink-faint);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.5);
}

@keyframes tw-undo-shake {
    0%,
    100% {
        transform: translateX(0);
    }
    20%,
    60% {
        transform: translateX(-6px);
    }
    40%,
    80% {
        transform: translateX(6px);
    }
}

@media (prefers-reduced-motion: reduce) {
    .tw-undo-toast--shake {
        animation: none;
    }
}
</style>
