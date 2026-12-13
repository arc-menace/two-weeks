<template>
    <!-- Over the editor's bottom corner, clear of its scrollbar; clicks go through to the text. -->
    <p
        class="text-ink-faint bg-surface/90 pointer-events-none absolute right-4 bottom-1 m-0 rounded px-1.5 py-0.5 text-xs"
    >
        {{ tabFocusHint(tabMoves) }}
    </p>
</template>

<script setup lang="ts">
// The Monaco editors' Tab hint (sc-664), shown while an editor has focus.
import { tabFocusHint } from '../../composables/tabFocusHint'

defineProps<{ tabMoves: boolean }>()
</script>
