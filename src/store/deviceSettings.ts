// This machine's settings: AI provider and models, theme, shortcuts, resume folders and
// the search the window shows. Kept apart from the user so sync can never carry them.
import { defineStore } from 'pinia'
import type { DeviceSettings, DeviceSettingsPatch } from '../models'
import type { AiEffort, AiModelInfo, AiProviderInfo } from '../shared/ai'
import type { AiPromptTaskId } from '../shared/aiPrompts'
import { taskEffort, taskModelId } from '../shared/aiTaskSettings'
import { tm } from '../i18n'
import type {
    ResumeFolderChange,
    ResumeFolderPick,
    ResumeFolderRole,
} from '../shared/resumeFolders'
import {
    SHORTCUT_ACTIONS,
    effectiveBindings,
    resetShortcutsPatch,
    shortcutsPatch,
    withBinding,
    type ShortcutBindings,
} from '../shared/shortcuts'
import { IS_MAC } from '../composables/shortcuts'
import { devFeaturesEnabled, pretendNoAiProviders } from '../composables/devFeatures'
import { moveStoredDocumentTabs } from '../composables/documentTabs'
import { useSaveStatusStore } from './saveStatus'
import { patchedDeviceSettings } from '../shared/settingsPatch'
import { reconcile } from './reconcile'
import { rowFromMain, writePatch } from './singletonWrites'

/** The latest provider check, per store: main runs every provider's CLI for one. */
const providerChecks = new WeakMap<object, { running: boolean; done: Promise<void> }>()

export const useDeviceSettingsStore = defineStore('deviceSettings', {
    state: () => ({
        /** Null only until initStore() loads it, as the user store's row. */
        settings: null as DeviceSettings | null,
        /** Loaded by loadAiProviders(); empty until then. */
        aiProviders: [] as AiProviderInfo[],
    }),
    getters: {
        /** The loaded row, as the user store's loadedUser. */
        loadedSettings(state): DeviceSettings {
            if (!state.settings)
                throw new Error('device settings read before initStore() loaded them')
            return state.settings
        },

        /** Whether to show AI features at all; main refuses to run one when this is off. */
        aiEnabled(state): boolean {
            return state.settings?.aiFeaturesEnabled ?? false
        },

        /** AI tasks may search the web; main refuses one when this is off. */
        webSearchEnabled(state): boolean {
            return state.settings?.aiWebSearchEnabled ?? false
        },

        /** The saved provider, or the first installed one when it is gone. */
        aiProvider(state): AiProviderInfo | null {
            return (
                state.aiProviders.find((p) => p.id === state.settings?.aiProvider) ??
                state.aiProviders.find((p) => p.installed) ??
                state.aiProviders[0] ??
                null
            )
        },

        /** Why the installed provider couldn't list its models; AI features can't run until it can. */
        aiModelsError(): string | null {
            const provider = this.aiProvider
            const error = provider?.installed ? provider.modelsError : null
            return error ? tm(error) : null
        },

        /** The model a task runs on, as main picks it (taskModelId); null when there are none to pick. */
        taskModel(): (id: AiPromptTaskId) => AiModelInfo | null {
            return (id) => {
                const provider = this.aiProvider
                if (!provider) return null
                const model = taskModelId(id, this.settings, provider.models, provider)
                return provider.models.find((m) => m.id === model) ?? null
            }
        },

        /** The thinking level a task runs at, as main picks it (taskEffort). */
        taskEffort(state): (id: AiPromptTaskId) => AiEffort {
            return (id) => taskEffort(id, state.settings)
        },

        shortcutBindings(state): ShortcutBindings {
            return effectiveBindings(
                state.settings?.keyboardShortcuts ?? {},
                IS_MAC,
                import.meta.env.DEV,
            )
        },
    },
    actions: {
        /** Shown at once (see writePatch). */
        async updateDeviceSettings(patch: DeviceSettingsPatch): Promise<DeviceSettings> {
            return writePatch(
                this,
                this.loadedSettings,
                patch,
                patchedDeviceSettings,
                (fields) => window.api.updateDeviceSettings(fields),
                (next) => {
                    this.settings = next
                },
            )
        },

        /** A row read from main, under the writes still in flight. */
        takeDeviceSettings(settings: DeviceSettings) {
            const next = rowFromMain(this, settings, patchedDeviceSettings)
            this.settings = this.settings ? reconcile(this.settings, next) : next
        },

        /** Joins a check already running: callers guard on an empty list, which it still is until the
         *  first check lands. `fresh` starts another, for what changed after that one began (a sign-in,
         *  a server address, a tool installed); the latest check answers for both. */
        loadAiProviders({ fresh = false } = {}): Promise<void> {
            const last = providerChecks.get(this)
            if (last?.running && !fresh) return last.done
            const check = { running: true, done: Promise.resolve() }
            providerChecks.set(this, check)
            check.done = (async () => {
                const reply = window.api.listAiProviders()
                await Promise.allSettled([reply])
                check.running = false
                const latest = providerChecks.get(this)
                if (latest && latest !== check) return latest.done
                const providers = await reply
                this.aiProviders =
                    devFeaturesEnabled.value && pretendNoAiProviders.value
                        ? providers.map((p) => ({
                              ...p,
                              installed: false,
                              version: null,
                              signedIn: null,
                          }))
                        : providers
            })()
            return check.done
        },

        /** A pick saved at once is applied here; one that needs a yes comes back for the caller to ask. */
        async takeFolderPick(pick: Promise<ResumeFolderPick>) {
            const result = await pick
            if (result.status === 'saved') {
                this.takeFolderChange(result)
                useSaveStatusStore().saved()
            }
            return result
        },

        /** The new list, and the Resumes page's stored tabs moved to follow their documents' new paths. */
        takeFolderChange({ deviceSettings, moves }: ResumeFolderChange) {
            this.takeDeviceSettings(deviceSettings)
            moveStoredDocumentTabs(moves)
        },

        /** Opens the folder dialog for the primary folder or another one (sc-372). */
        pickResumeFolder(role: ResumeFolderRole) {
            return this.takeFolderPick(window.api.pickResumeFolder(role))
        },

        useDefaultResumeFolder() {
            return this.takeFolderPick(window.api.useDefaultResumeFolder())
        },

        async confirmResumeFolder(token: string) {
            this.takeFolderChange(
                await useSaveStatusStore().track(window.api.confirmResumeFolder(token)),
            )
        },

        async makePrimaryResumeFolder(path: string) {
            this.takeFolderChange(
                await useSaveStatusStore().track(window.api.makePrimaryResumeFolder(path)),
            )
        },

        async removeResumeFolder(path: string) {
            this.takeFolderChange(
                await useSaveStatusStore().track(window.api.removeResumeFolder(path)),
            )
        },

        /** Gives `actionId` the binding (null resets it), unbinding whatever it conflicts with. */
        async setShortcut(actionId: string, binding: string | null) {
            const before = this.loadedSettings.keyboardShortcuts
            const after = withBinding(before, actionId, binding, IS_MAC, import.meta.env.DEV)
            await this.updateDeviceSettings({ keyboardShortcuts: shortcutsPatch(before, after) })
        },

        /** Every action back to its default. */
        async resetShortcuts() {
            await this.updateDeviceSettings({
                keyboardShortcuts: resetShortcutsPatch(SHORTCUT_ACTIONS.map((a) => a.id)),
            })
        },
    },
})
