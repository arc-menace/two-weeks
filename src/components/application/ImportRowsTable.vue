<template>
    <table class="w-full border-collapse text-sm">
        <thead class="bg-raised sticky top-0">
            <tr class="text-ink-soft text-start">
                <th v-if="selectable" class="w-8 pb-2">
                    <span class="sr-only">{{ $t('application.importRowsTable.import') }}</span>
                </th>
                <th class="w-12 pb-2 font-medium">{{ $t('application.importRowsTable.row') }}</th>
                <th class="pb-2 font-medium">{{ $t('application.importRowsTable.jobTitle') }}</th>
                <th class="pb-2 font-medium">{{ $t('application.importRowsTable.company') }}</th>
                <th class="pb-2 font-medium">{{ $t('application.importRowsTable.status') }}</th>
                <th class="pb-2 font-medium">{{ $t('application.importRowsTable.applied') }}</th>
                <th class="pb-2 font-medium">{{ $t('application.importRowsTable.pay') }}</th>
                <th class="pb-2 font-medium">{{ $t('application.importRowsTable.issues') }}</th>
            </tr>
        </thead>
        <tbody>
            <tr
                v-for="row in rows"
                :key="row.row"
                class="border-line border-t align-top [border-top-style:solid]"
                :class="selectable && !included?.has(row.row) ? 'text-ink-faint' : ''"
            >
                <td v-if="selectable" class="py-1.5">
                    <input
                        type="checkbox"
                        class="accent-brand-500"
                        :checked="included?.has(row.row)"
                        :disabled="row.errors.length > 0"
                        :aria-label="$t('application.importRowsTable.importRow', { row: row.row })"
                        @change="toggle(row.row)"
                    />
                </td>
                <td class="text-ink-soft py-1.5">{{ row.row }}</td>
                <td class="py-1.5 pe-3">{{ row.jobTitle }}</td>
                <td class="py-1.5 pe-3">
                    {{ row.companyName }}
                    <span
                        v-if="row.companyIsNew"
                        class="bg-card text-ink-soft ms-1 rounded px-1 text-xs"
                    >
                        {{ $t('application.importRowsTable.new') }}
                    </span>
                </td>
                <td class="py-1.5 pe-3">{{ row.status }}</td>
                <td class="py-1.5 pe-3 whitespace-nowrap">
                    {{ row.dateApplied && formatDate(row.dateApplied, {}) }}
                </td>
                <td class="py-1.5 pe-3 whitespace-nowrap">{{ row.pay && tm(row.pay) }}</td>
                <td class="py-1.5">
                    <p
                        v-for="(message, i) in row.errors"
                        :key="i"
                        class="text-danger m-0 flex items-center gap-1"
                    >
                        <IconTriangleExclamation class="h-3 w-3 flex-none" aria-hidden="true" />
                        {{ tm(message) }}
                    </p>
                    <p v-if="row.duplicate" class="text-warning m-0">
                        {{
                            $t('application.importRowsTable.duplicate', {
                                match: tm(row.duplicate),
                            })
                        }}
                    </p>
                    <p v-for="(message, i) in row.warnings" :key="i" class="text-ink-soft m-0">
                        {{ tm(message) }}
                    </p>
                </td>
            </tr>
        </tbody>
    </table>
</template>

<script setup lang="ts">
// The import dialog's rows as they'd be created. With `selectable`, a checkbox
// per row decides whether it imports; rows with errors can't.
import IconTriangleExclamation from '../../assets/icons/triangle-exclamation.svg?component'
import type { ImportPreviewRow } from '../../shared/applicationImport'
import { formatDate, tm } from '../../i18n'

defineProps<{ rows: readonly ImportPreviewRow[]; selectable?: boolean }>()

const included = defineModel<Set<number>>('included')

function toggle(row: number) {
    const next = new Set(included.value)
    if (!next.delete(row)) next.add(row)
    included.value = next
}
</script>
