<template>
    <section
        class="border-line @container flex-none border-0 border-b-[1px] border-solid text-sm"
        :aria-label="$t('resume.documentDetails.title')"
    >
        <button
            type="button"
            class="text-ink hover:bg-paper flex w-full min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent px-3 py-1.5 text-start text-xs"
            :aria-expanded="open"
            :aria-controls="bodyId"
            @click="setOpen(!open)"
        >
            <IconChevronDown
                class="h-2.5 w-2.5 flex-none transition-transform"
                :class="open ? '' : '-rotate-90'"
                aria-hidden="true"
            />
            <span class="flex-none font-semibold">{{ $t('resume.documentDetails.title') }}</span>
            <span v-if="!open" class="text-ink-faint min-w-0 truncate" data-test="summary">
                {{ summary }}
            </span>
        </button>
        <!-- Padding sits inside the animated box, so it shrinks to nothing with it. -->
        <Transition name="tw-reveal">
            <div v-if="open" :id="bodyId" class="max-h-[50vh] overflow-y-auto">
                <div class="flex max-w-2xl flex-col gap-4 px-3 pt-1 pb-3">
                    <p v-if="error" class="text-danger m-0" role="alert">{{ error }}</p>
                    <div class="grid grid-cols-1 gap-3 @min-[480px]:grid-cols-2">
                        <TextField
                            v-for="key in keys"
                            :id="`${bodyId}-${key}`"
                            :key="key"
                            :label="labelOf(key)"
                            :type="key === 'email' ? 'email' : 'text'"
                            :placeholder="key === 'date' ? $t('resume.documentDetails.today') : ''"
                            :disabled="locked"
                            :model-value="drafts[key]"
                            @update:model-value="(value) => (drafts[key] = String(value ?? ''))"
                            @focusin="editing = key"
                            @focusout="commitValue(key, true)"
                            @keydown.enter="commitValue(key, false)"
                        />
                    </div>
                    <fieldset class="m-0 flex min-w-0 flex-col border-0 p-0">
                        <legend class="text-ink p-0 font-medium">
                            {{ $t('resume.documentDetails.links') }}
                        </legend>
                        <ul class="m-0 mt-1.5 flex list-none flex-col gap-2 p-0">
                            <li
                                v-for="(link, index) in links"
                                :key="linkRows.keyOf(link)"
                                :ref="linkRows.rowRef(link)"
                                class="flex flex-col gap-1"
                                @focusin="editingLink = linkRows.keyOf(link)"
                                @focusout="leaveLink(link, $event)"
                            >
                                <div class="flex items-center gap-2">
                                    <input
                                        v-model="link.label"
                                        :aria-label="
                                            $t('resume.documentDetails.linkLabel', { n: index + 1 })
                                        "
                                        autocomplete="off"
                                        class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 w-32 min-w-0 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                                        :placeholder="
                                            $t('resume.documentDetails.linkLabelPlaceholder')
                                        "
                                        :disabled="locked"
                                        @keydown.enter="commitLinks"
                                    />
                                    <input
                                        v-model="link.url"
                                        :aria-label="
                                            $t('resume.documentDetails.linkUrl', { n: index + 1 })
                                        "
                                        :aria-invalid="!!linkProblem(link)"
                                        autocomplete="off"
                                        class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 min-w-0 flex-1 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                                        :placeholder="
                                            $t('resume.documentDetails.linkUrlPlaceholder')
                                        "
                                        :disabled="locked"
                                        @keydown.enter="commitLinks"
                                    />
                                    <button
                                        v-for="step in [-1, 1]"
                                        :key="step"
                                        type="button"
                                        :class="ICON_BUTTON"
                                        :data-row-control="step < 0 ? 'up' : 'down'"
                                        :aria-label="
                                            step < 0
                                                ? $t('resume.documentDetails.moveUp', {
                                                      n: index + 1,
                                                  })
                                                : $t('resume.documentDetails.moveDown', {
                                                      n: index + 1,
                                                  })
                                        "
                                        :disabled="
                                            locked ||
                                            (step < 0 ? index === 0 : index === links.length - 1)
                                        "
                                        @click="moveLink(index, step)"
                                    >
                                        <component
                                            :is="step < 0 ? IconArrowUp : IconArrowDown"
                                            class="h-3 w-3"
                                            aria-hidden="true"
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        :class="ICON_BUTTON"
                                        class="hover:text-danger"
                                        data-row-control="remove"
                                        :aria-label="
                                            $t('resume.documentDetails.removeLink', {
                                                n: index + 1,
                                            })
                                        "
                                        :disabled="locked"
                                        @click="removeLink(index)"
                                    >
                                        <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                                <p v-if="linkProblem(link)" class="text-danger m-0 text-xs">
                                    {{ linkProblem(link) }}
                                </p>
                            </li>
                        </ul>
                        <AppButton
                            ref="addLink"
                            variant="tonal"
                            size="small"
                            class="mt-1 self-start"
                            :disabled="locked"
                            @click="links.push({ label: '', url: '' })"
                        >
                            <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                            {{ $t('resume.documentDetails.addLink') }}
                        </AppButton>
                    </fieldset>
                    <fieldset
                        v-if="kind === 'cover-letter'"
                        class="m-0 flex min-w-0 flex-col border-0 p-0"
                    >
                        <legend class="text-ink p-0 font-medium">
                            {{ $t('resume.documentDetails.address') }}
                        </legend>
                        <ul class="m-0 mt-1.5 flex list-none flex-col gap-2 p-0">
                            <li
                                v-for="(row, index) in address"
                                :key="addressRows.keyOf(row)"
                                :ref="addressRows.rowRef(row)"
                                class="flex items-center gap-2"
                            >
                                <input
                                    v-model="row.line"
                                    :aria-label="
                                        $t('resume.documentDetails.addressLine', { n: index + 1 })
                                    "
                                    autocomplete="off"
                                    class="tw-field text-ink placeholder:text-ink-faint bg-card h-9 min-w-0 flex-1 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors"
                                    :disabled="locked"
                                    @focusout="commitAddress"
                                    @keydown.enter="commitAddress"
                                />
                                <button
                                    type="button"
                                    :class="ICON_BUTTON"
                                    class="hover:text-danger"
                                    data-row-control="remove"
                                    :aria-label="
                                        $t('resume.documentDetails.removeAddressLine', {
                                            n: index + 1,
                                        })
                                    "
                                    :disabled="locked"
                                    @click="removeAddressLine(index)"
                                >
                                    <IconTrash class="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            </li>
                        </ul>
                        <AppButton
                            ref="addAddressLine"
                            variant="tonal"
                            size="small"
                            class="mt-1 self-start"
                            :disabled="locked"
                            @click="address.push({ line: '' })"
                        >
                            <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                            {{ $t('resume.documentDetails.addAddressLine') }}
                        </AppButton>
                    </fieldset>
                    <SignatureField
                        v-if="kind === 'cover-letter'"
                        :path="doc.path"
                        :name="details.values.name"
                        :signature="signature"
                        :locked="locked"
                        @change="(next) => write(signatureEntries(next))"
                    />
                    <ClosingField
                        v-if="kind === 'cover-letter'"
                        :position="readClosing(front.data)"
                        :locked="locked"
                        @change="(next) => write([closingEntry(next)])"
                    />
                    <AppButton
                        variant="tonal"
                        size="small"
                        class="self-start"
                        :disabled="locked || !profile.length"
                        :title="
                            profile.length
                                ? $t('resume.documentDetails.insertDetailsHint')
                                : $t('resume.documentDetails.insertDetailsNeedsProfile')
                        "
                        @click="insertMine"
                    >
                        {{ $t('resume.documentDetails.insertDetails') }}
                    </AppButton>
                </div>
            </div>
        </Transition>
    </section>
