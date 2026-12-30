<template>
    <section data-focus-list>
        <div class="flex items-center gap-2">
            <h2 class="text-ink-soft text-sm font-medium">{{ $t('company.contacts.heading') }}</h2>
            <AppButton
                data-focus-fallback
                variant="tonal"
                size="small"
                class="ms-auto"
                @click="openModal(null)"
            >
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t('company.contacts.add') }}
            </AppButton>
        </div>
        <p v-if="contacts.length === 0" class="mt-2 text-sm text-ink-soft">
            {{ $t('company.contacts.empty') }}
        </p>
        <ul v-else class="m-0 mt-2 flex list-none flex-col gap-3 p-0">
            <li
                v-for="contact in contacts"
                :key="contact.id"
                :data-focus-row="contact.id"
                class="flex items-center gap-3"
            >
                <ContactAvatar :contact="contact" />
                <div class="flex min-w-0 flex-col">
                    <button
                        type="button"
                        class="text-ink cursor-pointer self-start border-0 bg-transparent p-0 text-sm font-semibold hover:underline"
                        @click="openModal(contact.id)"
                    >
                        {{ contactFullName(contact) }}
                    </button>
                    <span v-if="contact.jobTitle" class="text-ink-soft truncate text-sm">
                        {{ contact.jobTitle }}
                    </span>
                    <span
                        v-if="contact.preferredContactMethod || links(contact).length > 0"
                        class="text-ink-faint flex flex-wrap items-center gap-x-1.5 text-xs"
                    >
                        <span v-if="contact.preferredContactMethod">
                            {{
                                $t('company.contacts.prefers', {
                                    method: contactMethodLabel(contact.preferredContactMethod),
                                })
                            }}
                        </span>
                        <template v-for="(link, i) in links(contact)" :key="link.method">
                            <span v-if="i > 0 || contact.preferredContactMethod" aria-hidden="true">
                                ·
                            </span>
                            <a
                                v-if="link.href"
                                :href="link.href"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="text-ink-soft min-w-0 truncate hover:underline"
                            >
                                {{ link.text }}
                            </a>
                            <span v-else class="min-w-0 truncate">{{ link.text }}</span>
                        </template>
                    </span>
                </div>
            </li>
        </ul>

        <ContactModal v-model="modalOpen" :contact-id="editingId" :company-id="company.id" />
    </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import ContactAvatar from './ContactAvatar.vue'
import ContactModal from './ContactModal.vue'
import IconPlus from '../../assets/icons/plus.svg?component'
import { compareText } from '../../i18n'
import { contactFullName, contactMethodLabel, type Company, type Contact } from '../../models'
import { toSiteUrl } from '../../shared/externalLink'
import { formatPhone, phoneHrefNumber } from '../../shared/phone'
import { useJournalStore } from '../../store/journal'
import AppButton from '../ui/AppButton.vue'

const props = defineProps<{ company: Company }>()
const journalStore = useJournalStore()

const contacts = computed(() =>
    journalStore.contacts
        .filter((c) => c.company?.id === props.company.id)
        .sort((a, b) => compareText()(contactFullName(a), contactFullName(b))),
)

type DetailLink = { method: string; text: string; href: string | undefined }

/** Every filled-in way to reach them, the preferred one first. A phone opens
 *  Messages when they prefer texts. A profile url that isn't one stays text. */
function links(contact: Contact): DetailLink[] {
    const method = contact.preferredContactMethod
    const result: DetailLink[] = []
    if (contact.email) {
        result.push({ method: 'email', text: contact.email, href: `mailto:${contact.email}` })
    }
    if (contact.phone) {
        const scheme = method === 'text' ? 'sms' : 'tel'
        result.push({
            method: method === 'text' ? 'text' : 'phone',
            text: formatPhone(contact.phone),
            href: `${scheme}:${phoneHrefNumber(contact.phone)}`,
        })
    }
    if (contact.profileUrl) {
        result.push({
            method: 'linkedin',
            text: contact.profileUrl,
            href: toSiteUrl(contact.profileUrl)?.href,
        })
    }
    return result.sort((a, b) => Number(b.method === method) - Number(a.method === method))
}

// null opens the modal on a new contact at this company.
const modalOpen = ref(false)
const editingId = ref<string | null>(null)

function openModal(contactId: string | null) {
    editingId.value = contactId
    modalOpen.value = true
}
</script>
