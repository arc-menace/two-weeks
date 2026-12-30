<template>
    <div class="flex flex-col gap-2">
        <SelectField
            :id="id"
            :model-value="location?.id ?? ''"
            :label="$t('application.commuteField.office')"
            :options="options"
            @update:model-value="pick"
        />
        <p v-if="location && summary" class="text-ink-soft m-0 text-sm">{{ summary }}</p>
        <div v-if="location" class="flex flex-wrap items-center gap-1">
            <AppButton variant="tonal" size="small" @click="openModal(location.id)">
                <IconPen class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{
                    summary
                        ? $t('application.commuteField.editCommute')
                        : $t('application.commuteField.addCommute')
                }}
            </AppButton>
            <template v-if="homeAddress">
                <AppButton variant="tonal" size="small" @click="openGoogle('arrive')">
                    <IconRoute class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{
                        $t('application.commuteField.googleArrive', { time: hourText(ARRIVE_HOUR) })
                    }}
                </AppButton>
                <AppButton variant="tonal" size="small" @click="openGoogle('leave')">
                    <IconRoute class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('application.commuteField.googleLeave', { time: hourText(LEAVE_HOUR) }) }}
                </AppButton>
                <AppButton v-if="isMac" variant="tonal" size="small" @click="openApple">
                    <IconRoute class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('application.commuteField.appleMaps') }}
                </AppButton>
            </template>
            <p v-else class="text-ink-faint m-0 ms-2 text-xs">
                {{ $t('application.commuteField.noHomeAddress') }}
            </p>
        </div>

        <CompanyLocationModal
            v-model="modalOpen"
            :company-id="companyId"
            :location-id="editingId"
            @saved="locationId = $event"
        />
    </div>
</template>

<script setup lang="ts">
// The office a listing is at, picked from its company's locations, with the
// commute it means and links to look the drive up (sc-322). The figures are the
// location's, so every listing at the office shows the same ones.
import { computed, ref } from 'vue'

import CompanyLocationModal from '../company/CompanyLocationModal.vue'
import SelectField from '../ui/SelectField.vue'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import IconRoute from '../../assets/icons/route.svg?component'
import { locationName } from '../../drafts/companyLocationDraft'
import {
    appleMapsCommuteUrl,
    ARRIVE_HOUR,
    commuteDaysPerWeek,
    formatCommuteMiles,
    formatCommuteMinutes,
    googleMapsCommuteUrl,
    LEAVE_HOUR,
    nextTypicalCommute,
    weeklyCommuteMinutes,
} from '../../shared/commute'
import { useCompanyStore } from '../../store/companies'
import { useUserStore } from '../../store/user'
import AppButton from '../ui/AppButton.vue'
import { formatTime, t } from '../../i18n'
import { isMac } from '../../composables/macFullScreen'

const props = defineProps<{
    id: string
    companyId: string
    workplaceType: string | null
    onsiteDaysPerWeek: number | null
}>()
const locationId = defineModel<string | null>({ required: true })

const companyStore = useCompanyStore()
const userStore = useUserStore()

const ADD = '__add'
const locations = computed(() => companyStore.locationsOf(props.companyId))
const location = computed(() => locations.value.find((l) => l.id === locationId.value) ?? null)
const options = computed(() => [
    { value: '', label: t('application.commuteField.notSpecified') },
    ...locations.value.map((l) => ({ value: l.id, label: locationName(l) })),
    { value: ADD, label: t('application.commuteField.addLocation') },
])

// The same modal as the company page, so a commute edited here shows on every listing at the office.
const modalOpen = ref(false)
const editingId = ref<string | null>(null)

function openModal(id: string | null) {
    editingId.value = id
    modalOpen.value = true
}

function pick(value: string) {
    if (value === ADD) openModal(null)
    else locationId.value = value || null
}

/** "35 min, 18 miles one way · 1h 10m round trip · 3h 30m a week". */
const summary = computed(() => {
    const at = location.value
    if (!at) return null
    const oneWay = [
        at.commuteMinutes !== null ? formatCommuteMinutes(at.commuteMinutes) : null,
        at.commuteMiles !== null ? formatCommuteMiles(at.commuteMiles) : null,
    ].filter(Boolean)
    if (!oneWay.length) return null
    const parts = [t('application.commuteField.oneWay', { distance: oneWay.join(', ') })]
    if (at.commuteMinutes !== null) {
        parts.push(
            t('application.commuteField.roundTrip', {
                time: formatCommuteMinutes(at.commuteMinutes * 2),
            }),
        )
        const days = commuteDaysPerWeek(props.workplaceType, props.onsiteDaysPerWeek)
        const weekly = weeklyCommuteMinutes(at.commuteMinutes, days)
        if (weekly !== null) {
            parts.push(t('application.commuteField.weekly', { time: formatCommuteMinutes(weekly) }))
        }
    }
    return parts.join(' · ')
})

const homeAddress = computed(() => userStore.user?.homeAddress ?? null)

const hourText = (hour: number) => formatTime(new Date(2000, 0, 1, hour))

// window.open goes through main's link guard, which hands the url to the OS.
function openGoogle(mode: 'arrive' | 'leave') {
    if (!homeAddress.value || !location.value) return
    const [from, to] =
        mode === 'arrive'
            ? [homeAddress.value, location.value.address]
            : [location.value.address, homeAddress.value]
    const at = nextTypicalCommute(new Date(), mode === 'arrive' ? ARRIVE_HOUR : LEAVE_HOUR)
    window.open(googleMapsCommuteUrl(from, to, mode, at), '_blank')
}

function openApple() {
    if (!homeAddress.value || !location.value) return
    window.open(appleMapsCommuteUrl(homeAddress.value, location.value.address), '_blank')
}
</script>
