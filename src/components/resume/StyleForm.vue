<template>
    <div class="@container h-full min-h-0 overflow-y-auto">
        <div class="flex flex-col gap-4 px-4 py-4">
            <p v-if="schema?.kind === 'fixed'" class="text-ink-soft m-0 text-sm" role="note">
                {{ $t('resume.styleForm.mayNotUse', { name: look.name }) }}
            </p>
            <p v-if="skipped" class="text-ink-soft m-0 text-sm" role="note">
                {{ $t('resume.styleForm.skipped', { name: look.name, skipped }) }}
            </p>
            <p v-if="schema?.kind === 'error'" class="text-danger m-0 text-sm" role="alert">
                {{ $t('resume.styleForm.schemaError', { name: look.name, error: schema.message }) }}
            </p>
            <p v-if="error" class="text-danger m-0 text-sm" role="alert">{{ error }}</p>
            <p v-if="optionsError" class="text-danger m-0 text-sm" role="alert">
                {{ optionsError }}
            </p>
            <p v-if="fontNote" class="text-ink-soft m-0 text-sm" role="status">{{ fontNote }}</p>
            <section
                v-for="(group, index) in groups"
                :key="group"
                class="border-line flex flex-col gap-3 border-0 border-solid"
                :class="index ? 'border-t-[1px] pt-4' : ''"
            >
                <h3 class="text-ink m-0 text-base font-semibold">{{ group }}</h3>
                <!-- Columns by the pane's width, not the window's, so the form fills a split pane too. -->
                <div
                    class="grid grid-cols-1 gap-x-4 gap-y-3 @md:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-4"
                >
                    <template v-for="setting in groupSettings(group)" :key="setting.key">
                        <!-- "Add font…" sits in the label's row, so the grid's rows stay even. -->
                        <div v-if="setting.type === 'font'" class="relative">
                            <SelectField
                                :id="fieldId(setting)"
                                searchable
                                :label="setting.label"
                                :disabled="locked || adding"
                                :options="optionsFor(setting)"
                                :model-value="shownValues[setting.key] ?? ''"
                                @update:model-value="(value) => pickFont(setting, value)"
                            />
                            <AppButton
                                variant="tonal"
                                size="x-small"
                                class="absolute end-0 -top-0.5"
                                :disabled="locked || adding"
                                @click="addFontFile(setting)"
                            >
                                {{ $t('resume.styleForm.addFont') }}
                            </AppButton>
                        </div>
                        <SelectField
                            v-else-if="!TYPED.includes(setting.type)"
                            :id="fieldId(setting)"
                            :label="setting.label"
                            :disabled="locked"
                            :options="optionsFor(setting)"
                            :model-value="shownValues[setting.key] ?? ''"
                            @update:model-value="(value) => write(setting, value)"
                        />
                        <TextField
                            v-else
                            :id="fieldId(setting)"
                            :label="setting.label"
                            :placeholder="placeholder(setting)"
                            :error="problem(setting)"
                            :model-value="drafts[setting.key] ?? ''"
                            @update:model-value="
                                (value) => (drafts[setting.key] = String(value ?? ''))
                            "
                            @focusin="editing = setting.key"
                            @focusout="commit(setting)"
                            @keydown.enter="commit(setting)"
                        >
                            <template v-if="setting.type === 'color'" #trailing>
                                <input
                                    type="color"
                                    class="tw-color h-9 w-9 flex-none cursor-pointer rounded-full border-0 bg-transparent p-0"
                                    :aria-label="
                                        $t('resume.styleForm.pickColor', {
                                            setting: setting.label.toLowerCase(),
                                        })
                                    "
                                    :disabled="locked"
                                    :value="swatch(setting)"
                                    @change="pick(setting, $event)"
                                />
                            </template>
                        </TextField>
                    </template>
                </div>
            </section>
        </div>
    </div>
</template>

