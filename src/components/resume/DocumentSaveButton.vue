<template>
    <AppButton
        color="primary"
        size="small"
        :disabled="!dirty"
        :loading="saving"
        :title="withKey($t('common.save'), 'documents.save')"
        @click="emit('save')"
    >
        {{ $t('common.save') }}
    </AppButton>
</template>

<script setup lang="ts">
// Save in a markdown, PDF or Style tab's header. Like the shortcut, it saves the document's
// markdown and style together, so it reads the same in all three.
import { useShortcutLabel } from '../../composables/shortcutLabel'
import AppButton from '../ui/AppButton.vue'

defineProps<{
    /** The markdown or the style has unsaved edits. */
    dirty: boolean
    saving: boolean
}>()
const emit = defineEmits<{ save: [] }>()

const withKey = useShortcutLabel()
</script>
