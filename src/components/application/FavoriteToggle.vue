<template>
    <!-- Stops click and dblclick so a card holding it doesn't also open. -->
    <button
        type="button"
        class="favorite-toggle flex shrink-0 cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-1"
        :aria-pressed="tracker.favorite"
        :aria-label="label"
        :title="error ?? label"
        :disabled="busy"
        @click.stop="toggle"
        @dblclick.stop
        @auxclick.stop
    >
        <IconStar v-if="tracker.favorite" class="text-brand-500 h-4 w-4" aria-hidden="true" />
        <IconStarEmpty v-else class="favorite-toggle__off h-4 w-4" aria-hidden="true" />
    </button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import IconStar from '../../assets/icons/star.svg?component'
import IconStarEmpty from '../../assets/icons/star-empty.svg?component'
import { ipcErrorMessage } from '../../composables/ipcError'
import { useApplicationStore } from '../../store/applications'
import type { ApplicationTracker } from '../../models'
import { t } from '../../i18n'

const props = defineProps<{ tracker: ApplicationTracker }>()

const applicationStore = useApplicationStore()
const busy = ref(false)
const error = ref<string | null>(null)
const label = computed(() =>
    props.tracker.favorite
        ? t('application.favoriteToggle.remove')
        : t('application.favoriteToggle.add'),
)

async function toggle() {
    busy.value = true
    error.value = null
    try {
        await applicationStore.setApplicationTrackerFavorite(
            props.tracker.id,
            !props.tracker.favorite,
        )
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}
</script>

<style scoped>
.favorite-toggle__off {
    color: var(--color-ink-faint);
}

.favorite-toggle:hover .favorite-toggle__off {
    color: var(--color-brand-500);
}
</style>
