<template>
    <section>
        <div class="flex items-center gap-2">
            <h2 class="text-ink-soft text-sm font-medium">{{ $t('company.locations.heading') }}</h2>
            <AppButton variant="tonal" size="small" class="ms-auto" @click="openModal(null)">
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('company.locations.add') }}
            </AppButton>
        </div>
        <p v-if="locations.length === 0" class="mt-2 text-sm text-ink-soft">
            {{ $t('company.locations.empty') }}
        </p>
        <ul v-else class="m-0 mt-2 flex list-none flex-col gap-3 p-0">
            <li v-for="location in locations" :key="location.id" class="flex flex-col">
                <button
                    type="button"
                    class="text-ink cursor-pointer self-start border-0 bg-transparent p-0 text-start text-sm font-semibold hover:underline"
                    @click="openModal(location.id)"
                >
                    {{ locationName(location) }}
                </button>
                <span v-if="location.label" class="text-ink-soft text-sm">
                    {{ location.address }}
                </span>
                <span v-if="commute(location)" class="text-ink-faint text-xs">
                    {{ commute(location) }}
                </span>
            </li>
        </ul>

        <CompanyLocationModal
            v-model="modalOpen"
            :company-id="company.id"
            :location-id="editingId"
        />
    </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import CompanyLocationModal from './CompanyLocationModal.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import { locationName } from '../../drafts/companyLocationDraft'
import { t } from '../../i18n'
import type { Company, CompanyLocation } from '../../models'
import { formatCommuteMiles, formatCommuteMinutes } from '../../shared/commute'
import { useCompanyStore } from '../../store/companies'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{ company: Company }>()
const companyStore = useCompanyStore()

const locations = computed(() => companyStore.locationsOf(props.company.id))

/** "35 min, 18 miles one way". */
function commute(location: CompanyLocation): string | null {
    const minutes =
        location.commuteMinutes !== null ? formatCommuteMinutes(location.commuteMinutes) : null
    const miles = location.commuteMiles !== null ? formatCommuteMiles(location.commuteMiles) : null
    if (minutes && miles) return t('company.locations.commuteBoth', { minutes, miles })
    const one = minutes ?? miles
    return one ? t('company.locations.commuteOne', { distance: one }) : null
}

// null opens the modal on a new location at this company.
const modalOpen = ref(false)
const editingId = ref<string | null>(null)

function openModal(locationId: string | null) {
    editingId.value = locationId
    modalOpen.value = true
}
</script>
