<template>
    <!-- The outer gap insets the scrollbar from the window edge. -->
    <div class="h-full min-h-0 w-full py-page-gap pe-page-gap" data-tour="journal-page">
        <div class="h-full overflow-y-auto px-page-gap">
            <div class="mx-auto flex max-w-4xl flex-col gap-8 pb-8">
                <header class="flex items-center gap-4">
                    <h1 class="text-xl font-semibold">{{ $t('pages.journal.heading') }}</h1>
                    <AppButton
                        v-if="aiEnabled"
                        variant="tonal"
                        size="small"
                        color="ai"
                        class="ms-auto flex-none"
                        @click="importOpen = true"
                    >
                        <IconFileImport class="me-1.5 h-3 w-3" aria-hidden="true" />
                        {{ $t('pages.journal.importFromResume') }}
                    </AppButton>
                </header>

                <ProfileSection />
                <NotesSection />
                <WorkExperienceSection />
                <StandaloneEntriesSection />
                <EducationSection />
                <CertificationSection />
                <AwardSection />
                <SkillsSection />
            </div>
        </div>
        <ResumeImportDialog v-if="aiEnabled" v-model="importOpen" />
        <UnsavedChangesDialog ref="unsaved" />
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AwardSection from '../components/journal/AwardSection.vue'
import CertificationSection from '../components/journal/CertificationSection.vue'
import EducationSection from '../components/journal/EducationSection.vue'
import NotesSection from '../components/journal/NotesSection.vue'
import ProfileSection from '../components/journal/ProfileSection.vue'
import ResumeImportDialog from '../components/journal/ResumeImportDialog.vue'
import SkillsSection from '../components/journal/SkillsSection.vue'
import StandaloneEntriesSection from '../components/journal/StandaloneEntriesSection.vue'
import WorkExperienceSection from '../components/journal/WorkExperienceSection.vue'
import IconFileImport from '../assets/icons/file-import.svg?component'
import { useUnsavedEditsGuard } from '../composables/unsavedEdits'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import AppButton from '../components/ui/AppButton.vue'
import UnsavedChangesDialog from '../components/ui/UnsavedChangesDialog.vue'

const deviceStore = useDeviceSettingsStore()
// Reading a resume is AI-only (sc-327), like the interview.
const aiEnabled = computed(() => deviceStore.aiEnabled)
const importOpen = ref(false)
useUnsavedEditsGuard()
</script>
