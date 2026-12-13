<template>
    <form class="flex flex-col gap-2" @submit.prevent="submit">
        <div class="flex flex-wrap items-center gap-2">
            <TextField
                :id="`${id}-title`"
                v-model="model.title"
                :aria-label="$t('application.proConForm.title')"
                input-class="w-full"
                class="min-w-[10rem] flex-1"
                :placeholder="$t('application.proConForm.title')"
            />
            <WeightPicker v-model="model.weight" />
        </div>
        <AutoGrowTextarea
            :id="`${id}-notes`"
            v-model="model.notes"
            :aria-label="$t('application.proConForm.notes')"
            :min-rows="2"
            :max-rows="10"
            :placeholder="$t('application.proConForm.notes')"
        />
        <div class="flex items-center gap-2">
            <AppButton
                variant="tonal"
                color="primary"
                size="small"
                type="submit"
                :loading="busy"
                :disabled="!model.title.trim()"
            >
                {{ saveLabel ?? $t('common.save') }}
            </AppButton>
            <AppButton variant="text" size="small" :disabled="busy" @click="emit('cancel')">
                {{ $t('common.cancel') }}
            </AppButton>
            <div class="ms-auto">
                <slot />
            </div>
        </div>
    </form>
</template>

<script setup lang="ts">
import AutoGrowTextarea from '../ui/AutoGrowTextarea.vue'
import TextField from '../ui/TextField.vue'
import WeightPicker from '../ui/WeightPicker.vue'
import type { ProConDraft } from '../../drafts/proConDraft'
import AppButton from '../ui/AppButton.vue'

// An unset saveLabel shows the catalog's Save, translated in the template
defineProps<{ id: string; busy: boolean; saveLabel?: string }>()
const emit = defineEmits<{ save: []; cancel: [] }>()

const model = defineModel<ProConDraft>({ required: true })

function submit() {
    if (model.value.title.trim()) emit('save')
}
</script>
