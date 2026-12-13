<template>
    <form class="flex min-w-0 flex-1 px-1 py-0.5" @submit.prevent="commit">
        <input
            ref="input"
            v-model="draft"
            class="text-ink bg-card border-line w-full min-w-0 rounded border-[1px] border-solid px-1.5 py-1 text-sm"
            :aria-label="label"
            @keydown.esc.prevent="cancel"
            @blur="commit"
        />
    </form>
</template>

<script setup lang="ts">
// A row's name as a field while it is renamed, shown in place of the row's button.
// Mounted for each rename, so it starts from the current name, focused and selected.
import { onMounted, ref, useTemplateRef } from 'vue'

const props = defineProps<{
    /** The name as it stands, which the field starts with. */
    value: string
    label: string
}>()
const emit = defineEmits<{
    rename: [name: string]
    cancel: []
}>()

const input = useTemplateRef<HTMLInputElement>('input')
const draft = ref(props.value)
let committed = false

onMounted(() => {
    input.value?.focus()
    input.value?.select()
})

function cancel() {
    committed = true
    emit('cancel')
}

// Enter or Escape, then the field's removal blurs it; only the first counts.
function commit() {
    if (committed) return
    committed = true
    const next = draft.value.trim()
    if (!next || next === props.value) emit('cancel')
    else emit('rename', next)
}
</script>
