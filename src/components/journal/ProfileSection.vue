<template>
    <JournalSection id="profile" :title="$t('journal.profileSection.title')">
        <template #actions>
            <EditButton
                :label="$t('journal.profileSection.edit')"
                :disabled="draft !== null"
                @click="startEditing"
            />
        </template>

        <div class="bg-card rounded-card shadow-card p-5">
            <SwapTransition>
                <div v-if="draft" class="flex flex-col gap-4">
                    <ChangedOutsideBar v-if="changedOutside" @reload="reload" />
                    <form id="profile-form" class="flex flex-col gap-4" @submit.prevent="submit">
                        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <TextField
                                id="profile-first-name"
                                v-model="draft.firstName"
                                :label="$t('journal.profileSection.firstName')"
                                autocomplete="given-name"
                            />
                            <TextField
                                id="profile-last-name"
                                v-model="draft.lastName"
                                :label="$t('journal.profileSection.lastName')"
                                autocomplete="family-name"
                            />
                            <TextField
                                id="profile-email"
                                v-model="draft.email"
                                :label="$t('journal.profileSection.email')"
                                type="email"
                                autocomplete="email"
                            />
                            <TextField
                                id="profile-phone"
                                v-model="draft.phone"
                                :label="$t('journal.profileSection.phone')"
                                type="tel"
                                autocomplete="tel"
                            />
                            <TextField
                                id="profile-location"
                                v-model="draft.location"
                                :label="$t('journal.profileSection.location')"
                                :placeholder="$t('journal.profileSection.locationPlaceholder')"
                            />
                        </div>

                        <div class="flex flex-col">
                            <span class="text-ink text-sm font-medium">{{
                                $t('journal.profileSection.links')
                            }}</span>
                            <datalist id="profile-link-labels">
                                <option
                                    v-for="label in profileLinkLabels()"
                                    :key="label"
                                    :value="label"
                                />
                            </datalist>
                            <div class="mt-1.5 flex flex-col gap-2">
                                <div
                                    v-for="(link, index) in draft.links"
                                    :key="linkRows.keyOf(link)"
                                    :ref="linkRows.rowRef(link)"
                                    class="flex items-center gap-2"
                                >
                                    <input
                                        v-model="link.label"
                                        :aria-label="
                                            $t('journal.profileSection.linkLabel', { n: index + 1 })
                                        "
                                        list="profile-link-labels"
                                        autocomplete="off"
                                        class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 w-36 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                                        :placeholder="
                                            $t('journal.profileSection.linkLabelPlaceholder')
                                        "
                                    />
                                    <input
                                        v-model="link.url"
                                        :aria-label="
                                            $t('journal.profileSection.linkUrl', { n: index + 1 })
                                        "
                                        autocomplete="off"
                                        class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 min-w-0 flex-1 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                                        :placeholder="
                                            $t('journal.profileSection.linkUrlPlaceholder')
                                        "
                                    />
                                    <AppButton
                                        variant="text"
                                        size="small"
                                        color="error"
                                        icon
                                        density="comfortable"
                                        data-row-control="remove"
                                        :aria-label="
                                            $t('journal.profileSection.removeLink', {
                                                n: index + 1,
                                            })
                                        "
                                        :title="
                                            $t('journal.profileSection.removeLink', {
                                                n: index + 1,
                                            })
                                        "
                                        @click="linkRows.removeAt(draft.links, index)"
                                    >
                                        <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                                    </AppButton>
                                </div>
                                <AppButton
                                    ref="addLink"
                                    variant="tonal"
                                    size="small"
                                    class="self-start"
                                    :disabled="draft.links.length >= MAX_PROFILE_LINKS"
                                    @click="draft.links.push({ label: '', url: '' })"
                                >
                                    <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                                    {{ $t('journal.profileSection.addLink') }}
                                </AppButton>
                            </div>
                        </div>
                    </form>
                    <JournalFormButtons
                        form="profile-form"
                        :saving="saving"
                        :error="error"
                        :problem="problem"
                        @cancel="cancel"
                    />
                </div>

                <div v-else-if="hasProfile" class="flex flex-col gap-2">
                    <p v-if="fullName" class="text-lg font-semibold">{{ fullName }}</p>
                    <ul
                        class="text-ink-soft m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm"
                    >
                        <li v-if="user?.email" class="flex items-center gap-1.5">
                            <IconEnvelope class="h-3.5 w-3.5" aria-hidden="true" />
                            <a :href="`mailto:${user.email}`" :class="LINK">{{ user.email }}</a>
                        </li>
                        <li v-if="user?.phone" class="flex items-center gap-1.5">
                            <IconPhone class="h-3.5 w-3.5" aria-hidden="true" />
                            {{ formatPhone(user.phone) }}
                        </li>
                        <li v-if="user?.location" class="flex items-center gap-1.5">
                            <IconLocation class="h-3.5 w-3.5" aria-hidden="true" />
                            {{ user.location }}
                        </li>
                    </ul>
                    <ul
                        v-if="links.length"
                        class="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm"
                    >
                        <li
                            v-for="(link, index) in links"
                            :key="index"
                            class="flex items-center gap-1.5"
                        >
                            <img
                                v-if="link.icon"
                                :src="link.icon"
                                alt=""
                                class="h-3.5 w-3.5 rounded-sm object-contain"
                            />
                            <IconLink v-else class="text-ink-soft h-3.5 w-3.5" aria-hidden="true" />
                            <a
                                v-if="link.href"
                                :href="link.href"
                                target="_blank"
                                rel="noopener noreferrer"
                                :class="LINK"
                            >
                                {{ link.text }}
                            </a>
                            <span v-else>{{ link.text }}</span>
                        </li>
                    </ul>
                </div>

                <p v-else class="text-ink-soft py-3 text-center text-sm">
                    {{ $t('journal.profileSection.empty') }}
                </p>
            </SwapTransition>
        </div>
    </JournalSection>