</template>

<script setup lang="ts">
// The Details panel over a document's markdown (sc-412): the header and letter keys
// of its front matter as fields, so nobody has to know YAML to set their name or
// links. Every edit goes through `withFrontMatterEntries` on the document's model,
// like the Style form, so it renders, undoes and saves like typing.
import {
    computed,
    onBeforeUnmount,
    reactive,
    ref,
    shallowRef,
    useId,
    useTemplateRef,
    watch,
} from 'vue'
import { useEditableRows } from '../../composables/editableRows'
import type { OpenDocument } from '../../composables/openDocuments'
import { readStored, storedRecord, writeStored } from '../../composables/persisted'
import { parseFrontMatter, withFrontMatterEntries } from '../../shared/documents'
import {
    addressEntry,
    detailEntry,
    detailKeysFor,
    linksEntry,
    moved,
    needsDetails,
    readDetails,
    writableAddress,
    writableLinks,
    type DetailKey,
} from '../../shared/documentDetails'
import { profileEntries, starterProfile } from '../../shared/documentStarters'
import { closingEntry, readClosing, readSignature, signatureEntries } from '../../shared/signature'
import type { ProfileLink } from '../../models/userModels'
import { useUserStore } from '../../store/user'
import { t } from '../../i18n'
import AppButton from '../ui/AppButton.vue'
import TextField from '../ui/TextField.vue'
import ClosingField from './ClosingField.vue'
import SignatureField from './SignatureField.vue'
import IconArrowDown from '../../assets/icons/arrow-down.svg?component'
import IconArrowUp from '../../assets/icons/arrow-up.svg?component'
import IconChevronDown from '../../assets/icons/chevron-down.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconTrash from '../../assets/icons/trash.svg?component'

