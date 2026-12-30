<template>
    <div
        role="status"
        class="bg-ai-50 border-line flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-0 border-b-[1px] border-solid px-3 py-1.5 text-sm"
    >
        <span class="min-w-0 flex-auto">
            {{ $t('resume.resumeBuildBanner.message') }}
        </span>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <AppButton color="error" variant="tonal" size="small" @click="emit('discard')">
                <IconTrash class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('common.discard') }}
            </AppButton>
            <AppButton color="primary" variant="flat" size="small" @click="emit('keep')">
                {{ $t('common.keep') }}
            </AppButton>
        </div>
    </div>
</template>

<script setup lang="ts">
// Over a resume "New resume with AI" made (sc-297), so throwing the attempt away is one
// click rather than finding the document in the panel. Discard is the panel's delete.
import IconTrash from '../../assets/icons/trash.svg?component'
import AppButton from '../ui/AppButton.vue'

const emit = defineEmits<{ discard: []; keep: [] }>()
</script>
