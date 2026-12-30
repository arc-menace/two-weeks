<template>
    <section class="flex flex-col gap-3">
        <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.resumeFolderSettings.title') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.resumeFolderSettings.hint') }}
                </p>
            </div>
            <AppButton
                class="mt-1 shrink-0"
                variant="tonal"
                size="small"
                :disabled="busy"
                @click="pick('other')"
            >
                {{ $t('settings.resumeFolderSettings.addFolder') }}
            </AppButton>
        </div>
        <p v-if="folders === null" class="text-ink-faint m-0 text-sm">
            {{ $t('common.loading') }}
        </p>
        <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
            <li
                v-for="folder in folders"
                :key="folder.path"
                class="border-line flex items-center gap-2 rounded-lg border-[1px] border-solid px-3 py-1.5"
                data-test="resume-folder"
            >
                <div class="min-w-0 flex-1">
                    <p class="text-ink-soft m-0 text-sm break-all">{{ folder.path }}</p>
                    <p v-if="folder.primary || folder.missing" class="m-0 flex gap-2 text-xs">
                        <span v-if="folder.primary" class="text-ink-faint">
                            {{ $t('settings.resumeFolderSettings.primary') }}
                        </span>
                        <span v-if="folder.missing" class="text-danger">
                            {{ $t('settings.resumeFolderSettings.notFound') }}
                        </span>
                    </p>
                </div>
                <div class="flex shrink-0 gap-2">
                    <template v-if="folder.primary">
                        <AppButton
                            v-if="!folder.isDefault"
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="useDefault"
                        >
                            {{ $t('settings.resumeFolderSettings.useDefault') }}
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="pick('primary')"
                        >
                            {{ $t('settings.resumeFolderSettings.change') }}
                        </AppButton>
                    </template>
                    <template v-else>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="busy || folder.missing"
                            @click="run(() => deviceStore.makePrimaryResumeFolder(folder.path))"
                        >
                            {{ $t('settings.resumeFolderSettings.makePrimary') }}
                        </AppButton>
                        <AppButton
                            variant="tonal"
                            size="small"
                            :disabled="busy"
                            @click="run(() => deviceStore.removeResumeFolder(folder.path))"
                        >
                            {{ $t('common.remove') }}
                        </AppButton>
                    </template>
                </div>
            </li>
        </ul>
        <p v-if="error" role="alert" class="text-danger m-0 text-sm">{{ error }}</p>
        <ConfirmDialog ref="confirm" />
    </section>
</template>

<script setup lang="ts">
// The resume folders (sc-372): one primary, where new documents go, and any others.
import { onMounted, ref, useTemplateRef } from 'vue'

import { ipcErrorMessage } from '../../composables/ipcError'
import {
    confirmMessage,
    type ResumeFolderInfo,
    type ResumeFolderPick,
    type ResumeFolderRole,
} from '../../shared/resumeFolders'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { t } from '../../i18n'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import AppButton from '../ui/AppButton.vue'

const deviceStore = useDeviceSettingsStore()
const confirm = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirm')
const folders = ref<ResumeFolderInfo[] | null>(null)
const error = ref<string | null>(null)
const busy = ref(false)

onMounted(() => void load())

async function load() {
    try {
        folders.value = await window.api.listResumeFolders()
        error.value = null
    } catch (err) {
        error.value = ipcErrorMessage(err)
    }
}

async function run(action: () => Promise<unknown>) {
    busy.value = true
    try {
        await action()
        await load()
    } catch (err) {
        error.value = ipcErrorMessage(err)
    } finally {
        busy.value = false
    }
}

async function settle(pick: Promise<ResumeFolderPick>) {
    const result = await pick
    if (result.status !== 'confirm') return
    const yes = await confirm.value?.ask({
        title: result.replaces.length
            ? t('settings.resumeFolderSettings.confirmHolds')
            : t('settings.resumeFolderSettings.confirmLarge'),
        message: confirmMessage(result),
        confirm: t('settings.resumeFolderSettings.useFolder'),
    })
    if (yes) await deviceStore.confirmResumeFolder(result.token)
}

const pick = (role: ResumeFolderRole) => run(() => settle(deviceStore.pickResumeFolder(role)))
const useDefault = () => run(() => settle(deviceStore.useDefaultResumeFolder()))
</script>