<script setup lang="ts">
// The Style tab's Form view (sc-319): settings as front matter keys in the
// document's markdown, never its typst. Each edit goes through
// `withFrontMatterKey`, so comments survive and it renders and saves like typing.
// The controls are the ones the saved style declares (sc-320), else STYLE_SETTINGS.
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, watch } from 'vue'
import type { OpenDocument } from '../../composables/openDocuments'
import type { OpenStyle } from '../../composables/openStyles'
import { parseFrontMatter, withFrontMatterKey } from '../../shared/documents'
import { styleSettingKeys, withoutSettings } from '../../shared/frontMatterWarnings'
import { DEFAULT_VALIDATION_SETTINGS } from '../../shared/resumeValidation'
import {
    MAX_PAGES_SETTING,
    STYLE_SETTINGS,
    renamedFontsNote,
    settingDefault,
    settingProblem,
    settingValue,
    yamlValue,
    type StyleFormOptions,
    type StyleSchema,
    type StyleSetting,
} from '../../shared/styleSettings'
import { ipcErrorMessage } from '../../composables/ipcError'
import { loadFontPreviews, previewFamily } from '../../composables/fontPreviews'
import { t } from '../../i18n'
import SelectField from '../ui/SelectField.vue'
import type { SelectOption } from '../ui/selectOption'
import IconDesktop from '../../assets/icons/desktop.svg?component'
import TextField from '../ui/TextField.vue'
import AppButton from '../ui/AppButton.vue'

const props = withDefaults(
    defineProps<{
        doc: Pick<OpenDocument, 'path' | 'model' | 'replace'>
        look: Pick<OpenStyle, 'name' | 'model' | 'dirty'>
        api?: Pick<
            Window['api'],
            'styleOptions' | 'styleSchema' | 'addSystemFont' | 'addFont' | 'fontPreview'
        >
        /** The user's page limit, which an unset `max-pages` keeps (sc-294). */
        pageLimit?: number
    }>(),
    { api: () => window.api, pageLimit: undefined },
)
// A font added for the value already picked changes no text, so nothing else re-renders.
const emit = defineEmits<{ rerender: [] }>()

/** The markdown as of its last change, so the form follows typing in the markdown tab. */
const content = shallowRef(props.doc.model.getValue())
const styleText = shallowRef(props.look.model.getValue())
const subs = [
    props.doc.model.onDidChangeContent(() => (content.value = props.doc.model.getValue())),
    props.look.model.onDidChangeContent(() => (styleText.value = props.look.model.getValue())),
]
onBeforeUnmount(() => subs.forEach((s) => s.dispose()))

const front = computed(() => parseFrontMatter(content.value))
const kind = computed(() => front.value.kind)
const locked = computed(() => !!front.value.error)

/** Set when an edit couldn't be made, until the next change to the markdown. */
const writeError = ref<string | null>(null)
watch(content, () => (writeError.value = null))
/** What adding a font did, when it wasn't what was asked, until the next add. */
const fontNote = ref<string | null>(null)
const error = computed(() =>
    front.value.error ? t('resume.styleForm.fixSettings') : writeError.value,
)

/** Typed into a field rather than picked. */
const TYPED: StyleSetting['type'][] = ['length', 'color', 'number']

/** Null until the first read, so the fixed list never flashes before a style's own. */
const schema = ref<StyleSchema | null>(null)
const settings = computed<readonly StyleSetting[]>(() => {
    if (!schema.value) return []
    const look =
        schema.value.kind === 'declared'
            ? schema.value.settings
            : schema.value.kind === 'fixed'
              ? STYLE_SETTINGS
              : []
    // The app reads this one, so every style gets it.
    return [...look, MAX_PAGES_SETTING]
})
const groups = computed(() => [...new Set(settings.value.map((s) => s.group))])
const skipped = computed(() =>
    schema.value?.kind === 'declared' ? schema.value.skipped.join('; ') : '',
)

