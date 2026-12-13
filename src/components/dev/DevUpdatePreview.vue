<template>
    <div class="flex flex-col gap-1.5">
        <SelectField
            :id="id"
            :model-value="devUpdatePreview ?? REAL"
            :label="$t('dev.updatePreview.label')"
            dense
            :options="options"
            @update:model-value="pick"
        />
        <p v-if="hint" class="text-ink-soft text-sm">{{ $t('dev.updatePreview.hint') }}</p>
        <p v-if="devUpdatePreviewError" role="alert" class="text-danger text-sm">
            {{ devUpdatePreviewError }}
        </p>
    </div>
</template>

<script setup lang="ts">
// Shows the sidebar's update item and About's update row in any state on any OS (sc-134), shared by
// the Dev page and the dev tools panel.
import { onMounted } from 'vue'
import SelectField from '../ui/SelectField.vue'
import {
    devUpdatePreview,
    devUpdatePreviewError,
    loadDevUpdatePreview,
    setDevUpdatePreview,
} from '../../composables/devUpdatePreview'
import { t, type MessageKey } from '../../i18n'
import { UPDATE_PREVIEW_IDS, type UpdatePreview } from '../../shared/appUpdate'

defineProps<{
    /** Unique per mount, since the page and the panel can both be open. */
    id: string
    /** A line on what it does, for the Dev page. */
    hint?: boolean
}>()

const REAL = 'real'

const LABELS: Record<UpdatePreview, MessageKey> = {
    unsupported: 'dev.updatePreview.states.unsupported',
    idle: 'dev.updatePreview.states.idle',
    checking: 'dev.updatePreview.states.checking',
    upToDate: 'dev.updatePreview.states.upToDate',
    downloading: 'dev.updatePreview.states.downloading',
    ready: 'dev.updatePreview.states.ready',
    readyUnnamed: 'dev.updatePreview.states.readyUnnamed',
    available: 'dev.updatePreview.states.available',
    failed: 'dev.updatePreview.states.failed',
}

const options = [
    { value: REAL, label: t('dev.updatePreview.real') },
    ...UPDATE_PREVIEW_IDS.map((id) => ({ value: id, label: t(LABELS[id]) })),
]

const pick = (value: string) =>
    void setDevUpdatePreview(value === REAL ? null : (value as UpdatePreview))

onMounted(() => void loadDevUpdatePreview())
</script>
