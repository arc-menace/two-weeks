<template>
    <article
        ref="root"
        :data-focus-row="certification.id"
        class="bg-card rounded-card shadow-card p-5"
    >
        <SwapTransition>
            <div v-if="draft" class="flex flex-col gap-3">
                <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                <CertificationForm
                    v-model="draft"
                    :id-prefix="`certification-${certification.id}`"
                    :saving="saving"
                    :error="error"
                    @save="save"
                    @cancel="cancel"
                />
            </div>

            <div v-else class="flex flex-col gap-2">
                <header class="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <IconAward class="text-ink-faint h-4 w-4" aria-hidden="true" />
                    <h3 class="text-base font-semibold">{{ certification.name }}</h3>
                    <span v-if="certification.issuer" class="text-ink-soft text-sm">
                        {{ certification.issuer }}
                    </span>
                    <span class="ms-auto flex items-center">
                        <EditButton :label="$t('common.edit')" @click="edit" />
                        <ConfirmButton
                            color="error"
                            density="comfortable"
                            :label="$t('journal.certificationItem.deleteLabel')"
                            :prompt="$t('journal.certificationItem.deletePrompt')"
                            :confirm-label="$t('common.delete')"
                            :busy="deleting"
                            @confirm="remove"
                        >
                            <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                        </ConfirmButton>
                    </span>
                </header>
                <p v-if="details" class="text-ink-soft flex flex-wrap gap-x-1 text-sm">
                    <span>{{ details }}</span>
                    <template v-if="href">
                        <span v-if="details">·</span>
                        <a :href="href" target="_blank" rel="noopener noreferrer" :class="LINK">
                            {{ $t('journal.certificationItem.viewCredential') }}
                        </a>
                    </template>
                </p>
                <a
                    v-else-if="href"
                    :href="href"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="self-start text-sm"
                    :class="LINK"
                >
                    {{ $t('journal.certificationItem.viewCredential') }}
                </a>
                <MarkdownView
                    v-if="certification.description"
                    :source="certification.description"
                />
                <TagList
                    :tags="certification.tags"
                    :years-of="(tag) => journalStore.skillYears.get(skillKey(tag)) ?? null"
                />
                <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>
            </div>
        </SwapTransition>
    </article>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import CertificationForm from './CertificationForm.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import MarkdownView from '../ui/MarkdownView.vue'
import TagList from '../ui/TagList.vue'
import IconAward from '../../assets/icons/award.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useDraftEditor } from '../../composables/draftEditor'
import {
    certificationDraftOf,
    certificationDraftProblem,
    certificationFromDraft,
} from '../../drafts/journalDraft'
import type { Certification } from '../../models'
import { t } from '../../i18n'
import { toSiteUrl } from '../../shared/externalLink'
import { formatCertificationDates, monthOf } from '../../shared/journal'
import { skillKey } from '../../shared/skills'
import { useJournalStore } from '../../store/journal'
import EditButton from '../ui/EditButton.vue'

const LINK = 'text-brand-600 no-underline hover:underline'

const props = defineProps<{ certification: Certification }>()
const journalStore = useJournalStore()

/** 'Issued Mar 2024 · Expires Mar 2027 · Credential ID ABC-123' */
const details = computed(() => {
    const c = props.certification
    const dates = formatCertificationDates(c.issuedMonth, c.expiresMonth, monthOf(new Date()))
    const credential = c.credentialId
        ? t('journal.certificationItem.credentialId', { id: c.credentialId })
        : ''
    return [dates, credential].filter(Boolean).join(' · ')
})

const href = computed(() => toSiteUrl(props.certification.url)?.href ?? null)

const root = useTemplateRef<HTMLElement>('root')
const { draft, saving, deleting, error, changedOutside, reload, edit, cancel, save, remove } =
    useDraftEditor({
        row: () => root.value,
        draftOf: () => certificationDraftOf(props.certification),
        save: (d) =>
            journalStore.updateCertification({
                id: props.certification.id,
                ...certificationFromDraft(d),
            }),
        problem: certificationDraftProblem,
        remove: () => journalStore.deleteCertification(props.certification.id),
    })
</script>
