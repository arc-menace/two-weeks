<template>
    <div class="flex flex-col gap-6">
        <section class="flex items-center justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.importTitle') }}
                </h3>
            </div>
            <AppButton variant="tonal" size="small" class="shrink-0" @click="importing = true">
                {{ $t('settings.dataSettings.importButton') }}
            </AppButton>
            <ImportApplicationsModal v-model="importing" />
        </section>

        <section class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.exportTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.dataSettings.exportHint') }}
                </p>
                <p v-if="exportedText" class="text-ink-soft mt-1 text-sm" role="status">
                    {{ exportedText }}
                </p>
            </div>
            <AppButton variant="tonal" size="small" class="shrink-0" @click="openExport">
                {{ $t('settings.dataSettings.exportButton') }}
            </AppButton>
            <DataExportDialog ref="exportDialog" @exported="exported = $event" />
        </section>

        <section class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.backupTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.dataSettings.backupHint') }}
                </p>
                <p v-if="backup.error.value" class="text-danger mt-1 text-sm" role="alert">
                    {{ backup.error.value }}
                </p>
                <p v-else-if="backupSaved" class="text-ink-soft mt-1 text-sm" role="status">
                    {{ $t('settings.dataSettings.backupSaved') }}
                </p>
            </div>
            <AppButton
                variant="tonal"
                size="small"
                class="shrink-0"
                :loading="backup.busy.value"
                :disabled="restore.busy.value"
                @click="saveBackup"
            >
                {{ $t('settings.dataSettings.backupButton') }}
            </AppButton>
        </section>

        <section class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.restoreTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.dataSettings.restoreHint') }}
                </p>
                <p v-if="restore.error.value" class="text-danger mt-1 text-sm" role="alert">
                    {{ restore.error.value }}
                </p>
            </div>
            <AppButton
                variant="tonal"
                size="small"
                class="shrink-0"
                :loading="restore.busy.value"
                :disabled="backup.busy.value"
                @click="restoreBackup"
            >
                {{ $t('settings.dataSettings.restoreButton') }}
            </AppButton>
            <ConfirmDialog ref="confirm" />
        </section>

        <section class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.purgeTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.dataSettings.purgeHint') }}
                </p>
                <p v-if="purgeMessage" class="text-ink-soft mt-1 text-sm" role="status">
                    {{ purgeMessage }}
                </p>
            </div>
            <ConfirmButton
                variant="tonal"
                :label="$t('settings.dataSettings.purgeButton')"
                :prompt="$t('settings.dataSettings.purgePrompt')"
                :confirm-label="$t('common.delete')"
                :busy="purging"
                class="mt-1 shrink-0"
                @confirm="purge"
            />
        </section>

        <section class="flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.logTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">
                    {{ $t('settings.dataSettings.logHint') }}
                </p>
                <p v-if="logs.error.value" class="text-danger mt-1 text-sm" role="alert">
                    {{ logs.error.value }}
                </p>
            </div>
            <AppButton
                variant="tonal"
                size="small"
                class="shrink-0"
                :loading="logs.busy.value"
                @click="openLogs"
            >
                {{ $t('settings.dataSettings.logButton') }}
            </AppButton>
        </section>

        <section class="tw-setting-row flex items-start justify-between gap-4">
            <div class="min-w-0">
                <h3 class="text-base font-semibold">
                    {{ $t('settings.dataSettings.telemetryTitle') }}
                </h3>
                <p class="text-ink-soft mt-0.5 text-sm">{{ $t('shared.telemetry.description') }}</p>
            </div>
            <ToggleSwitch
                v-model="telemetryEnabled"
                :label="$t('settings.dataSettings.telemetryTitle')"
                class="mt-1"
            />
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'

import ImportApplicationsModal from '../application/ImportApplicationsModal.vue'
import DataExportDialog from './DataExportDialog.vue'
import ConfirmButton from '../ui/ConfirmButton.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import { useBusy } from '../../composables/busy'
import { ipcErrorMessage } from '../../composables/ipcError'
import AppButton from '../ui/AppButton.vue'
import { EXPORT_TABLES, type DataExportCounts } from '../../shared/dataExport'
import { formatDate, formatList, formatNumber, t } from '../../i18n'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import { showIfFailed } from '../../composables/failureNotice'
import { useDeviceSettingsStore } from '../../store/deviceSettings'

const deviceStore = useDeviceSettingsStore()
const telemetryEnabled = computed({
    get: () => deviceStore.settings?.telemetryEnabled ?? false,
    set: (value: boolean) =>
        showIfFailed(deviceStore.updateDeviceSettings({ telemetryEnabled: value })),
})

const importing = ref(false)

const exportDialog = useTemplateRef<InstanceType<typeof DataExportDialog>>('exportDialog')
const exported = ref<DataExportCounts | null>(null)

function openExport() {
    exported.value = null
    exportDialog.value?.open()
}

const EXPORTED_COUNTS = {
    applications: 'settings.dataSettings.exportedApplications',
    companies: 'settings.dataSettings.exportedCompanies',
    contacts: 'settings.dataSettings.exportedContacts',
} as const

/** "Exported 12 applications, 5 companies, and 3 contacts." */
const exportedText = computed(() => {
    const counts = exported.value
    if (!counts) return null
    const tables = EXPORT_TABLES.flatMap((table) => {
        const n = counts[table]
        return n === undefined ? [] : [t(EXPORTED_COUNTS[table], { count: formatNumber(n) }, n)]
    })
    return t('settings.dataSettings.exported', { tables: formatList(tables) })
})

const backup = useBusy()
const backupSaved = ref(false)

async function saveBackup() {
    backupSaved.value = false
    await backup.run(async () => {
        backupSaved.value = await window.api.saveBackup()
    })
}

const restore = useBusy()
const confirm = useTemplateRef<InstanceType<typeof ConfirmDialog>>('confirm')

async function restoreBackup() {
    await restore.run(async () => {
        const opened = await window.api.openBackup()
        if (!opened) return
        const date = formatDate(opened.createdAt, { dateStyle: 'long', timeStyle: 'short' })
        const yes = await confirm.value?.ask({
            title: t('settings.dataSettings.restoreConfirmTitle'),
            message: opened.databaseOnly
                ? t('settings.dataSettings.restoreConfirmDatabase', { date })
                : t('settings.dataSettings.restoreConfirm', { date }),
            confirm: t('settings.dataSettings.restoreConfirmButton'),
            danger: true,
        })
        if (yes) await window.api.restoreBackup(opened.token)
        else await window.api.discardBackup()
    })
}

const logs = useBusy()
const openLogs = () => logs.run(() => window.api.openLogFolder())

const purging = ref(false)
const purgeMessage = ref<string | null>(null)

async function purge() {
    purging.value = true
    try {
        const count = await window.api.purgeAiConversations()
        purgeMessage.value =
            count === 0
                ? t('settings.dataSettings.purgedNone')
                : t('settings.dataSettings.purged', { count: formatNumber(count) }, count)
    } catch (err) {
        purgeMessage.value = t('settings.dataSettings.purgeFailed', { error: ipcErrorMessage(err) })
    } finally {
        purging.value = false
    }
}
</script>
