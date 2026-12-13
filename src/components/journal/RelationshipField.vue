<template>
    <ComboField
        :id="id"
        v-model="model"
        :label="label"
        :suggestions="suggestions"
        :placeholder="placeholder"
        class="w-44"
    />
</template>

<script setup lang="ts">
// Free text with suggestions, same as an entry's type. Also an application contact's role.
import ComboField from '../ui/ComboField.vue'
import { t } from '../../i18n'

withDefaults(
    defineProps<{ id: string; label?: string; suggestions?: string[]; placeholder?: string }>(),
    {
        label: undefined,
        // Factories, so the text is read per use rather than before the locale is set.
        suggestions: () => [
            t('journal.relationshipField.suggestions.manager'),
            t('journal.relationshipField.suggestions.peer'),
            t('journal.relationshipField.suggestions.directReport'),
            t('journal.relationshipField.suggestions.client'),
            t('journal.relationshipField.suggestions.mentor'),
        ],
        placeholder: () => t('journal.relationshipField.placeholder'),
    },
)

const model = defineModel<string>({ required: true })
</script>
