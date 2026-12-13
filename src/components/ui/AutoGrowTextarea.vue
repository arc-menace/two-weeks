<template>
    <div class="flex flex-col">
        <label v-if="label" :for="id" class="text-ink text-sm font-medium">{{ label }}</label>
        <!-- field-sizing grows the box with its content, no resize observer needed. -->
        <textarea
            :id="id"
            v-model="model"
            class="tw-field text-ink placeholder:text-ink-faint bg-card resize-none rounded-lg border-[1px] border-solid px-3 py-2 text-sm transition-colors"
            :class="label ? 'mt-1.5' : ''"
            :style="{
                fieldSizing: 'content',
                minHeight: rowsHeight(minRows),
                maxHeight: maxRows ? rowsHeight(maxRows) : undefined,
            }"
            :placeholder="placeholder"
            :aria-label="label ? undefined : ariaLabel"
            :aria-describedby="hint ? `${id}-hint` : undefined"
        ></textarea>
        <p v-if="hint" :id="`${id}-hint`" class="text-ink-faint mt-1 text-xs">{{ hint }}</p>
    </div>
</template>

<script setup lang="ts">
withDefaults(
    defineProps<{
        id: string
        label?: string
        /** Names the box when it has no visible label. */
        ariaLabel?: string
        placeholder?: string
        hint?: string
        minRows?: number
        /** Past this the box stops growing and scrolls. */
        maxRows?: number
    }>(),
    {
        label: undefined,
        ariaLabel: undefined,
        placeholder: undefined,
        hint: undefined,
        minRows: 3,
        maxRows: undefined,
    },
)

const rowsHeight = (rows: number) => `${rows * 1.5 + 1}rem`

const model = defineModel<string>({ required: true })
</script>
