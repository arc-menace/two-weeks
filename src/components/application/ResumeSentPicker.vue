<template>
    <div class="flex flex-col">
        <SearchPicker
            id="status-event-resume"
            v-model="pickedId"
            :label="$t('application.resumeSentPicker.label')"
            :placeholder="$t('application.resumeSentPicker.placeholder')"
            :items="choices.map((c) => c.item)"
            :allow-create="false"
            keep-order
        />
        <p v-if="loadError" role="alert" class="text-danger mt-1 text-xs">{{ loadError }}</p>
        <p v-else class="text-ink-faint mt-1 text-xs">
            {{ $t('application.resumeSentPicker.hint') }}
        </p>
    </div>
</template>

<script setup lang="ts">
// Linked resumes first, then the folder's other resumes, which saving links.
import { computed, ref, watch } from 'vue'

import SearchPicker from '../ui/SearchPicker.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { resumeLinks, samePick, type ResumeSentPick } from '../../drafts/resumeSent'
import type { ApplicationDocument, ApplicationDocumentTarget } from '../../models'
import { attachedLabels } from '../../shared/documentExport'
import type { DocumentEntry } from '../../shared/documents'
import { useApplicationStore } from '../../store/applications'
import { t } from '../../i18n'

const props = defineProps<{ trackerId: string }>()
const applicationStore = useApplicationStore()

const model = defineModel<ResumeSentPick | null>({ required: true })

const targets = ref(new Map<string, ApplicationDocumentTarget>())
const entries = ref<DocumentEntry[]>([])
const loadError = ref<string | null>(null)

// Read when the field shows, like the Documents section, so a rename elsewhere is picked up.
watch(
    () => props.trackerId,
    async (trackerId) => {
        loadError.value = null
        try {
            const [found, index] = await Promise.all([
                window.api.resolveApplicationDocuments(trackerId),
                window.api.indexDocuments(),
            ])
            if (trackerId !== props.trackerId) return
            targets.value = new Map(found.map((t) => [t.id, t]))
            entries.value = index
        } catch (err) {
            loadError.value = ipcErrorMessage(err)
        }
    },
    { immediate: true },
)

function linkName(link: ApplicationDocument) {
    const name = targets.value.get(link.id)?.name
    if (name) return name
    if (link.fileName) return link.fileName
    return t('application.resumeSentPicker.missingDocument')
}

const choices = computed(() => {
    const documents = applicationStore.documentsOf(props.trackerId)
    const links = resumeLinks(documents)
    // From every document, so a file reads the same here as in the Documents section.
    const attached = attachedLabels(documents)
    const linkedIds = new Set(links.map((d) => d.documentId).filter(Boolean))
    const linked = links.map((link) => ({
        pick: { type: 'link', id: link.id } as const,
        item: {
            id: `link:${link.id}`,
            label: linkName(link),
            note: attached.get(link.id),
            detail: t('application.resumeSentPicker.linked'),
        },
    }))
    // Templates are what resumes are copied from, never what gets sent.
    const others = entries.value
        .filter(
            (e) =>
                e.type === 'document' &&
                e.kind === 'resume' &&
                e.template === null &&
                !(e.id && linkedIds.has(e.id)),
        )
        .sort((a, b) => b.modified.getTime() - a.modified.getTime())
        .map((e) => ({
            pick: { type: 'document', path: e.path } as const,
            item: { id: `doc:${e.path}`, label: e.path },
        }))
    return [...linked, ...others]
})

const pickedId = computed({
    get: () => choices.value.find((c) => samePick(c.pick, model.value))?.item.id ?? null,
    set: (id: string | null) =>
        (model.value = choices.value.find((c) => c.item.id === id)?.pick ?? null),
})
</script>
