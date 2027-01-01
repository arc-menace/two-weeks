<template>
    <!-- On the wrapper: a disabled button takes no pointer events, so it shows no title. -->
    <span class="inline-flex" :title="disabled ? disabledReason : undefined">
        <!-- Slotted content (an icon) makes it an icon button named by the label. -->
        <AppButton
            :variant="variant"
            size="small"
            :color="color"
            :density="density"
            :icon="!!$slots.default"
            :aria-label="$slots.default ? label : undefined"
            :title="$slots.default ? label : undefined"
            :disabled="disabled"
            :popovertarget="popoverId"
            :style="{ anchorName }"
        >
            <slot>{{ label }}</slot>
        </AppButton>
        <AnchoredPopover
            :id="popoverId"
            ref="popover"
            :anchor="anchorName"
            align="right"
            role="alertdialog"
            :aria-label="prompt"
            class="w-72"
            @opening="open = true"
            @closed="open = false"
            @toggle="onToggle"
        >
            <!-- Built while open: a list has one of these per row, nearly always closed. -->
            <template v-if="open">
                <p class="text-sm">{{ prompt }}</p>
                <div class="mt-3 flex justify-end gap-2">
                    <AppButton variant="text" size="small" :disabled="busy" @click="hide">
                        {{ cancelLabel ?? $t('common.cancel') }}
                    </AppButton>
                    <AppButton
                        variant="tonal"
                        size="small"
                        color="error"
                        :loading="busy"
                        @click="confirm"
                    >
                        {{ confirmLabel ?? label }}
                    </AppButton>
                </div>
            </template>
        </AnchoredPopover>
    </span>
</template>

<script setup lang="ts">
// A destructive action asked twice, in a small popup under its button so the
// row it sits in keeps its layout.
import { nextTick, ref, useId, useTemplateRef, watch } from 'vue'

import AnchoredPopover from './AnchoredPopover.vue'
import AppButton from './AppButton.vue'

const props = withDefaults(
    defineProps<{
        label: string
        prompt: string
        confirmLabel?: string
        cancelLabel?: string
        busy?: boolean
        disabled?: boolean
        disabledReason?: string
        /** The trigger's look; `tonal` gives one named by its text a visible shape. */
        variant?: 'text' | 'tonal'
        /** The trigger's color; a trash icon is `error`. */
        color?: 'error'
        /** `comfortable` shrinks the icon trigger, to sit close beside another icon button. */
        density?: 'comfortable'
    }>(),
    {
        confirmLabel: undefined,
        cancelLabel: undefined,
        busy: false,
        disabled: false,
        disabledReason: undefined,
        variant: 'text',
        color: undefined,
        density: undefined,
    },
)

const emit = defineEmits<{ confirm: [] }>()

const id = useId()
const popoverId = `confirm-${id}`
const anchorName = `--confirm-${id}`
const popover = useTemplateRef<InstanceType<typeof AnchoredPopover>>('popover')
const open = ref(false)

function hide() {
    popover.value?.hide()
}

// Focus starts on Cancel, the safe answer, so a keyboard user lands in the question.
async function onToggle(event: Event) {
    if ((event as ToggleEvent).newState !== 'open') return
    const content = event.currentTarget as HTMLElement
    // The buttons are built on `opening`; this waits out that render in case it hasn't landed.
    await nextTick()
    content.querySelector<HTMLElement>('button:enabled')?.focus()
}

// Stays open while the caller works, so the spinner shows; a success usually
// unmounts this, and a failure closes it so the caller's error is visible.
async function confirm() {
    emit('confirm')
    await nextTick()
    if (!props.busy) hide()
}

watch(
    () => props.busy,
    (busy, wasBusy) => {
        if (wasBusy && !busy) hide()
    },
)
</script>
