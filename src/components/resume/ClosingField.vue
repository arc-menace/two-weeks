<template>
    <fieldset class="m-0 flex min-w-0 flex-col items-start gap-2 border-0 p-0">
        <legend class="text-ink mb-1.5 p-0 font-medium">
            {{ $t('resume.closingField.title') }}
        </legend>
        <SegmentedControl
            :model-value="position"
            :options="options"
            :label="$t('resume.closingField.title')"
            segment-class="px-3 py-1 text-xs"
            @update:model-value="pick"
        />
        <p class="text-ink-soft m-0 text-xs">{{ $t('resume.closingField.hint') }}</p>
    </fieldset>
</template>

<script setup lang="ts">
// Where a cover letter's sign-off, signature and name go on the page, in the Details panel.
import { computed } from 'vue'
import { t } from '../../i18n'
import type { ClosingPosition } from '../../shared/signature'
import SegmentedControl from '../ui/SegmentedControl.vue'
import type { SegmentedOption } from '../ui/segmentedOption'

const props = defineProps<{ position: ClosingPosition; locked: boolean }>()
const emit = defineEmits<{ change: [position: ClosingPosition] }>()

const options = computed((): SegmentedOption<ClosingPosition>[] => [
    { value: 'below-text', label: t('resume.closingField.belowText') },
    { value: 'bottom-left', label: t('resume.closingField.bottomLeft') },
    { value: 'bottom-right', label: t('resume.closingField.bottomRight') },
])

function pick(next: ClosingPosition) {
    if (!props.locked && next !== props.position) emit('change', next)
}
</script>
