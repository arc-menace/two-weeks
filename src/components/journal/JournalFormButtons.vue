<template>
    <div class="flex flex-wrap items-center gap-2">
        <AppButton
            color="primary"
            size="small"
            type="submit"
            :form="form"
            :loading="saving"
            :disabled="problem !== null"
        >
            {{ $t('common.save') }}
        </AppButton>
        <AppButton
            variant="text"
            size="small"
            type="button"
            :disabled="saving"
            @click="emit('cancel')"
        >
            {{ $t('common.cancel') }}
        </AppButton>
        <span v-if="error" class="text-danger text-sm" role="alert">{{ error }}</span>
        <span v-else-if="problem && showProblem" class="text-ink-faint text-sm">{{ problem }}</span>
    </div>
</template>

<script setup lang="ts">
// Save and Cancel under a journal form, with why Save is held back.
import AppButton from '../ui/AppButton.vue'

withDefaults(
    defineProps<{
        form: string
        saving?: boolean
        error?: string | null
        problem?: string | null
        /** False hides the reason, so an untouched form doesn't open with a complaint. */
        showProblem?: boolean
    }>(),
    { saving: false, error: null, problem: null, showProblem: true },
)

const emit = defineEmits<{ cancel: [] }>()
</script>
