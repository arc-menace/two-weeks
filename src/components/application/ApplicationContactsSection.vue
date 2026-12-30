<template>
    <PaneSection data-focus-list :title="$t('application.contactsSection.title')">
        <template #actions>
            <AppButton
                v-if="!adding"
                data-focus-fallback
                variant="tonal"
                size="small"
                @click="startAdding"
            >
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('common.add') }}
            </AppButton>
        </template>

        <div ref="root" class="flex flex-col gap-2">
            <ul v-if="links.length > 0" class="m-0 flex list-none flex-col gap-1.5 p-0">
                <li
                    v-for="{ link, contact } in links"
                    :key="link.id"
                    :data-focus-row="contact.id"
                    class="flex flex-col gap-1"
                >
                    <div class="flex min-w-0 items-center gap-2.5">
                        <ContactAvatar :contact="contact" :size="28" />
                        <div class="min-w-0 flex-1">
                            <div class="flex min-w-0 items-baseline gap-2">
                                <button
                                    type="button"
                                    class="text-ink min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-sm font-semibold hover:underline"
                                    @click="openContact(contact.id)"
                                >
                                    {{ contactFullName(contact) }}
                                </button>
                                <span
                                    v-if="link.role"
                                    class="text-ink-soft shrink-0 text-xs capitalize"
                                >
                                    {{ link.role }}
                                </span>
                            </div>
                            <span
                                v-if="workLine(contact)"
                                class="text-ink-faint block truncate text-xs"
                            >
                                {{ workLine(contact) }}
                            </span>
                        </div>

                        <span v-if="editingId !== link.id" class="flex shrink-0 items-center">
                            <AppButton
                                icon
                                variant="text"
                                size="small"
                                :aria-label="$t('application.contactsSection.editRole')"
                                :title="$t('application.contactsSection.editRole')"
                                :disabled="busy"
                                @click="startEditing(link.id, link.role ?? '')"
                            >
                                <IconPen class="h-3.5 w-3.5" aria-hidden="true" />
                            </AppButton>
                            <ConfirmButton
                                class="tw-delete"
                                :label="$t('common.remove')"
                                :prompt="$t('application.contactsSection.removePrompt')"
                                :busy="busy"
                                @confirm="remove(link.id, contact.id)"
                            >
                                <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                            </ConfirmButton>
                        </span>
                    </div>

                    <ChangedOutsideBar
                        v-if="editingId === link.id && changedOutside"
                        class="ms-[2.375rem]"
                        @reload="reload"
                    />
                    <div
                        v-if="editingId === link.id && editDraft !== null"
                        class="flex flex-wrap items-end gap-2 ps-[2.375rem]"
                    >
                        <RelationshipField
                            :id="`app-contact-${link.id}-role`"
                            v-model="editDraft"
                            :label="$t('application.contactsSection.role')"
                            :suggestions="roleSuggestions"
                            :placeholder="$t('application.contactsSection.rolePlaceholder')"
                            class="min-w-0 flex-1"
                        />
                        <!-- The field's height, so the shorter buttons center on its input, not its label. -->
                        <span class="flex h-11 items-center gap-2">
                            <AppButton
                                color="primary"
                                size="small"
                                :loading="busy"
                                @click="saveRole"
                            >
                                {{ $t('common.save') }}
                            </AppButton>
                            <AppButton variant="text" size="small" :disabled="busy" @click="cancel">
                                {{ $t('common.cancel') }}
                            </AppButton>
                        </span>
                    </div>
                </li>
            </ul>

            <div v-if="addDraft" class="flex flex-wrap items-end gap-3">
                <SearchPicker
                    :id="`app-contact-add-${tracker.id}`"
                    v-model="addDraft.contactId"
                    :items="contactItems"
                    :label="$t('application.contactsSection.person')"
                    :placeholder="$t('application.contactsSection.personPlaceholder')"
                    class="min-w-56 flex-1"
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
                    :id="`app-contact-add-${tracker.id}-role`"
                    v-model="addDraft.role"
                    :label="$t('application.contactsSection.role')"
                    :suggestions="roleSuggestions"
                    :placeholder="$t('application.contactsSection.rolePlaceholder')"
                    class="min-w-40 flex-1"
                />
                <!-- The fields' height, so the shorter buttons center on the inputs, not their labels. -->
                <span class="flex h-11 items-center gap-1">
                    <AppButton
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

            <p v-if="error" role="alert" class="text-danger text-sm">{{ error }}</p>
        </div>

        <ContactModal
            v-model="modalOpen"
            :contact-id="editingContactId"
            :company-id="tracker.jobListing.company?.id ?? null"
        />
    </PaneSection>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'

