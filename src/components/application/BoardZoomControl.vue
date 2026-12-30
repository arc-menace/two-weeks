<template>
    <div
        role="group"
        :aria-label="$t('application.boardZoom.label')"
        class="border-line bg-card flex h-10 shrink-0 items-center overflow-hidden rounded-lg border-[1px] border-solid"
    >
        <button
            type="button"
            class="tw-zoom w-9"
            :aria-label="$t('application.boardZoom.out')"
            :title="$t('application.boardZoom.out')"
            :disabled="zoom <= BOARD_ZOOMS[0]"
            @click="zoom = stepBoardZoom(zoom, -1)"
        >
            <IconMinus class="h-3 w-3" aria-hidden="true" />
        </button>
        <!-- A fixed width, so the buttons beside it don't move as the figure changes. -->
        <button
            type="button"
            class="tw-zoom border-line w-14 border-0 border-x-[1px] border-solid text-sm tabular-nums"
            :title="$t('application.boardZoom.reset')"
            :disabled="zoom === 1"
            @click="zoom = 1"
        >
            <span class="sr-only">{{ $t('application.boardZoom.reset') }}</span>
            {{ formatNumber(zoom, { style: 'percent' }) }}
        </button>
        <button
            type="button"
            class="tw-zoom w-9"
            :aria-label="$t('application.boardZoom.in')"
            :title="$t('application.boardZoom.in')"
            :disabled="zoom >= BOARD_ZOOMS[BOARD_ZOOMS.length - 1]!"
            @click="zoom = stepBoardZoom(zoom, 1)"
        >
            <IconPlus class="h-3 w-3" aria-hidden="true" />
        </button>
    </div>
</template>

<script setup lang="ts">
// The board's zoom, in the header: out, the level (a click resets it), in.
import IconMinus from '../../assets/icons/minus.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import { BOARD_ZOOMS, stepBoardZoom } from '../../composables/applicationsView'
import { formatNumber } from '../../i18n'

const zoom = defineModel<number>({ required: true })
</script>

<style scoped>
.tw-zoom {
    display: flex;
    height: 100%;
    align-items: center;
    justify-content: center;
    background: transparent;
    color: var(--color-ink-soft);
    cursor: pointer;
    transition:
        background-color 150ms,
        color 150ms;
}

/* The middle button keeps its side borders. */
.tw-zoom:not(.border-solid) {
    border: 0;
}

.tw-zoom:not(:disabled):hover {
    background: var(--color-page);
    color: var(--color-ink);
}

.tw-zoom:disabled {
    cursor: default;
}

/* The level stays readable when it can't be reset; a stepper at its end fades. */
.tw-zoom:disabled:not(.border-solid) {
    opacity: 0.4;
}

/* Inset: the group's rounded box clips anything outside its buttons. */
.tw-zoom:focus-visible {
    outline-offset: -2px;
}
</style>
