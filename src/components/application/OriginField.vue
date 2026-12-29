<template>
    <ComboField
        :id="id"
        v-model="model"
        :label="$t('application.originField.label')"
        :placeholder="$t('application.originField.placeholder')"
        :suggestions="APPLICATION_ORIGINS.map((o) => o.label)"
    />
</template>

<script setup lang="ts">
// How the user found the job, as text: the caller reads it with `originLabel` and saves it with `originFromText`.
import ComboField from '../ui/ComboField.vue'
import { APPLICATION_ORIGINS } from '../../shared/applicationTracker'

defineProps<{ id: string }>()

const model = defineModel<string>({ required: true })
</script>
