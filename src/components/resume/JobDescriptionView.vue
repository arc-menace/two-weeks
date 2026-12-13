<template>
    <section
        class="flex h-full min-h-0 flex-col"
        :aria-label="$t('resume.jobDescriptionView.title')"
    >
        <div
            class="border-line text-ink-soft flex min-h-10 flex-none items-center gap-3 border-0 border-b-[1px] border-solid px-3 py-1 text-xs"
        >
            <span>{{ $t('resume.jobDescriptionView.readOnly') }}</span>
            <a
                v-if="postingUrl"
                :href="postingUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="text-brand-600 ms-auto no-underline hover:underline"
            >
                {{ $t('resume.jobDescriptionView.viewPosting') }}
            </a>
        </div>
        <p v-if="!tracker" class="text-ink-faint m-0 p-6 text-center text-sm">
            {{ $t('resume.jobDescriptionView.deleted') }}
        </p>
        <div v-else class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <h2 class="text-ink m-0 text-lg font-semibold">
                {{ tracker.jobListing.jobTitle.trim() || $t('resume.jobDescriptionView.untitled') }}
            </h2>
            <p class="text-ink-soft m-0 mt-1 text-sm">
                {{ companyName || $t('resume.jobDescriptionView.unknownCompany') }}
            </p>
            <MarkdownView v-if="description?.trim()" :source="description" class="mt-4" />
            <p v-else-if="description !== undefined" class="text-ink-faint m-0 mt-4 text-sm">
                {{ $t('resume.jobDescriptionView.noDescription') }}
            </p>
        </div>
    </section>
</template>

<script setup lang="ts">
// An application's listing beside its documents (sc-258). Reads the stores, so an
// edit made elsewhere in the app shows while it is open.
import { computed } from 'vue'
import { useListingDescription } from '../../composables/listingDescription'
import { toSiteUrl } from '../../shared/externalLink'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import MarkdownView from '../ui/MarkdownView.vue'

const props = defineProps<{ trackerId: string }>()

const applicationStore = useApplicationStore()
const companyStore = useCompanyStore()

const tracker = computed(() =>
    applicationStore.applicationTrackers.find((t) => t.id === props.trackerId),
)
const companyName = computed(() => companyStore.nameOf(tracker.value?.jobListing.company))
// Loaded when the tab opens: tracker reads leave it out. Undefined shows nothing until it lands.
const description = useListingDescription(() => tracker.value?.jobListing.id)
const postingUrl = computed(() => toSiteUrl(tracker.value?.jobListing.jobListingUrl ?? null)?.href)
</script>
