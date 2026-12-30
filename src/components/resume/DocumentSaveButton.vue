<template>
    <AppButton
        color="primary"
        size="small"
        :aria-disabled="!dirty || undefined"
        :loading="saving"
        :title="withKey($t('common.save'), 'documents.save')"
        @click="save"
    >
        {{ $t('common.save') }}
    </AppButton>
</template>

<script setup lang="ts">
// Save in a markdown, PDF or Style tab's header. Like the shortcut, it saves the document's
// markdown and style together, so it reads the same in all three.
import { useShortcutLabel } from '../../composables/shortcutLabel'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{
    /** The markdown or the style has unsaved edits. */
    dirty: boolean
    saving: boolean
}>()
const emit = defineEmits<{ save: [] }>()

const withKey = useShortcutLabel()

// Not `disabled`: a field commits its text as this button takes the focus, and a button disabled at
// the press gets no click. It would also drop the focus after a save.
function save() {
    if (props.dirty) emit('save')
}
</script>
