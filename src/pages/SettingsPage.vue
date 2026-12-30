<template>
    <!-- The outer gap insets the scrollbar from the window edge. -->
    <div class="h-full w-full py-page-gap pe-page-gap">
        <div ref="scroller" class="@container h-full overflow-y-auto">
            <div class="mx-auto flex w-full max-w-5xl gap-8 p-6">
                <!-- Full height, so the rail can stick to the top and the save status to the bottom. -->
                <div class="hidden w-40 flex-none flex-col @3xl:flex">
                    <SettingsRail
                        :groups="groups"
                        :active="active"
                        class="sticky top-6"
                        @select="jumpTo($event, true)"
                    />
                    <SettingsSaveStatus class="sticky bottom-6 mt-auto ps-2" />
                </div>

                <div class="flex min-w-0 flex-1 flex-col gap-10">
                    <!-- Hidden: the rail and General's heading already say where you are. -->
                    <h1 class="sr-only">{{ $t('pages.settings.heading') }}</h1>
                    <!-- Too narrow for the rail, a select stands in for it and sticks to the
                         top. The page background covers scrolled content without showing as
                         a band. -->
                    <div
                        class="sticky bg-page top-0 z-10 -my-2 flex items-center justify-between gap-4 py-2 @3xl:hidden"
                    >
                        <SelectField
                            id="settings-section"
                            v-model="jumpModel"
                            :aria-label="$t('pages.settings.jumpToSection')"
                            dense
                            :options="groupOptions"
                            class="w-48"
                        />
                        <SettingsSaveStatus />
                    </div>

                    <SettingsGroup id="general" :title="$t('pages.settings.groups.general')">
                        <!-- A row with no description centers its title on the control; one
                             with a description stays top-aligned. -->
                        <section class="flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <h3 id="settings-theme" class="text-base font-semibold">
                                    {{ $t('pages.settings.theme') }}
                                </h3>
                            </div>
                            <ThemeSetting />
                        </section>

                        <section class="flex items-start justify-between gap-4">
                            <div class="min-w-0">
                                <h3 class="text-base font-semibold">
                                    {{ $t('pages.settings.language') }}
                                </h3>
                                <p class="text-ink-soft mt-0.5 text-sm">
                                    {{ $t('settings.languageSetting.hint') }}
                                </p>
                                <p class="text-ink-soft mt-0.5 text-sm">
                                    {{ $t('settings.languageSetting.aiNote') }}
                                </p>
                            </div>
                            <LanguageSetting class="w-48 flex-none" />
                        </section>

                        <section class="tw-setting-row flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <h3 class="text-base font-semibold">
                                    {{ $t('pages.settings.autoComplete') }}
                                </h3>
                            </div>
                            <ToggleSwitch
                                v-model="autoCompleteStatuses"
                                :label="$t('pages.settings.autoComplete')"
                            />
                        </section>

                        <section class="tw-setting-row flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <h3 class="text-base font-semibold">
                                    {{ $t('pages.settings.saveWithoutAsking') }}
                                </h3>
                            </div>
                            <ToggleSwitch
                                v-model="saveEditsWithoutAsking"
                                :label="$t('pages.settings.saveWithoutAsking')"
                            />
                        </section>

                        <section class="flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <h3 class="text-base font-semibold">
                                    {{ $t('pages.settings.tour.title') }}
                                </h3>
                            </div>
                            <AppButton
                                variant="tonal"
                                size="small"
                                class="flex-none"
                                @click="tour.start()"
                            >
                                {{ $t('pages.settings.tour.start') }}
                            </AppButton>
                        </section>

                        <ResumeFolderSettings />

                        <ProfileLinkSettings />
                    </SettingsGroup>

                    <SettingsGroup
                        id="job-searches"
                        :title="$t('pages.settings.groups.jobSearches')"
                    >
                        <JobSearchSettings />
                        <GoalAndGhostSettings />
                        <PayTargetSettings />
                        <HomeAddressSettings />
                    </SettingsGroup>

                    <SettingsGroup id="statuses" :title="$t('pages.settings.groups.statuses')">
                        <StatusOptionsSettings />
                    </SettingsGroup>

                    <SettingsGroup id="calendar" :title="$t('pages.settings.groups.calendar')">
                        <CalendarSettings />
                    </SettingsGroup>

                    <SettingsGroup id="pros-cons" :title="$t('pages.settings.groups.prosCons')">
                        <ProConRulesSettings />
                    </SettingsGroup>

                    <SettingsGroup
                        id="resume-checks"
                        :title="$t('pages.settings.groups.resumeChecks')"
                    >
                        <ResumeValidationSettings />
                    </SettingsGroup>

                    <ShortcutSettings />

                    <SettingsGroup id="ai" :title="$t('pages.settings.groups.ai')" action-is-switch>
                        <template #action>
                            <ToggleSwitch
                                v-model="aiFeaturesEnabled"
                                :label="$t('pages.settings.groups.ai')"
                            />
                        </template>

                        <!-- One block under the switch, so it collapses as a whole. Nothing inside
                             tests the switch again, or it would empty before the collapse runs. -->
                        <Transition name="tw-reveal">
                            <div v-if="aiFeaturesEnabled" class="flex flex-col gap-6">
                                <p v-if="!providersChecked" class="text-ink-soft m-0 text-sm">
                                    {{ $t('pages.settings.ai.lookingForTools') }}
                                </p>

                                <section v-else class="flex items-start justify-between gap-4">
                                    <div class="min-w-0">
                                        <h3 class="text-base font-semibold">
                                            {{ $t('pages.settings.ai.provider') }}
                                        </h3>
                                        <!-- A local model has no account. -->
                                        <p
                                            v-if="!localSelected"
                                            class="text-ink-soft mt-0.5 text-sm"
                                        >
                                            {{ $t('pages.settings.ai.providerHint') }}
                                        </p>
                                        <p
                                            class="text-ink-faint mt-0.5 flex flex-wrap items-center gap-x-2 text-xs"
                                        >
                                            <!-- The local server's own section says whether it answers. -->
                                            <template
                                                v-if="
                                                    !deviceStore.aiProvider?.installed &&
                                                    !localSelected
                                                "
                                            >
                                                {{
                                                    $t('pages.settings.ai.notInstalled', {
                                                        provider:
                                                            deviceStore.aiProvider?.label ?? '',
                                                    })
                                                }}
                                            </template>
                                            <template v-else-if="deviceStore.aiProvider?.version">
                                                {{
                                                    $t('pages.settings.ai.version', {
                                                        version: deviceStore.aiProvider.version,
                                                    })
                                                }}
                                            </template>
                                            <AppButton
                                                variant="tonal"
                                                size="x-small"
                                                :loading="checkingProviders"
                                                @click="checkProviders"
                                            >
                                                {{ $t('pages.settings.ai.checkAgain') }}
                                            </AppButton>
                                        </p>
                                    </div>
                                    <SelectField
                                        id="settings-ai-provider"
                                        v-model="aiProvider"
                                        :aria-label="$t('pages.settings.ai.provider')"
                                        :options="providerOptions"
                                        class="mt-1 w-40 flex-none"
                                    />
                                </section>

                                <AiProvidersMissing
                                    v-if="
                                        providersChecked &&
                                        !installedProviders.length &&
                                        !localSelected
                                    "
                                    :providers="deviceStore.aiProviders"
                                    :checking="checkingProviders"
                                    @refresh="checkProviders"
                                />

                                <LocalAiSettings
                                    v-if="providersChecked && localSelected"
                                    @changed="checkProviders"
                                />

                                <AiSignIn
                                    v-if="
                                        deviceStore.aiProvider?.installed &&
                                        deviceStore.aiProvider.signedIn === false &&
                                        deviceStore.aiProvider.canSignIn
                                    "
                                    :key="deviceStore.aiProvider.id"
                                    :provider="deviceStore.aiProvider"
                                    @signed-in="checkProviders"
                                />

                                <section class="flex items-start justify-between gap-4">
                                    <div class="min-w-0">
                                        <h3 class="text-base font-semibold">
                                            {{ $t('pages.settings.ai.webSearch') }}
                                        </h3>
                                        <p class="text-ink-soft mt-0.5 text-sm">
                                            {{ $t('pages.settings.ai.webSearchHint') }}
                                        </p>
                                        <p
                                            v-if="webSearchUnproven"
                                            class="text-warning m-0 mt-0.5 flex items-center gap-1 text-xs"
                                            role="status"
                                        >
                                            <IconWarning
                                                class="h-3 w-3 flex-none"
                                                aria-hidden="true"
                                            />
                                            {{
                                                $t('pages.settings.ai.webSearchUnproven', {
                                                    provider: deviceStore.aiProvider?.label ?? '',
                                                })
                                            }}
                                        </p>
                                    </div>
                                    <ToggleSwitch
                                        v-model="aiWebSearchEnabled"
                                        class="mt-1 flex-none"
                                        :label="$t('pages.settings.ai.webSearch')"
                                    />
                                </section>

                                <!-- Replaces the model choices so no model the provider may lack is offered. -->
                                <section v-if="deviceStore.aiModelsError">
                                    <h3 class="text-base font-semibold">
                                        {{ $t('pages.settings.ai.models') }}
                                    </h3>
                                    <AiModelsError class="mt-0.5" />
                                </section>

                                <section
                                    v-if="showModelChoices"
                                    class="flex items-start justify-between gap-4"
                                >
                                    <div class="min-w-0">
                                        <h3 class="text-base font-semibold">
                                            {{ $t('pages.settings.ai.listingModel') }}
                                        </h3>
                                        <p class="text-ink-soft mt-0.5 text-sm">
                                            {{ $t('pages.settings.ai.listingModelHint') }}
                                        </p>
                                        <LimitedModelNote
                                            class="mt-0.5"
                                            :model="deviceStore.taskModel('listing-parse')"
                                        />
                                    </div>
                                    <SelectField
                                        id="settings-listing-ai-model"
                                        v-model="listingAiModel"
                                        :aria-label="$t('pages.settings.ai.listingModel')"
                                        :options="modelOptions"
                                        class="mt-1 w-40 flex-none"
                                    />
                                </section>

                                <section
                                    v-if="showModelChoices"
                                    class="flex items-start justify-between gap-4"
                                >
                                    <div class="min-w-0">
                                        <h3 class="text-base font-semibold">
                                            {{ $t('pages.settings.ai.research') }}
                                        </h3>
                                        <p class="text-ink-soft mt-0.5 text-sm">
                                            {{ $t('pages.settings.ai.researchHint') }}
                                        </p>
                                        <p
                                            v-if="!providerSearchesWeb"
                                            class="text-ink-faint mt-0.5 text-xs"
                                        >
                                            {{
                                                $t('pages.settings.ai.researchUnavailable', {
                                                    provider: deviceStore.aiProvider?.label ?? '',
                                                })
                                            }}
                                        </p>
                                        <p
                                            v-else-if="!aiWebSearchEnabled"
                                            class="text-warning m-0 mt-0.5 flex items-center gap-1 text-xs"
                                            role="status"
                                        >
                                            <IconWarning
                                                class="h-3 w-3 flex-none"
                                                aria-hidden="true"
                                            />
                                            {{ $t('pages.settings.ai.researchWebSearchOff') }}
                                        </p>
                                        <LimitedModelNote
                                            v-else
                                            class="mt-0.5"
                                            :model="deviceStore.taskModel('company-research')"
                                        />
                                    </div>
                                    <div class="mt-1 flex flex-none gap-2">
                                        <SelectField
                                            id="settings-research-ai-model"
                                            v-model="researchAiModel"
                                            :aria-label="$t('pages.settings.ai.researchModel')"
                                            :options="modelOptions"
                                            :disabled="!researchAvailable"
                                            class="w-40"
                                        />
                                        <SelectField
                                            v-if="researchModelSupportsEffort"
                                            id="settings-research-ai-effort"
                                            v-model="researchAiEffort"
                                            :aria-label="$t('pages.settings.ai.researchEffort')"
                                            :options="effortOptions"
                                            :disabled="!researchAvailable"
                                            class="w-28"
                                        />
                                    </div>
                                </section>

                                <AiTaskModelSetting
                                    v-if="showModelChoices"
                                    task="work-experience-interview"
                                    id-prefix="settings-interview-ai"
                                    :title="$t('pages.settings.ai.interview')"
                                    :hint="$t('pages.settings.ai.interviewHint')"
                                />
                                <AiTaskModelSetting
                                    v-if="showModelChoices"
                                    task="resume-chat"
                                    id-prefix="settings-resume-ai"
                                    :title="$t('pages.settings.ai.resumeEditor')"
                                    :hint="$t('pages.settings.ai.resumeEditorHint')"
                                />

                                <AiPromptSettings />
                            </div>
                        </Transition>
                    </SettingsGroup>

                    <SettingsGroup id="data" :title="$t('pages.settings.groups.data')">
                        <DataSettings />
                    </SettingsGroup>

                    <SettingsGroup
                        id="command-line"
                        :title="$t('pages.settings.groups.commandLine')"
                    >
                        <CommandLineSettings />
                    </SettingsGroup>

                    <SettingsGroup
                        id="browser-extension"
                        :title="$t('pages.settings.groups.browserExtension')"
                    >
                        <BrowserExtensionSettings />
                    </SettingsGroup>

                    <SettingsGroup
                        v-if="isMac"
                        id="safari-extension"
                        :title="$t('pages.settings.groups.safariExtension')"
                    >
                        <SafariExtensionSettings />
                    </SettingsGroup>

                    <SettingsGroup id="support" :title="$t('pages.settings.groups.support')">
                        <SupportSettings />
                    </SettingsGroup>

                    <SettingsGroup id="about" :title="$t('pages.settings.groups.about')">
                        <AboutSettings />

                        <!-- Last on the page: few users want it, and none need to find it first. -->
                        <section class="tw-setting-row flex items-center justify-between gap-4">
                            <div class="min-w-0">
                                <h3 class="text-base font-semibold">
                                    {{ $t('pages.settings.devFeatures') }}
                                </h3>
                            </div>
                            <ToggleSwitch
                                v-model="devFeatures"
                                :label="$t('pages.settings.devFeatures')"
                            />
                        </section>
                    </SettingsGroup>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AboutSettings from '../components/settings/AboutSettings.vue'