let schemaRead = 0
async function readSchema() {
    const read = ++schemaRead
    let next: StyleSchema
    try {
        next = await props.api.styleSchema(props.doc.path)
    } catch {
        next = { kind: 'fixed' }
    }
    if (read === schemaRead) schema.value = next
}
// The saved file's settings: read again once a change is saved or comes from disk.
watch(
    () => [styleText.value, props.look.dirty] as const,
    ([, dirty]) => {
        if (!dirty) void readSchema()
    },
    { immediate: true },
)

const values = computed<Record<string, string>>(() =>
    Object.fromEntries(settings.value.map((s) => [s.key, settingValue(front.value.data, s.key)])),
)

/** What an unset key means: the style's default, or the user's page limit; '' when unknown. */
function fallback(setting: StyleSetting) {
    if (setting === MAX_PAGES_SETTING)
        return String(props.pageLimit ?? DEFAULT_VALIDATION_SETTINGS.maxPages)
    return settingDefault(setting, kind.value) ?? ''
}

/** Each field's value: the front matter's, else the default it stands for, shown as a real value. */
const shownValues = computed<Record<string, string>>(() =>
    Object.fromEntries(settings.value.map((s) => [s.key, values.value[s.key] || fallback(s)])),
)

/** Typed values, kept while their field has focus. */
const drafts = reactive<Record<string, string>>({})
const editing = ref<string | null>(null)
watch(
    shownValues,
    (next) => {
        for (const s of settings.value) if (s.key !== editing.value) drafts[s.key] = next[s.key]!
    },
    { immediate: true },
)

const options = ref<StyleFormOptions | null>(null)
// Shown, since the pickers would otherwise just lack this computer's fonts with no reason given.
const optionsError = ref<string | null>(null)
async function readOptions() {
    try {
        options.value = await props.api.styleOptions()
        optionsError.value = null
        const { fonts, installedFonts } = options.value
        loadFontPreviews(
            fonts.filter((f) => !installedFonts.includes(f) && !SYMBOL_FONT.test(f)),
            (family) => props.api.fontPreview(family),
        )
    } catch (err) {
        console.error('[style form] font list failed:', err)
        optionsError.value = t('resume.styleForm.fontsFailed', { error: ipcErrorMessage(err) })
    }
}
onMounted(readOptions)

const groupSettings = (group: string) => settings.value.filter((s) => s.group === group)
const formId = useId()
const fieldId = (setting: StyleSetting) => `${formId}-${setting.key}`

/** Only a setting with no known default is left empty when unset. */
const placeholder = (setting: StyleSetting) =>
    fallback(setting) ? undefined : t('resume.styleForm.styleDefault')

/** Families whose letters are pictures, so their name in their own font can't be read. */
const SYMBOL_FONT = /^(symbol|webdings|wingdings( \d)?|zapf ?dingbats|bodoni ornaments)$/i

/** The family to draw an option in: one installed here, else its loaded preview; none when its letters are pictures. */
function drawable(family: string) {
    if (SYMBOL_FONT.test(family)) return undefined
    return options.value?.installedFonts.includes(family) ? family : previewFamily(family)
}

/** A value the list lacks, set or default, is added so it shows. Only a setting with no known
 *  default gets an empty "Style default" option, as there is no value to show for it. */
function optionsFor(setting: StyleSetting): SelectOption[] {
    const list =
        setting.type === 'font'
            ? [
                  ...(options.value?.fonts ?? []).map((f) => ({
                      value: f,
                      label: f,
                      font: drawable(f),
                  })),
                  // Last, since picking one copies its files into the resume folder.
                  ...(options.value?.systemFonts ?? []).map((f) => ({
                      value: f,
                      label: f,
                      font: drawable(f),
                      badge: { icon: IconDesktop, title: t('resume.styleForm.fromComputer') },
                  })),
              ]
            : [...(setting.options ?? [])]
    const current = shownValues.value[setting.key]
    if (current && !list.some((o) => o.value === current))
        list.push({ value: current, label: current })
    if (fallback(setting)) return list
    return [{ value: '', label: t('resume.styleForm.styleDefault') }, ...list]
}

