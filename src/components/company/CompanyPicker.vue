<template>
    <SearchPicker
        :id="id"
        v-model="model"
        v-model:term="term"
        :items="items"
        :label="label ?? $t('company.picker.label')"
        :placeholder="$t('company.picker.placeholder')"
        :error="error"
        :same-name="sameName"
        @create="create"
    >
        <template #icon="{ item }">
            <CompanyLogo v-if="companyById(item.id)" :company="companyById(item.id)!" :size="20" />
        </template>
        <template v-if="termLogo" #lead>
            <ImageOrMonogram
                :src="termLogo"
                :name="term"
                :alt="$t('company.logo.alt', { name: term })"
                :size="20"
            />
        </template>
    </SearchPicker>
</template>

<script setup lang="ts">
// Picks an existing company or creates one from the typed name alone, the same
// way NewCompanyModal does; the details page is where the rest gets filled in.
import { computed, ref } from 'vue'

import CompanyLogo from './CompanyLogo.vue'
import ImageOrMonogram from '../ui/ImageOrMonogram.vue'
import SearchPicker from '../ui/SearchPicker.vue'
import { ipcErrorMessage } from '../../composables/ipcError'
import { noUndo } from '../../composables/undo'
import { companyNameKey } from '../../shared/companyName'
import { useCompanyStore } from '../../store/companies'

withDefaults(
    defineProps<{
        id: string
        label?: string
        /** A logo for the typed name, which no company has yet; shown where a picked one's is. */
        termLogo?: string | null
    }>(),
    { label: undefined, termLogo: null },
)

const model = defineModel<string | null>({ required: true })
/** The typed or suggested name while no company is picked. */
const term = defineModel<string>('term', { default: '' })
const companyStore = useCompanyStore()
const error = ref<string | undefined>(undefined)

const items = computed(() => companyStore.companies.map((c) => ({ id: c.id, label: c.name })))
const companyById = (id: string) => companyStore.companies.find((c) => c.id === id)
/** "Acme, Inc." lists Acme in place of offering to create it. */
const sameName = (label: string, typed: string) => companyNameKey(label) === companyNameKey(typed)

async function create(name: string) {
    error.value = undefined
    try {
        model.value = await companyStore.createCompany(
            {
                name,
                url: null,
                phone: null,
                description: null,
                reviewsUrl: null,
                reviewsRating: null,
            },
            noUndo,
        )
    } catch (err) {
        error.value = ipcErrorMessage(err)
    }
}
</script>