import AiPromptSettings from '../components/settings/AiPromptSettings.vue'
import BrowserExtensionSettings from '../components/settings/BrowserExtensionSettings.vue'
import CommandLineSettings from '../components/settings/CommandLineSettings.vue'
import DataSettings from '../components/settings/DataSettings.vue'
import GoalAndGhostSettings from '../components/settings/GoalAndGhostSettings.vue'
import PayTargetSettings from '../components/settings/PayTargetSettings.vue'
import HomeAddressSettings from '../components/settings/HomeAddressSettings.vue'
import JobSearchSettings from '../components/settings/JobSearchSettings.vue'
import AiTaskModelSetting from '../components/settings/AiTaskModelSetting.vue'
import LocalAiSettings from '../components/settings/LocalAiSettings.vue'
import ProfileLinkSettings from '../components/settings/ProfileLinkSettings.vue'
import ProConRulesSettings from '../components/settings/ProConRulesSettings.vue'
import SettingsGroup from '../components/settings/SettingsGroup.vue'
import SettingsRail from '../components/settings/SettingsRail.vue'
import SettingsSaveStatus from '../components/settings/SettingsSaveStatus.vue'
import ResumeFolderSettings from '../components/settings/ResumeFolderSettings.vue'
import ResumeValidationSettings from '../components/settings/ResumeValidationSettings.vue'
import ShortcutSettings from '../components/settings/ShortcutSettings.vue'
import CalendarSettings from '../components/settings/CalendarSettings.vue'
import StatusOptionsSettings from '../components/settings/StatusOptionsSettings.vue'
import SafariExtensionSettings from '../components/settings/SafariExtensionSettings.vue'
import SupportSettings from '../components/settings/SupportSettings.vue'
import LanguageSetting from '../components/settings/LanguageSetting.vue'
import ThemeSetting from '../components/settings/ThemeSetting.vue'
import AiModelsError from '../components/ui/AiModelsError.vue'
import LimitedModelNote from '../components/ui/LimitedModelNote.vue'
import AiProvidersMissing from '../components/ui/AiProvidersMissing.vue'
import AiSignIn from '../components/ui/AiSignIn.vue'
import SelectField from '../components/ui/SelectField.vue'
import ToggleSwitch from '../components/ui/ToggleSwitch.vue'
import IconWarning from '../assets/icons/triangle-exclamation.svg?component'
import { devFeaturesEnabled } from '../composables/devFeatures'
import { isMac } from '../composables/macFullScreen'
import { useScrollSpy } from '../composables/scrollSpy'
import { useSaveStatusStore } from '../store/saveStatus'
import { useUserStore } from '../store/user'
import { useDeviceSettingsStore } from '../store/deviceSettings'
import { useAppTour } from '../composables/tour/appTour'
import { AI_EFFORTS, isAiEffort } from '../shared/ai'
import { CLEARED_AI_MODELS } from '../shared/aiTaskSettings'
import { LOCAL_AI_PROVIDER } from '../shared/localAi'
import AppButton from '../components/ui/AppButton.vue'
import { t, type MessageKey } from '../i18n'

