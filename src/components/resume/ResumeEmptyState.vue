<template>
    <div class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <IconFileLines class="text-ink-faint h-8 w-8" aria-hidden="true" />
        <p class="m-0 font-medium">{{ $t('resume.resumeEmptyState.noDocuments') }}</p>
    </div>
</template>

<script setup lang="ts">
import IconFileLines from '../../assets/icons/file-lines.svg?component'
</script>
