<template>
    <span class="flex items-center gap-2">
        <template v-if="started">
            <ConfirmButton
                v-if="answered"
                variant="tonal"
                :label="$t('journal.interviewButtons.discard')"
                :prompt="$t('journal.interviewButtons.discardPrompt')"
                :confirm-label="$t('common.discard')"
                @confirm="emit('discard')"
            />
            <AppButton v-else variant="tonal" size="small" @click="emit('discard')">
                {{ $t('journal.interviewButtons.discard') }}
            </AppButton>
        </template>
        <AppButton variant="tonal" size="small" color="ai" @click="emit('open')">
            <IconMicrophone class="me-1.5 h-3 w-3" aria-hidden="true" />
            {{
                started
                    ? $t('journal.interviewButtons.continue')
                    : $t('journal.interviewButtons.start')
            }}
        </AppButton>
    </span>
</template>

<script setup lang="ts">
// "Interview me", or "Continue interview" with "Discard interview" once one has started.
// Discard asks first once the user has answered.
import ConfirmButton from '../ui/ConfirmButton.vue'
import AppButton from '../ui/AppButton.vue'
import IconMicrophone from '../../assets/icons/microphone.svg?component'

defineProps<{ started: boolean; answered: boolean }>()
const emit = defineEmits<{ open: []; discard: [] }>()
</script>
