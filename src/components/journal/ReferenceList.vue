<template>
    <!-- Each row carries the space under it, so it slides in and out with the row. -->
    <div ref="root" data-focus-list class="flex flex-col">
        <TransitionGroup name="tw-reveal" tag="ul" class="m-0 flex list-none flex-col p-0">
            <li
                v-for="link in experience.references"
                :key="link.id"
                :data-focus-row="link.contact.id"
            >
                <div class="mb-2 flex flex-wrap items-center gap-3">
                    <ContactAvatar :contact="link.contact" />
                    <div class="flex min-w-0 flex-col">
                        <div class="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                class="text-ink cursor-pointer border-0 bg-transparent p-0 text-sm font-semibold hover:underline"
                                @click="emit('editContact', link.contact.id)"
                            >
                                {{ contactFullName(link.contact) }}
                            </button>
                            <span v-if="link.relationship" class="text-ink-soft text-sm capitalize">
                                {{ link.relationship }}
                            </span>
                            <span
                                v-if="link.contact.agreedToBeReference"
                                class="bg-brand-50 text-brand-700 rounded-full px-2 py-0.5 text-xs font-medium"
                            >
                                {{ $t('journal.referenceList.agreed') }}
                            </span>
                        </div>
                        <span v-if="workLine(link.contact)" class="text-ink-faint truncate text-xs">
                            {{ workLine(link.contact) }}
                        </span>
                    </div>

                    <SwapTransition inline class="ms-auto">
                        <div
                            v-if="editingId === link.id && editDraft !== null"
                            class="flex items-center gap-1"
                        >
                            <RelationshipField
                                :id="`ref-${link.id}-relationship`"
                                v-model="editDraft"
                            />
                            <AppButton
                                color="primary"
                                size="small"
                                :loading="busy"
                                @click="saveRelationship"
                            >
                                {{ $t('common.save') }}
                            </AppButton>
                            <AppButton variant="text" size="small" :disabled="busy" @click="cancel">
                                {{ $t('common.cancel') }}
                            </AppButton>
                        </div>
                        <div v-else class="flex items-center">
                            <EditButton
                                :label="$t('common.edit')"
                                @click="startEditing(link.id, link.relationship ?? '')"
                            />
                            <ConfirmButton
                                color="error"
                                density="comfortable"
                                :label="$t('common.remove')"
                                :prompt="$t('journal.referenceList.removePrompt')"
                                :busy="busy"
                                @confirm="remove(link.id, link.contact.id)"
                            >
                                <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                            </ConfirmButton>
                        </div>
                    </SwapTransition>
                    <ChangedOutsideBar
                        v-if="editingId === link.id && changedOutside"
                        class="basis-full"
                        @reload="reload"
                    />
                </div>
            </li>
        </TransitionGroup>

        <SwapTransition>
            <div v-if="addDraft" class="flex flex-wrap items-end gap-3">
                <SearchPicker
                    :id="`ref-add-${experience.id}`"
                    v-model="addDraft.contactId"
                    :items="contactItems"
                    :label="$t('journal.referenceList.person')"
                    :placeholder="$t('journal.referenceList.personPlaceholder')"
                    class="w-72"
                    @create="createContact"
                >
                    <template #icon="{ item }">
                        <ContactAvatar
                            v-if="contactById(item.id)"
                            :contact="contactById(item.id)!"
                            :size="20"
                        />
                    </template>
                </SearchPicker>
                <RelationshipField
                    :id="`ref-add-${experience.id}-relationship`"
                    v-model="addDraft.relationship"
                    :label="$t('journal.referenceList.relationship')"
                />
                <!-- The fields' height, so the shorter buttons center on the inputs, not their labels. -->
                <span class="flex h-11 items-center gap-3">
                    <AppButton
                        variant="flat"
                        color="primary"
                        size="small"
                        :loading="busy"
                        :disabled="!addDraft.contactId"
                        @click="add"
                    >
                        {{ $t('common.add') }}
                    </AppButton>
                    <AppButton variant="text" size="small" :disabled="busy" @click="cancel">
                        {{ $t('common.cancel') }}
                    </AppButton>
                </span>
            </div>
            <div v-else class="flex">
                <AppButton data-focus-fallback variant="tonal" size="small" @click="startAdding">
                    <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                    {{ $t('journal.referenceList.addReference') }}
                </AppButton>
            </div>
        </SwapTransition>

        <p v-if="error" role="alert" class="text-danger mt-2 text-sm">{{ error }}</p>
    </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'

import RelationshipField from './RelationshipField.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import EditButton from '../ui/EditButton.vue'
import ContactAvatar from '../company/ContactAvatar.vue'
import SearchPicker from '../ui/SearchPicker.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { contactFromName } from '../../drafts/contactDraft'
import { removeRowById } from '../../composables/deleteFocus'
import { useListEditor } from '../../composables/listEditor'
import { noUndo } from '../../composables/undo'
import { contactFullName, type Contact, type WorkExperience } from '../../models'
import { t } from '../../i18n'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{ experience: WorkExperience }>()
const emit = defineEmits<{ editContact: [contactId: string] }>()
const journalStore = useJournalStore()

// Adding picks or creates a person, then labels the relationship; editing changes
// only the label, since the person's own details are in the contact modal.
const {
    editingId,
    addDraft,
    editDraft,
    busy,
    error,
    changedOutside,
    reload,
    run,
    startAdding: openAdd,
    startEditing,
    cancel,
    submitAdd,
    submitEdit,
    askBeforeLeaving,
} = useListEditor<{ contactId: string | null; relationship: string }, string>({
    editDraftOf: (id) => {
        const link = props.experience.references.find((r) => r.id === id)
        return link ? (link.relationship ?? '') : null
    },
})

function workLine(contact: Contact) {
    return [contact.jobTitle, contact.company?.name].filter(Boolean).join(' · ')
}

const linkedIds = computed(() => new Set(props.experience.references.map((r) => r.contact.id)))
const contactItems = computed(() =>
    journalStore.contacts
        .filter((c) => !linkedIds.value.has(c.id))
        .map((c) => ({
            id: c.id,
            label: contactFullName(c),
            detail: c.company?.name ?? c.jobTitle ?? undefined,
        })),
)
const contactById = (id: string) => journalStore.contacts.find((c) => c.id === id)

function startAdding() {
    openAdd({ contactId: null, relationship: '' })
}

async function createContact(name: string) {
    const draft = addDraft.value
    if (!draft) return
    await run(async () => {
        draft.contactId = await journalStore.createContact(contactFromName(name), noUndo)
    })
}

async function add() {
    const contactId = addDraft.value?.contactId
    if (!contactId) return
    await submitAdd((draft) =>
        journalStore.addWorkExperienceReference({
            workExperienceId: props.experience.id,
            contactId,
            relationship: draft.relationship.trim() || null,
        }),
    )
}

async function saveRelationship() {
    await submitEdit((relationship, id) =>
        journalStore.updateWorkExperienceReference({
            id,
            relationship: relationship.trim() || null,
        }),
    )
}

askBeforeLeaving(
    () => (addDraft.value ? add() : saveRelationship()),
    () =>
        addDraft.value && !addDraft.value.contactId
            ? t('composables.unsavedEdits.checkForm')
            : null,
)

const root = useTemplateRef<HTMLElement>('root')

async function remove(id: string, contactId: string) {
    await removeRowById(root.value, contactId, () =>
        run(() => journalStore.removeWorkExperienceReference(props.experience.id, id)),
    )
}
</script>