import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ContactAvatar from '../company/ContactAvatar.vue'
import ContactModal from '../company/ContactModal.vue'
import PaneSection from '../ui/PaneSection.vue'
import RelationshipField from '../journal/RelationshipField.vue'
import SearchPicker from '../ui/SearchPicker.vue'
import IconPen from '../../assets/icons/pen-to-square.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { contactFromName } from '../../drafts/contactDraft'
import { removeRowById } from '../../composables/deleteFocus'
import { useListEditor } from '../../composables/listEditor'
import { noUndo } from '../../composables/undo'
import { t, type MessageKey } from '../../i18n'
import { contactFullName, type ApplicationTracker, type Contact } from '../../models'
import { useApplicationStore } from '../../store/applications'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

// Keys at module level: the locale is set after import. A picked role saves as the translated text.
const ROLE_SUGGESTIONS: MessageKey[] = [
    'application.contactsSection.roles.recruiter',
    'application.contactsSection.roles.hiringManager',
    'application.contactsSection.roles.interviewer',
    'application.contactsSection.roles.referrer',
]
const roleSuggestions = computed(() => ROLE_SUGGESTIONS.map((key) => t(key)))

const props = defineProps<{ tracker: ApplicationTracker }>()
const applicationStore = useApplicationStore()
const journalStore = useJournalStore()

// Adding picks or creates a person, then labels their role; editing changes only the role.
const {
    adding,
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
} = useListEditor<{ contactId: string | null; createdId: string | null; role: string }, string>({
    editDraftOf: (id) => {
        const link = props.tracker.contacts.find((c) => c.id === id)
        return link ? (link.role ?? '') : null
    },
})

const contactById = (id: string) => journalStore.contacts.find((c) => c.id === id)

// A push re-reads a link and its new contact separately (a CLI add), so the link can land a moment first.
const links = computed(() =>
    props.tracker.contacts.flatMap((link) => {
        const contact = contactById(link.contactId)
        return contact ? [{ link, contact }] : []
    }),
)

function workLine(contact: Contact) {
    return [contact.jobTitle, contact.company?.name].filter(Boolean).join(' · ')
}

const linkedIds = computed(() => new Set(props.tracker.contacts.map((c) => c.contactId)))
const contactItems = computed(() =>
    journalStore.contacts
        .filter((c) => !linkedIds.value.has(c.id))
        .map((c) => ({
            id: c.id,
            label: contactFullName(c),
            detail: c.company?.name ?? c.jobTitle ?? undefined,
        })),
)

function startAdding() {
    openAdd({ contactId: null, createdId: null, role: '' })
}

// Made at the listing's company, since that's where a recruiter or interviewer usually works.
async function createContact(name: string) {
    const draft = addDraft.value
    if (!draft) return
    await run(async () => {
        draft.contactId = await journalStore.createContact(
            { ...contactFromName(name), companyId: props.tracker.jobListing.company?.id ?? null },
            noUndo,
        )
        // Usage counts people made here; picking someone else afterwards isn't one.
        draft.createdId = draft.contactId
    })
}

async function add() {
    const contactId = addDraft.value?.contactId
    if (!contactId) return
    await submitAdd((draft) =>
        applicationStore.addApplicationContact({
            applicationTrackerId: props.tracker.id,
            contactId,
            role: draft.role.trim() || null,
            createdContact: contactId === draft.createdId,
        }),
    )
}

async function saveRole() {
    await submitEdit((role, id) =>
        applicationStore.updateApplicationContact({ id, role: role.trim() || null }),
    )
}

const root = useTemplateRef<HTMLElement>('root')

async function remove(id: string, contactId: string) {
    await removeRowById(root.value, contactId, () =>
        run(() => applicationStore.removeApplicationContact(props.tracker.id, id)),
    )
}

// The person's own details live in the contact modal.
const modalOpen = ref(false)
const editingContactId = ref<string | null>(null)

function openContact(id: string) {
    editingContactId.value = id
    modalOpen.value = true
}

// This component stays mounted when the selected application changes.
watch(() => props.tracker.id, cancel)
</script>

<style scoped>
.tw-delete :deep(.tw-btn:not(:disabled):hover) {
    color: var(--color-danger);
}
</style>
