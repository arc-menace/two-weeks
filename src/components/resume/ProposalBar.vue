<template>
    <div
        role="status"
        class="bg-ai-50 text-ink border-line border-s-ai flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-t-0 border-e-0 border-b-[1px] border-s-4 border-solid px-3 py-1.5 text-sm"
    >
        <!-- flex-auto, not flex-1: the row wraps before the label shrinks under the switch. -->
        <div class="flex min-w-0 flex-auto items-center gap-3">
            <IconSparkles class="text-ai-text h-4 w-4 flex-none" aria-hidden="true" />
            <span class="min-w-0">
                {{ busy ? $t('resume.proposalBar.busy') : $t('resume.proposalBar.waiting') }}
                <template v-if="stale"> {{ $t('resume.proposalBar.stale') }}</template>
            </span>
        </div>
        <div class="ms-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            <ToggleSwitch
                v-if="!editing"
                v-model="sideBySide"
                :label="$t('resume.proposalBar.sideBySide')"
                label-side="end"
            />
            <AppButton variant="text" size="small" @click="emit('update:editing', !editing)">
                {{
                    editing
                        ? $t('resume.proposalBar.review')
                        : forStyle
                          ? $t('resume.proposalBar.editStyle')
                          : $t('resume.proposalBar.edit')
                }}
            </AppButton>
        </div>
        <div class="ms-auto flex items-center gap-3">
            <AppButton variant="text" size="small" :disabled="busy" @click="emit('rejectAll')">
                {{ $t('resume.proposalBar.rejectAll') }}
            </AppButton>
            <AppButton
                variant="tonal"
                size="small"
                color="ai"
                :disabled="busy"
                @click="emit('acceptAll')"
            >
                {{ $t('resume.proposalBar.acceptAll') }}
            </AppButton>
        </div>
    </div>
</template>

<script setup lang="ts">
// Above a file's proposed edits (sc-291). Accept all / Reject all are here as well as in the
// reply, so a review can end with the chat hidden.
import IconSparkles from '../../assets/icons/wand-magic-sparkles.svg?component'
import AppButton from '../ui/AppButton.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'

defineProps<{
    /** Some edits no longer apply to the text the user changed. */
    stale: boolean
    editing: boolean
    /** The AI is still editing. */
    busy: boolean
    /** Over the Style tab's diff rather than the document's. */
    forStyle?: boolean
}>()
const emit = defineEmits<{
    acceptAll: []
    rejectAll: []
    'update:editing': [editing: boolean]
}>()

const sideBySide = defineModel<boolean>('sideBySide', { required: true })
</script>
