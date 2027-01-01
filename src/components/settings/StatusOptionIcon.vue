<template>
    <span
        class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
        :style="{
            background: option.color ? statusShade(option.color) : 'var(--color-line-strong)',
        }"
    >
        <component
            :is="icon"
            v-if="icon"
            class="h-3 w-3"
            :style="{ color: option.color ? statusIcon(option.color) : '#ffffff' }"
            aria-hidden="true"
        />
    </span>
</template>

<script setup lang="ts">
// A status option's icon on its color, in its Settings row and in that row's edit form.
import { computed } from 'vue'

import { iconComponent } from '../../composables/icons'
import { statusIcon, statusShade } from '../../composables/statusColor'
import type { ApplicationStatusOption } from '../../models'

const props = defineProps<{ option: ApplicationStatusOption }>()

const icon = computed(() => iconComponent(props.option.icon))
</script>