const userStore = useUserStore()
const deviceStore = useDeviceSettingsStore()
const route = useRoute()
const tour = useAppTour(useRouter())

// Ids double as `/settings#<id>` links from elsewhere in the app.
const ALL_GROUPS = [
    { id: 'general', labelKey: 'pages.settings.rail.general' },
    { id: 'job-searches', labelKey: 'pages.settings.rail.jobSearches' },
    { id: 'statuses', labelKey: 'pages.settings.rail.statuses' },
    { id: 'calendar', labelKey: 'pages.settings.rail.calendar' },
    { id: 'pros-cons', labelKey: 'pages.settings.rail.prosCons' },
    { id: 'resume-checks', labelKey: 'pages.settings.rail.resumeChecks' },
    { id: 'shortcuts', labelKey: 'pages.settings.rail.shortcuts' },
    { id: 'ai', labelKey: 'pages.settings.rail.ai' },
    { id: 'data', labelKey: 'pages.settings.rail.data' },
    { id: 'command-line', labelKey: 'pages.settings.rail.commandLine' },
    { id: 'browser-extension', labelKey: 'pages.settings.rail.browserExtension' },
    { id: 'safari-extension', labelKey: 'pages.settings.rail.safariExtension' },
    { id: 'support', labelKey: 'pages.settings.rail.support' },
    { id: 'about', labelKey: 'pages.settings.rail.about' },
] as const satisfies readonly { id: string; labelKey: MessageKey }[]
const GROUPS = ALL_GROUPS.filter((g) => isMac || g.id !== 'safari-extension')
const groups = computed(() => GROUPS.map((g) => ({ id: g.id, label: t(g.labelKey) })))
const groupOptions = computed(() => groups.value.map((g) => ({ value: g.id, label: g.label })))

