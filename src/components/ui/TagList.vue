<template>
    <ul v-if="tags.length > 0" class="m-0 flex list-none flex-wrap gap-1.5 p-0">
        <li v-for="tag in tags" :key="tag" class="flex">
            <SkillChip :name="tag" :years="yearsOf?.(tag) ?? null" tone="neutral" />
        </li>
    </ul>
</template>

<script setup lang="ts">
import SkillChip from './SkillChip.vue'

defineProps<{ tags: string[]; yearsOf?: (tag: string) => number | null }>()
</script>
