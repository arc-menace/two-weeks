<template>
    <div
        class="border-line flex min-h-10 flex-none flex-wrap items-center gap-x-3 gap-y-1 border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
    >
        <SegmentedControl
            :model-value="mode"
            :options="modes"
            :label="$t('resume.styleHeader.view')"
            segment-class="px-3 py-0.5 text-xs"
            @update:model-value="(value) => emit('update:mode', value)"
        />
        <!-- Sized to its buttons so a narrow header wraps it rather than overlapping the toggle. -->
        <div class="ms-auto flex flex-wrap items-center justify-end gap-2">
            <slot name="status" />
            <AppButton
                v-if="resettable"
                variant="tonal"
                size="small"
                :disabled="!canReset"
                @click="emit('reset')"
            >
                <IconRotateLeft class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('resume.styleHeader.reset') }}
            </AppButton>
            <AppButton
                variant="tonal"
                size="small"
                :disabled="locked"
                :title="lockedTitle"
                @click="emit('replace')"
            >
                {{ $t('resume.styleHeader.replace') }}
            </AppButton>
            <button
                type="button"
                class="text-ink-soft hover:text-ink hover:bg-paper flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent transition-colors"
                :title="$t('resume.styleHeader.guide')"
                :aria-label="$t('resume.styleHeader.guide')"
                @click="emit('guide')"
            >
                <IconCircleQuestion class="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <slot name="save" />
        </div>
    </div>
</template>

<script setup lang="ts">
// The header over a Style tab (sc-318): the Form / File toggle (sc-319), the Form
// view's "Reset to style defaults" (sc-416), "Copy style
// from…", which works on the saved file so waits for a save, and the resume guide (sc-299).
import { computed } from 'vue'
import IconCircleQuestion from '../../assets/icons/circle-question.svg?component'
import IconRotateLeft from '../../assets/icons/rotate-left.svg?component'
import type { StyleMode } from '../../composables/openStyles'
import { t } from '../../i18n'
import AppButton from '../ui/AppButton.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import type { SegmentedOption } from '../ui/segmentedOption'

const props = defineProps<{
    dirty: boolean
    busy?: boolean
    mode: StyleMode
    /** Shows "Reset to style defaults", for the Form view's settings (sc-416). */
    resettable?: boolean
    canReset?: boolean
}>()
const emit = defineEmits<{
    replace: []
    reset: []
    guide: []
    'update:mode': [mode: StyleMode]
}>()

const modes = computed<SegmentedOption<StyleMode>[]>(() => [
    { value: 'form', label: t('resume.styleHeader.modes.form') },
    { value: 'file', label: t('resume.styleHeader.modes.file') },
])

const locked = computed(() => props.dirty || !!props.busy)
const lockedTitle = computed(() => (props.dirty ? t('resume.styleHeader.saveFirst') : undefined))
</script>