const scroller = useTemplateRef<HTMLElement>('scroller')
const { active, jumpTo } = useScrollSpy(
    scroller,
    computed(() => GROUPS.map((g) => g.id)),
)

const jumpModel = computed({
    get: () => active.value,
    set: (id: string) => jumpTo(id, true),
})

async function jumpToHash(smooth: boolean) {
    const id = route.hash.slice(1)
    if (!GROUPS.some((g) => g.id === id)) return
    await nextTick()
    jumpTo(id, smooth)
}
onMounted(() => jumpToHash(false))
watch(
    () => route.hash,
    () => jumpToHash(true),
)

// Written straight through rather than held in a draft with a Save button: it
// is one boolean, and the timeline behind the page reflects it immediately,
// which is the whole confirmation the change needs.
const autoCompleteStatuses = computed({
    get: () => userStore.autoCompleteStatuses,
    set: (value: boolean) => void userStore.updateUser({ autoCompleteStatuses: value }),
})

const saveEditsWithoutAsking = computed({
    get: () => userStore.user?.saveEditsWithoutAsking ?? false,
    set: (value: boolean) => void userStore.updateUser({ saveEditsWithoutAsking: value }),
})

// Kept in localStorage, so there is no write to track; it reports one.
const devFeatures = computed({
    get: () => devFeaturesEnabled.value,
    set: (value: boolean) => {
        devFeaturesEnabled.value = value
        useSaveStatusStore().saved()
    },
})

