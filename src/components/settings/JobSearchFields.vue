<template>
    <div class="flex min-w-0 flex-1 flex-wrap items-end gap-3">
        <IconPicker v-model="draft.icon" />
        <TextField
            :id="`job-search-name-${id}`"
            v-model="draft.name"
            :label="$t('settings.jobSearchFields.name')"
            class="min-w-[10rem] flex-1"
        />
        <TextField
            :id="`job-search-start-${id}`"
            v-model="draft.startDate"
            type="date"
            :label="$t('settings.jobSearchFields.started')"
            input-class="w-[9.5rem]"
        />
        <TextField
            :id="`job-search-end-${id}`"
            v-model="draft.endDate"
            type="date"
            :label="$t('settings.jobSearchFields.ended')"
            input-class="w-[9.5rem]"
        />
    </div>
</template>

<script setup lang="ts">
// Leaving Ended blank keeps the search open.
import IconPicker from '../ui/IconPicker.vue'
import TextField from '../ui/TextField.vue'
import type { JobSearchDraft } from '../../drafts/jobSearchDraft'

defineProps<{ id: string }>()

const draft = defineModel<JobSearchDraft>({ required: true })
</script>