function problem(setting: StyleSetting) {
    const draft = drafts[setting.key]?.trim()
    return draft ? (settingProblem(setting, draft) ?? undefined) : undefined
}

function write(setting: StyleSetting, value: string) {
    const trimmed = value.trim()
    if (trimmed === values.value[setting.key]) return
    // An unset key already means its default, so showing it as a value writes nothing.
    if (!values.value[setting.key] && trimmed === fallback(setting)) return
    const next = withFrontMatterKey(
        props.doc.model.getValue(),
        setting.key,
        trimmed ? yamlValue(setting, trimmed) : null,
    )
    if (next === null) {
        writeError.value = t('resume.styleForm.notOneLine', { key: setting.key })
        return
    }
    props.doc.replace(next, 'style-form')
}

/** Copying a font in can take a moment for a big family; the pickers wait. */
const adding = ref(false)

async function pickFont(setting: StyleSetting, value: string) {
    if (!options.value?.systemFonts.includes(value)) return write(setting, value)
    adding.value = true
    fontNote.value = null
    try {
        const renamed = await props.api.addSystemFont(value)
        await readOptions()
        write(setting, value)
        emit('rerender')
        fontNote.value = renamedFontsNote(renamed)
    } catch (err) {
        writeError.value = t('resume.styleForm.addFailed', {
            font: value,
            error: ipcErrorMessage(err),
        })
    } finally {
        adding.value = false
    }
}

async function addFontFile(setting: StyleSetting) {
    adding.value = true
    fontNote.value = null
    try {
        const added = await props.api.addFont()
        if (!added) return
        await readOptions()
        const family = added.families[0]
        if (!family) {
            writeError.value = t('resume.styleForm.unreadable', { name: added.name })
            return
        }
        write(setting, family)
        emit('rerender')
        fontNote.value = renamedFontsNote(added.renamed ? [added.renamed] : [])
    } catch (err) {
        writeError.value = t('resume.styleForm.addFontFailed', { error: ipcErrorMessage(err) })
    } finally {
        adding.value = false
    }
}

function commit(setting: StyleSetting) {
    if (editing.value === setting.key) editing.value = null
    const draft = drafts[setting.key] ?? ''
    if (locked.value || (draft.trim() && settingProblem(setting, draft.trim()))) return
    write(setting, draft)
    // Cleared, it shows its default again, even when the key was never set.
    drafts[setting.key] = shownValues.value[setting.key]!
}

/** The keys "Reset to style defaults" removes: the form's, but the page limit, which is the app's (sc-416). */
const resetKeys = computed(() => (schema.value ? styleSettingKeys(schema.value) : []))
const anySet = computed(() => resetKeys.value.some((k) => front.value.data?.[k] !== undefined))

/** One replace, so one undo puts every setting back. */
function reset() {
    const next = withoutSettings(props.doc.model.getValue(), resetKeys.value)
    if (next === null) {
        writeError.value = t('resume.styleForm.fixSettings')
        return
    }
    props.doc.replace(next, 'style-form')
}

// The Style tab's header shows the reset, as it belongs to the whole form (sc-416).
defineExpose({
    /** The form covers keys a reset would remove. */
    resettable: computed(() => resetKeys.value.length > 0),
    /** Some are set and the block parses. */
    canReset: computed(() => !locked.value && anySet.value),
    reset,
})

function swatch(setting: StyleSetting) {
    const value = drafts[setting.key]?.trim() || settingDefault(setting, kind.value) || ''
    return /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'
}

function pick(setting: StyleSetting, event: Event) {
    drafts[setting.key] = (event.target as HTMLInputElement).value
    write(setting, drafts[setting.key])
}
</script>

<style scoped>
/* Chromium draws the color as a square inside the input, which the input's own radius doesn't reach. */
.tw-color::-webkit-color-swatch-wrapper {
    padding: 0;
}

.tw-color::-webkit-color-swatch {
    border: 1px solid var(--color-line-strong);
    border-radius: 9999px;
}
</style>
