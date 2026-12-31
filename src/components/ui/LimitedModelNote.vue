<template>
    <!-- A warning, not a block: the model may still do, and some providers offer nothing else. -->
    <Transition name="tw-reveal">
        <p
            v-if="model?.limited"
            class="text-warning m-0 flex items-center gap-1 text-xs"
            role="status"
        >
            <IconWarning class="h-3 w-3 flex-none" aria-hidden="true" />
            {{ $t('ui.limitedModelNote.warning', { model: model.label }) }}
        </p>
    </Transition>
</template>

<script setup lang="ts">
// Shown under a model picker while the picked model is one its provider marks as limited. It slides
// open and shut, so space it with a margin: a flex gap around it would jump in at once.
import IconWarning from '../../assets/icons/triangle-exclamation.svg?component'
import type { AiModelInfo } from '../../shared/ai'

defineProps<{ model: AiModelInfo | null | undefined }>()
</script>