const aiFeaturesEnabled = computed({
    get: () => deviceStore.settings?.aiFeaturesEnabled ?? false,
    set: (value: boolean) => void deviceStore.updateDeviceSettings({ aiFeaturesEnabled: value }),
})

const aiWebSearchEnabled = computed({
    get: () => deviceStore.webSearchEnabled,
    set: (value: boolean) => void deviceStore.updateDeviceSettings({ aiWebSearchEnabled: value }),
})

const checkingProviders = ref(false)
const providersChecked = ref(deviceStore.aiProviders.length > 0)

async function checkProviders() {
    checkingProviders.value = true
    try {
        await deviceStore.loadAiProviders()
    } catch (err) {
        console.error('[settings] provider check failed:', err)
    } finally {
        checkingProviders.value = false
        providersChecked.value = true
    }
}

// Every visit, so a login that expired since the last check shows its sign-in card (sc-391).
void checkProviders()

const installedProviders = computed(() => deviceStore.aiProviders.filter((p) => p.installed))

const showModelChoices = computed(
    () => !!deviceStore.aiProvider?.installed && !deviceStore.aiModelsError,
)

const localSelected = computed(() => deviceStore.aiProvider?.id === LOCAL_AI_PROVIDER)

// The local server is always offered, since its address is set only once it is picked. The current
// pick stays listed so the select can show it beside its "isn't installed" hint.
const providerOptions = computed(() =>
    deviceStore.aiProviders
        .filter(
            (p) => p.installed || p.id === LOCAL_AI_PROVIDER || p.id === deviceStore.aiProvider?.id,
        )
        .map((p) => ({ value: p.id, label: p.label })),
)

