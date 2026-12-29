<template>
    <div class="@container flex flex-col gap-6">
        <section class="flex flex-col gap-4">
            <h3 class="text-ink text-base font-semibold">
                {{ $t('application.jobListingFields.listing') }}
            </h3>
            <slot name="url">
                <TextField
                    :id="`${id}-url`"
                    v-model="model.jobListingUrl"
                    :label="$t('application.jobListingFields.url')"
                    :placeholder="$t('application.jobListingFields.urlPlaceholder')"
                />
            </slot>
            <div class="grid gap-4 @2xl:grid-cols-2">
                <TextField
                    v-if="!hideTitle"
                    :id="`${id}-title`"
                    v-model="model.jobTitle"
                    :label="$t('application.jobListingFields.jobTitle')"
                    :placeholder="titlePlaceholder"
                />
                <template v-if="!hideCompany">
                    <CompanyPicker
                        :id="`${id}-company`"
                        data-tour="listing-company"
                        v-model="model.companyId"
                        v-model:term="companyTerm"
                        :term-logo="companyTermLogo"
                    />
                    <CompanyPicker
                        :id="`${id}-hirer`"
                        v-model="model.hirerId"
                        :label="$t('application.jobListingFields.hirer')"
                    />
                </template>
                <TextField
                    :id="`${id}-date-posted`"
                    v-model="model.datePosted"
                    type="date"
                    :label="$t('application.jobListingFields.datePosted')"
                />
                <slot name="origin" />
            </div>
        </section>

        <section class="flex flex-col gap-4">
            <h3 class="text-ink text-base font-semibold">
                {{ $t('application.jobListingFields.position') }}
            </h3>
            <div class="grid grid-cols-2 gap-4 @2xl:grid-cols-4">
                <SelectField
                    :id="`${id}-employment-type`"
                    v-model="model.employmentType"
                    :label="$t('application.jobListingFields.employment')"
                    :options="optionsWith(EMPLOYMENT_TYPES, model.employmentType)"
                />
                <SelectField
                    :id="`${id}-engagement-type`"
                    v-model="model.engagementType"
                    :label="$t('application.jobListingFields.engagement')"
                    :options="optionsWith(ENGAGEMENT_TYPES, model.engagementType)"
                />
                <SelectField
                    :id="`${id}-workplace-type`"
                    v-model="model.workplaceType"
                    :label="$t('application.jobListingFields.workplace')"
                    :options="optionsWith(WORKPLACE_TYPES, model.workplaceType)"
                />
                <SelectField
                    :id="`${id}-seniority`"
                    v-model="model.seniority"
                    :label="$t('application.jobListingFields.seniority')"
                    :options="optionsWith(SENIORITY_LEVELS, model.seniority)"
                />
            </div>
            <div class="flex flex-wrap items-start gap-4">
                <TextField
                    v-if="showsOnsiteDays(model)"
                    :id="`${id}-onsite-days`"
                    v-model="model.onsiteDaysPerWeek"
                    type="number"
                    :label="$t('application.jobListingFields.onsiteDays')"
                    input-class="w-20"
                    min="0"
                    :max="MAX_ONSITE_DAYS"
                    :error="onsiteDaysProblem(model) ?? undefined"
                />
                <TextField
                    v-if="showsContractLength(model)"
                    :id="`${id}-contract-length`"
                    v-model="model.contractLengthMonths"
                    type="number"
                    :label="$t('application.jobListingFields.contractLength')"
                    :suffix="$t('application.jobListingFields.months')"
                    input-class="w-20"
                    min="1"
                    :max="MAX_CONTRACT_LENGTH_MONTHS"
                    :error="contractLengthProblem(model) ?? undefined"
                />
                <TextField
                    :id="`${id}-travel`"
                    v-model="model.travelPercent"
                    type="number"
                    :label="$t('application.jobListingFields.travel')"
                    suffix="%"
                    input-class="w-20"
                    min="0"
                    :max="MAX_TRAVEL_PERCENT"
                    :error="travelProblem(model) ?? undefined"
                />
                <TextField
                    :id="`${id}-location`"
                    v-model="model.location"
                    :label="$t('application.jobListingFields.location')"
                    :placeholder="$t('application.jobListingFields.locationPlaceholder')"
                    class="min-w-60 flex-1"
                />
            </div>
            <CommuteField
                v-if="showsOffice(model) && model.companyId"
                :id="`${id}-office`"
                v-model="model.companyLocationId"
                :company-id="model.companyId"
                :workplace-type="model.workplaceType || null"
                :onsite-days-per-week="onsiteDays"
            />
            <ListingSkillsInput :id="`${id}-skills`" v-model="model.skills" />
        </section>

        <section v-if="$slots.pay" class="flex flex-col gap-4">
            <h3 class="text-ink text-base font-semibold">
                {{ $t('application.jobListingFields.compensation') }}
            </h3>
            <slot name="pay" />
        </section>

        <MarkdownField
            v-if="!hideDescription"
            :id="`${id}-description`"
            v-model="model.description"
            :label="$t('application.jobListingFields.description')"
            :placeholder="$t('application.jobListingFields.descriptionPlaceholder')"
            :revision="model"
        />
    </div>