const ICON_BUTTON =
    'text-ink-faint hover:text-ink flex h-7 w-7 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 disabled:cursor-default disabled:opacity-40'

const props = defineProps<{
    doc: Pick<OpenDocument, 'path' | 'model' | 'replace'>
}>()

const bodyId = useId()

/** The markdown as of its last change, so the fields follow typing in the editor. */
const content = shallowRef(props.doc.model.getValue())
const sub = props.doc.model.onDidChangeContent(() => (content.value = props.doc.model.getValue()))
onBeforeUnmount(() => sub.dispose())

const front = computed(() => parseFrontMatter(content.value))
const details = computed(() => readDetails(front.value.data))
const signature = computed(() => readSignature(front.value.data))
const kind = computed(() => front.value.kind)
const keys = computed(() => detailKeysFor(kind.value))
const locked = computed(() => !!front.value.error)

/** Set when an edit couldn't be made, until the next change to the markdown. */
const writeError = ref<string | null>(null)
watch(content, () => (writeError.value = null))
const error = computed(() =>
    front.value.error ? t('resume.documentDetails.fixSettings') : writeError.value,
)

/** Each document's open or shut choice, by front matter id, else path, until the user picks again. */
const CHOICES_KEY = 'documentDetailsOpen'
/** How many documents' choices are kept; the oldest go first. */
const KEPT_CHOICES = 200
const readChoices = () =>
    readStored(
        CHOICES_KEY,
        (stored) =>
            Object.fromEntries(
                Object.entries(storedRecord(stored)).filter(([, v]) => typeof v === 'boolean'),
            ) as Record<string, boolean>,
    )

const choiceKeys = () => [front.value.id, props.doc.path].filter((k): k is string => !!k)
const chosen = () => {
    const kept = readChoices()
    const key = choiceKeys().find((k) => k in kept)
    return key ? kept[key] : undefined
}
// Decided once, so typing the first name doesn't fold the panel away under the cursor.
const open = ref(chosen() ?? needsDetails(details.value, kind.value))
// Read and written whole each time, so two open documents don't write over each other's choice.
function setOpen(next: boolean) {
    open.value = next
    const kept = Object.entries(readChoices()).filter(([k]) => !choiceKeys().includes(k))
    writeStored(
        CHOICES_KEY,
        Object.fromEntries([...kept.slice(-(KEPT_CHOICES - 1)), [choiceKeys()[0], next]]),
    )
}

const summary = computed(() => {
    const { name, email } = details.value.values
    return [name, email].filter((v) => v.trim()).join(' · ') || t('resume.documentDetails.noName')
})