// A new provider's models are different ids, so both model choices reset to its defaults.
const aiProvider = computed({
    get: () => deviceStore.aiProvider?.id ?? '',
    set: (value: string) => {
        if (value === deviceStore.settings?.aiProvider) return
        if (providerOptions.value.some((p) => p.value === value)) {
            void deviceStore.updateDeviceSettings({
                aiProvider: value,
                ...CLEARED_AI_MODELS,
            })
        }
    },
})

const modelOptions = computed(() =>
    (deviceStore.aiProvider?.models ?? []).map((m) => ({ value: m.id, label: m.label })),
)

const listingAiModel = computed({
    get: () => deviceStore.taskModel('listing-parse')?.id ?? '',
    set: (value: string) => {
        if (modelOptions.value.some((m) => m.value === value)) {
            void deviceStore.updateDeviceSettings({ listingAiModel: value })
        }
    },
})

const researchAiModel = computed({
    get: () => deviceStore.taskModel('company-research')?.id ?? '',
    set: (value: string) => {
        if (modelOptions.value.some((m) => m.value === value)) {
            void deviceStore.updateDeviceSettings({ researchAiModel: value })
        }
    },
})

const effortOptions = computed(() =>
    AI_EFFORTS.map((e) => ({ value: e, label: t(`pages.settings.ai.effort.${e}`) })),
)

const researchAiEffort = computed({
    get: () => deviceStore.taskEffort('company-research'),
    set: (value: string) => {
        if (isAiEffort(value)) void deviceStore.updateDeviceSettings({ researchAiEffort: value })
    },
})

const providerSearchesWeb = computed(() => !!deviceStore.aiProvider?.capabilities.webTools)
const researchAvailable = computed(() => providerSearchesWeb.value && aiWebSearchEnabled.value)
// Codex and Copilot search with their other tools turned off one by one, which isn't proven.
const webSearchUnproven = computed(
    () => providerSearchesWeb.value && !deviceStore.aiProvider?.capabilities.webToolsOnly,
)

const researchModelSupportsEffort = computed(
    () =>
        !!deviceStore.aiProvider?.capabilities.effort &&
        !!deviceStore.aiProvider.models.find((m) => m.id === researchAiModel.value)?.supportsEffort,
)
</script>
