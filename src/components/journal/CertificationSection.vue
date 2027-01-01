<template>
    <JournalSection
        id="certifications"
        data-focus-list
        :title="$t('journal.certificationSection.title')"
    >
        <template #actions>
            <AddButton
                :label="$t('journal.certificationSection.add')"
                data-focus-fallback
                :disabled="draft !== null"
                @click="startAdding"
            />
        </template>

        <div class="flex flex-col gap-4">
            <div v-if="draft" class="bg-card rounded-card shadow-card flex flex-col gap-5 p-5">
                <h3 class="-mb-1 text-base font-semibold">
                    {{ $t('journal.certificationSection.newHeading') }}
                </h3>
                <CertificationForm
                    v-model="draft"
                    id-prefix="certification-new"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancel"
                />
            </div>

            <CertificationItem v-for="item in sorted" :key="item.id" :certification="item" />

            <div
                v-if="sorted.length === 0 && !draft"
                class="bg-card rounded-card shadow-card text-ink-soft px-5 py-8 text-center text-sm"
            >
                {{ $t('journal.certificationSection.empty') }}
            </div>
        </div>
    </JournalSection>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import CertificationForm from './CertificationForm.vue'
import CertificationItem from './CertificationItem.vue'
import JournalSection from './JournalSection.vue'
import { useDraftEditor } from '../../composables/draftEditor'
import {
    certificationDraftOf,
    certificationDraftProblem,
    certificationFromDraft,
} from '../../drafts/journalDraft'
import { compareCertifications } from '../../shared/journal'
import { useJournalStore } from '../../store/journal'
import AddButton from '../ui/AddButton.vue'

const journalStore = useJournalStore()

const sorted = computed(() => [...journalStore.certifications].sort(compareCertifications))

const { draft, saving, error, edit, cancel, save } = useDraftEditor({
    draftOf: () => certificationDraftOf(null),
    save: (d) => journalStore.createCertification(certificationFromDraft(d)),
    problem: certificationDraftProblem,
    newItem: true,
})

function startAdding() {
    edit()
    journalStore.setJournalCollapsed('section:certifications', false)
}
</script>