const labelOf = (key: DetailKey) => t(`resume.documentDetails.fields.${key}`)

/** False when the front matter can't take the edit. */
function write(entries: [string, string[]][]) {
    const current = props.doc.model.getValue()
    const next = withFrontMatterEntries(current, entries)
    if (next === null) {
        writeError.value = t('resume.documentDetails.fixSettings')
        return false
    }
    if (next !== current) props.doc.replace(next)
    return true
}

/** Typed values, kept while their field has focus. */
const drafts = reactive({} as Record<DetailKey, string>)
const editing = ref<DetailKey | null>(null)
watch(
    () => details.value.values,
    (values) => {
        for (const key of Object.keys(values) as DetailKey[])
            if (key !== editing.value) drafts[key] = values[key]
    },
    { immediate: true },
)

/** Enter keeps the field the one being edited, so a later change elsewhere can't overwrite it. */
function commitValue(key: DetailKey, leaving: boolean) {
    if (leaving && editing.value === key) editing.value = null
    if (locked.value || drafts[key].trim() === details.value.values[key].trim()) return
    // The field shouldn't show a value the file doesn't hold.
    if (!write([detailEntry(key, drafts[key])]) && leaving) drafts[key] = details.value.values[key]
}

/** The rows as shown: a row without a url stays here until it has one, since it can't be written. */
const links = ref<ProfileLink[]>([])
/** An address line wrapped, so the row has an object for `useEditableRows` to key it by. */
type AddressRow = { line: string }
const address = ref<AddressRow[]>([])
const addressLines = () => address.value.map((row) => row.line)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// Taken from the file only when it says something else, so a blank row waits.
watch(
    () => details.value.links,
    (next) => {
        if (!same(writableLinks(links.value), writableLinks(next)))
            links.value = next.map((l) => ({ ...l }))
    },
    { immediate: true },
)
watch(
    () => details.value.address,
    (next) => {
        if (!same(writableAddress(addressLines()), writableAddress(next)))
            address.value = next.map((line) => ({ line }))
    },
    { immediate: true },
)

const addLink = useTemplateRef<{ $el: HTMLElement }>('addLink')
const linkRows = useEditableRows<ProfileLink>(() => addLink.value?.$el)
/** The focused row's key, so it stays the one being edited when the rows move. */
const editingLink = ref<string | null>(null)

function linkProblem(link: ProfileLink) {
    if (linkRows.keyOf(link) === editingLink.value) return null
    return link.label.trim() && !link.url.trim() ? t('resume.documentDetails.linkNeedsUrl') : null
}

/** Focus moving to another field of the same row isn't leaving it. */
function leaveLink(link: ProfileLink, event: FocusEvent) {
    const row = event.currentTarget as HTMLElement
    if (row.contains(event.relatedTarget as Node | null)) return
    if (editingLink.value === linkRows.keyOf(link)) editingLink.value = null
    commitLinks()
}

function commitLinks() {
    if (locked.value || same(writableLinks(links.value), writableLinks(details.value.links))) return
    write([linksEntry(links.value)])
}

// Focus goes with the link; at the top or bottom, where its button turns off, to the other one.
function moveLink(index: number, step: number) {
    const link = links.value[index]
    links.value = moved(links.value, index, index + step)
    commitLinks()
    void linkRows.focusRow(link, step < 0 ? ['up', 'down'] : ['down', 'up'])
}

function removeLink(index: number) {
    linkRows.removeAt(links.value, index)
    commitLinks()
}

const addAddressLine = useTemplateRef<{ $el: HTMLElement }>('addAddressLine')
const addressRows = useEditableRows<AddressRow>(() => addAddressLine.value?.$el)

function commitAddress() {
    if (
        locked.value ||
        same(writableAddress(addressLines()), writableAddress(details.value.address))
    )
        return
    write([addressEntry(addressLines())])
}

function removeAddressLine(index: number) {
    addressRows.removeAt(address.value, index)
    commitAddress()
}

const userStore = useUserStore()
const profile = computed(() => profileEntries(starterProfile(userStore.user)))

function insertMine() {
    write(profile.value)
}
</script>