</template>

<script setup lang="ts">
// The user's own contact details: what a resume header holds. One form for the
// whole user row's profile columns, written through updateUser.
import { computed, useTemplateRef, watch } from 'vue'

import JournalFormButtons from './JournalFormButtons.vue'
import JournalSection from './JournalSection.vue'
import SwapTransition from '../ui/SwapTransition.vue'
import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import TextField from '../ui/TextField.vue'
import IconEnvelope from '../../assets/icons/envelope.svg?component'
import IconLink from '../../assets/icons/link.svg?component'
import IconLocation from '../../assets/icons/location-dot.svg?component'
import EditButton from '../ui/EditButton.vue'
import IconPhone from '../../assets/icons/phone.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'
import { useDraftEditor } from '../../composables/draftEditor'
import { useEditableRows } from '../../composables/editableRows'
import type { ProfileLink } from '../../models'
import { profileChanges, profileDraftOf, profileDraftProblem } from '../../drafts/profileDraft'
import { toSiteUrl } from '../../shared/externalLink'
import { formatPhone } from '../../shared/phone'
import { MAX_PROFILE_LINKS, profileLinkLabels, profileLinkText } from '../../shared/profile'
import { useUserStore } from '../../store/user'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

const LINK = 'text-brand-600 no-underline hover:underline'

const userStore = useUserStore()
const journalStore = useJournalStore()
const user = computed(() => userStore.user)

const fullName = computed(() =>
    [user.value?.firstName, user.value?.lastName].filter(Boolean).join(' '),
)
const links = computed(() =>
    (user.value?.links ?? []).map((link) => ({
        text: profileLinkText(link),
        href: toSiteUrl(link.url)?.href ?? null,
        icon: userStore.linkIconOf(link.url),
    })),
)
// Looked up on view rather than on save, so links imported or edited by the CLI get theirs too.
watch(
    () => (user.value?.links ?? []).map((link) => link.url),
    (urls) => urls.forEach((url) => void userStore.loadLinkIcon(url)),
    { immediate: true },
)
const hasProfile = computed(
    () =>
        !!fullName.value ||
        !!user.value?.email ||
        !!user.value?.phone ||
        !!user.value?.location ||
        links.value.length > 0,
)

const { draft, saving, error, changedOutside, reload, edit, cancel, save } = useDraftEditor({
    draftOf: () => profileDraftOf(userStore.user),
    problem: profileDraftProblem,
    // Only what was edited, so an undo while the form is open isn't written back over (JRN-PR-7).
    save: async (d, opened) => {
        const changes = profileChanges(opened, d)
        if (Object.keys(changes).length) await userStore.updateUser(changes)
    },
})

const problem = computed(() => (draft.value ? profileDraftProblem(draft.value) : null))

function startEditing() {
    edit()
    journalStore.setJournalCollapsed('section:profile', false)
}

function submit() {
    if (problem.value === null) void save()
}

const addLink = useTemplateRef<{ $el: HTMLElement }>('addLink')
const linkRows = useEditableRows<ProfileLink>(() => addLink.value?.$el)
</script>