</template>

<script setup lang="ts">
// A listing's fields, shared by the Add modal and the details pane. The caller
// owns the draft and saves it through jobListingFromDraft. The modal swaps in
// its own url field (it reads a pasted listing) through the `url` slot, the
// details pane edits the title in its header and the description in its own
// section (hideTitle, hideDescription), and either caller puts a
// CompensationEditor in the `pay` slot and an OriginField, which saves on the
// application, in `origin`. Columns go two wide when the container has the room.
import { computed } from 'vue'

import CommuteField from './CommuteField.vue'
import CompanyPicker from '../company/CompanyPicker.vue'
import ListingSkillsInput from './ListingSkillsInput.vue'
import MarkdownField from '../ui/MarkdownField.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import {
    contractLengthProblem,
    onsiteDaysProblem,
    showsContractLength,
    showsOffice,
    showsOnsiteDays,
    travelProblem,
    jobListingFromDraft,
    type JobListingDraft,
} from '../../drafts/jobListingDraft'
import {
    EMPLOYMENT_TYPES,
    ENGAGEMENT_TYPES,
    MAX_CONTRACT_LENGTH_MONTHS,
    MAX_ONSITE_DAYS,
    MAX_TRAVEL_PERCENT,
    SENIORITY_LEVELS,
    WORKPLACE_TYPES,
} from '../../shared/jobListing'
import { t } from '../../i18n'

defineProps<{
    /** Prefix for the inputs' ids. */
    id: string
    titlePlaceholder?: string
    /** The caller edits these fields itself. */
    hideTitle?: boolean
    hideCompany?: boolean
    hideDescription?: boolean
    /** See CompanyPicker's `termLogo`. */
    companyTermLogo?: string | null
}>()

const model = defineModel<JobListingDraft>({ required: true })
/** The typed onsite days, when they are a valid count. */
const onsiteDays = computed(() => jobListingFromDraft(model.value).onsiteDaysPerWeek)
/** A company name typed or filled into the picker but not picked. */
const companyTerm = defineModel<string>('companyTerm', { default: '' })

type Option = { value: string; label: string }

/** The known values, plus the draft's own if it is not one of them. The
 *  columns are open text, so a value from elsewhere stays selectable instead of
 *  reading as "Not specified" and being erased by the next save. */
function optionsWith(known: readonly Option[], current: string): Option[] {
    const options = [{ value: '', label: t('application.jobListingFields.notSpecified') }, ...known]
    if (current && !known.some((o) => o.value === current)) {
        options.push({ value: current, label: current })
    }
    return options
}
</script>
