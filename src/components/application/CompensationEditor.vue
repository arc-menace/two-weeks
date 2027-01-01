<template>
    <div class="flex flex-col gap-5">
        <div class="grid grid-cols-[8rem_9rem_minmax(0,1fr)] gap-3">
            <TextField
                :id="`${id}-currency`"
                v-model="model.currency"
                :label="$t('application.compensationEditor.currency')"
                :placeholder="$t('application.compensationEditor.currencyPlaceholder')"
                :list="`${id}-currencies`"
                :error="currencyProblem(model.currency) ?? undefined"
            />
            <datalist :id="`${id}-currencies`">
                <option v-for="code in CURRENCIES" :key="code" :value="code" />
            </datalist>
            <TextField
                :id="`${id}-hours`"
                v-model="model.hoursPerWeek"
                :label="$t('application.compensationEditor.hours')"
                :placeholder="String(DEFAULT_HOURS_PER_WEEK)"
                :error="hoursProblem(model.hoursPerWeek) ?? undefined"
            />
            <TextField
                :id="`${id}-notes`"
                v-model="model.notes"
                :label="$t('application.compensationEditor.notes')"
            />
        </div>

        <section
            v-for="section in SECTIONS"
            :key="section.category"
            class="flex flex-col"
            :aria-label="$t(section.title)"
        >
            <h4 class="text-ink mb-2 text-sm font-medium">{{ $t(section.title) }}</h4>
            <!-- Each row carries the space under it, so it slides in and out with the row. -->
            <TransitionGroup name="tw-reveal" tag="div" class="flex flex-col">
                <div v-if="!itemsOf(section.category).length" key="empty">
                    <p class="text-ink-faint mb-2 text-sm">{{ $t(section.empty) }}</p>
                </div>
                <div v-for="item in itemsOf(section.category)" :key="item.key">
                    <div
                        class="mb-2 flex items-center gap-1.5"
                        @dragover="dragOver($event, item)"
                        @drop="drop($event)"
                    >
                        <!-- A lone row has nothing to reorder against; the spacer keeps it aligned. -->
                        <span v-if="itemsOf(section.category).length < 2" class="w-4 shrink-0" />
                        <button
                            v-else
                            type="button"
                            draggable="true"
                            class="text-ink-faint hover:text-ink flex h-7 w-4 shrink-0 cursor-grab items-center justify-center border-0 bg-transparent p-0"
                            :aria-label="
                                $t('application.compensationEditor.reorder', {
                                    item: itemName(item),
                                })
                            "
                            :title="$t('application.compensationEditor.dragToReorder')"
                            @dragstart="dragStart($event, item)"
                            @dragend="dragEnd"
                            @keydown.up.prevent="move(item, -1)"
                            @keydown.down.prevent="move(item, 1)"
                        >
                            <IconGrip class="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <div
                            :class="[
                                'border-line flex min-w-0 flex-1 flex-col gap-3 rounded-lg border-[1px] border-solid p-2',
                                {
                                    'tw-comp-row--dragging': dragged === item,
                                    'tw-comp-row--drop-before':
                                        dropAt?.item === item && !dropAt.after,
                                    'tw-comp-row--drop-after':
                                        dropAt?.item === item && dropAt.after,
                                },
                            ]"
                        >
                            <div class="flex flex-wrap items-center gap-2">
                                <SelectField
                                    :id="`${id}-${item.key}-kind`"
                                    :model-value="item.kind"
                                    :options="kindOptions(item)"
                                    :aria-label="$t('application.compensationEditor.kind')"
                                    dense
                                    class="w-44"
                                    @update:model-value="setItemKind(item, $event)"
                                />
                                <SelectField
                                    :id="`${id}-${item.key}-measure`"
                                    :model-value="item.measure"
                                    :options="measureOptions(item)"
                                    :aria-label="
                                        $t('application.compensationEditor.figure', {
                                            item: itemName(item),
                                        })
                                    "
                                    dense
                                    class="w-32"
                                    @update:model-value="
                                        item.measure = $event as CompensationMeasure
                                    "
                                />

                                <template
                                    v-if="item.measure === 'amount' || item.measure === 'percent'"
                                >
                                    <input
                                        v-model="item.min"
                                        :aria-label="
                                            $t('application.compensationEditor.lowEnd', {
                                                item: itemName(item),
                                            })
                                        "
                                        :placeholder="
                                            item.measure === 'percent'
                                                ? '5'
                                                : $t('application.compensationEditor.min')
                                        "
                                        inputmode="decimal"
                                        :class="[FIELD, 'w-24']"
                                    />
                                    <span class="text-ink-faint text-sm">–</span>
                                    <input
                                        v-model="item.max"
                                        :aria-label="
                                            $t('application.compensationEditor.highEnd', {
                                                item: itemName(item),
                                            })
                                        "
                                        :placeholder="
                                            item.measure === 'percent'
                                                ? '10'
                                                : $t('application.compensationEditor.max')
                                        "
                                        inputmode="decimal"
                                        :class="[FIELD, 'w-24']"
                                    />
                                </template>
                                <template v-if="item.measure === 'amount'">
                                    <SelectField
                                        :id="`${id}-${item.key}-period`"
                                        v-model="item.period"
                                        :options="withValue(PAY_PERIODS, item.period)"
                                        :aria-label="
                                            $t('application.compensationEditor.period', {
                                                item: itemName(item),
                                            })
                                        "
                                        dense
                                        class="w-32"
                                    />
                                </template>
                                <template v-else-if="item.measure === 'percent'">
                                    <span class="text-ink-soft text-sm">%</span>
                                    <SelectField
                                        :id="`${id}-${item.key}-of`"
                                        v-model="item.percentOf"
                                        :options="withValue(PERCENT_BASES, item.percentOf)"
                                        :aria-label="
                                            $t('application.compensationEditor.percentOf', {
                                                item: itemName(item),
                                            })
                                        "
                                        dense
                                        class="w-40"
                                    />
                                </template>
                                <template v-else-if="item.measure === 'quantity'">
                                    <input
                                        v-model="item.quantity"
                                        :aria-label="
                                            $t('application.compensationEditor.count', {
                                                item: itemName(item),
                                            })
                                        "
                                        placeholder="15"
                                        inputmode="numeric"
                                        :class="[FIELD, 'w-20']"
                                    />
                                    <SelectField
                                        :id="`${id}-${item.key}-unit`"
                                        v-model="item.quantityUnit"
                                        :options="withValue(QUANTITY_UNITS, item.quantityUnit)"
                                        :aria-label="
                                            $t('application.compensationEditor.unit', {
                                                item: itemName(item),
                                            })
                                        "
                                        dense
                                        class="w-28"
                                    />
                                </template>

                                <div class="ms-auto flex items-center gap-1">
                                    <!-- The slot shows the short word in the row's small text; the label names the item. -->
                                    <ToggleSwitch
                                        v-if="item.category === 'pay'"
                                        v-model="item.isGuaranteed"
                                        :label="
                                            $t('application.compensationEditor.isGuaranteed', {
                                                item: itemName(item),
                                            })
                                        "
                                        label-side="start"
                                        class="text-ink-soft me-2"
                                        :title="
                                            $t('application.compensationEditor.guaranteedTitle')
                                        "
                                    >
                                        <span class="text-xs">{{
                                            $t('application.compensationEditor.guaranteed')
                                        }}</span>
                                    </ToggleSwitch>
                                    <CollapseToggle
                                        :model-value="!expanded.has(item.key)"
                                        :label="
                                            $t('application.compensationEditor.details', {
                                                item: itemName(item),
                                            })
                                        "
                                        :controls="`${id}-${item.key}-details`"
                                        @update:model-value="toggle(item.key)"
                                    />
                                    <button
                                        type="button"
                                        class="text-ink-faint hover:text-danger flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0"
                                        :aria-label="
                                            $t('application.compensationEditor.remove', {
                                                item: itemName(item),
                                            })
                                        "
                                        @click="remove(item)"
                                    >
                                        <IconXmark class="h-3 w-3" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>

                            <div
                                v-if="expanded.has(item.key)"
                                :id="`${id}-${item.key}-details`"
                                class="flex flex-col gap-3"
                            >
                                <div
                                    v-if="EQUITY_KINDS.includes(item.kind)"
                                    class="grid grid-cols-4 gap-3"
                                >
                                    <TextField
                                        :id="`${id}-${item.key}-vesting`"
                                        v-model="item.vestingYears"
                                        :label="$t('application.compensationEditor.vesting')"
                                        placeholder="4"
                                    />
                                    <TextField
                                        :id="`${id}-${item.key}-cliff`"
                                        v-model="item.cliffMonths"
                                        :label="$t('application.compensationEditor.cliff')"
                                        placeholder="12"
                                    />
                                    <TextField
                                        :id="`${id}-${item.key}-shares`"
                                        v-model="item.shares"
                                        :label="$t('application.compensationEditor.shares')"
                                    />
                                    <TextField
                                        :id="`${id}-${item.key}-strike`"
                                        v-model="item.strikePrice"
                                        :label="$t('application.compensationEditor.strikePrice')"
                                    />
                                </div>
                                <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3">
                                    <TextField
                                        :id="`${id}-${item.key}-label`"
                                        v-model="item.label"
                                        :label="$t('application.compensationEditor.label')"
                                        :placeholder="kindLabel(item.kind)"
                                    />
                                    <TextField
                                        :id="`${id}-${item.key}-notes`"
                                        v-model="item.notes"
                                        :label="$t('application.compensationEditor.notes')"
                                    />
                                </div>
                            </div>

                            <p
                                v-if="compensationItemProblem(item)"
                                class="text-danger -mt-1 text-xs"
                            >
                                {{ compensationItemProblem(item) }}
                            </p>
                        </div>
                    </div>
                </div>
            </TransitionGroup>
            <AppButton
                variant="tonal"
                size="small"
                class="self-start"
                @click="add(section.category)"
            >
                <IconPlus class="me-1.5 h-3 w-3" aria-hidden="true" />
                {{ $t(section.add) }}
            </AppButton>
        </section>

        <div class="flex flex-col gap-1" role="group" :aria-labelledby="`${id}-override-label`">
            <span :id="`${id}-override-label`" class="text-ink text-sm font-medium">
                {{ $t('application.compensationEditor.override') }}
            </span>
            <div class="flex items-center gap-2">
                <input
                    v-model="model.overrideMin"
                    :aria-label="$t('application.compensationEditor.overrideLow')"
                    :placeholder="$t('application.compensationEditor.min')"
                    inputmode="decimal"
                    :class="[FIELD, 'w-28']"
                />
                <span class="text-ink-faint text-sm">–</span>
                <input
                    v-model="model.overrideMax"
                    :aria-label="$t('application.compensationEditor.overrideHigh')"
                    :placeholder="$t('application.compensationEditor.max')"
                    inputmode="decimal"
                    :class="[FIELD, 'w-28']"
                />
                <span class="text-ink-soft text-sm">{{
                    $t('application.compensationEditor.perYear')
                }}</span>
            </div>
            <p v-if="overrideProblem(model)" class="text-danger text-xs">
                {{ overrideProblem(model) }}
            </p>
            <p v-else class="text-ink-faint text-xs">
                {{ $t('application.compensationEditor.overrideHint') }}
            </p>
        </div>

        <div v-if="estimate || showTotals" class="flex flex-col gap-1">
            <CompensationTotals v-if="showTotals" :draft="model" />
            <ul
                v-if="estimate?.warnings.length"
                class="text-ink-faint m-0 list-none p-0 text-xs"
                :aria-label="$t('application.compensationEditor.warnings')"
            >
                <li v-for="warning in estimate?.warnings" :key="warning">{{ warning }}</li>
            </ul>
        </div>
    </div>
</template>

<script setup lang="ts">
// Edits one compensation package in place: pay and benefits as rows, with the
// yearly estimate and its warnings under them. Reusable wherever a package is edited (a
// listing's stated or estimated pay, an offer on the timeline); the caller
// owns the draft and saves it through compensationFromDraft.
import { computed, reactive, ref, watch } from 'vue'

import CollapseToggle from '../ui/CollapseToggle.vue'
import CompensationTotals from './CompensationTotals.vue'
import SelectField from '../ui/SelectField.vue'
import TextField from '../ui/TextField.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import IconGrip from '../../assets/icons/grip-vertical.svg?component'
import IconPlus from '../../assets/icons/plus.svg?component'
import IconXmark from '../../assets/icons/xmark.svg?component'
import {
    compensationFromDraft,
    compensationItemProblem,
    currencyProblem,
    EQUITY_KINDS,
    hoursProblem,
    itemName,
    newItemDraft,
    nextKind,
    overrideProblem,
    QUANTITY_UNITS,
    setItemKind,
    UNLIMITED_KINDS,
    type CompensationDraft,
    type CompensationItemDraft,
    type CompensationMeasure,
} from '../../drafts/compensationDraft'
import type { CompensationCategory } from '../../models'
import {
    BENEFIT_KINDS,
    DEFAULT_HOURS_PER_WEEK,
    estimateCompensation,
    PAY_KINDS,
    PAY_PERIODS,
    PERCENT_BASES,
} from '../../shared/compensation'
import AppButton from '../ui/AppButton.vue'
import { t, type MessageKey } from '../../i18n'

withDefaults(
    defineProps<{
        /** Prefix for the inputs' ids. */
        id: string
        /** False when the caller shows CompensationTotals elsewhere. */
        showTotals?: boolean
    }>(),
    { showTotals: true },
)

const model = defineModel<CompensationDraft>({ required: true })

const FIELD =
    'tw-field text-ink placeholder:text-ink-faint bg-card h-9 min-w-0 rounded-lg border-[1px] border-solid px-3 text-sm transition-colors'

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'SEK', 'INR', 'JPY', 'SGD']

const SECTIONS = [
    {
        category: 'pay',
        title: 'application.compensationEditor.pay.title',
        add: 'application.compensationEditor.pay.add',
        empty: 'application.compensationEditor.pay.empty',
    },
    {
        category: 'benefit',
        title: 'application.compensationEditor.benefit.title',
        add: 'application.compensationEditor.benefit.add',
        empty: 'application.compensationEditor.benefit.empty',
    },
] as const satisfies readonly {
    category: CompensationCategory
    title: MessageKey
    add: MessageKey
    empty: MessageKey
}[]

type Option = { value: string; label: string }

/** The known options, plus a saved value they don't name so a save keeps it. */
function withValue(options: readonly Option[], value: string): Option[] {
    return !value || options.some((o) => o.value === value)
        ? [...options]
        : [...options, { value, label: value }]
}

const kindLabel = (kind: string) =>
    [...PAY_KINDS, ...BENEFIT_KINDS].find((k) => k.value === kind)?.label ?? kind

const kindOptions = (item: CompensationItemDraft) =>
    withValue(item.category === 'pay' ? PAY_KINDS : BENEFIT_KINDS, item.kind)

function measureOptions(item: CompensationItemDraft): Option[] {
    const options = [
        { value: 'amount', label: t('application.compensationEditor.measure.amount') },
        { value: 'percent', label: t('application.compensationEditor.measure.percent') },
        { value: 'quantity', label: t('application.compensationEditor.measure.quantity') },
    ]
    if (UNLIMITED_KINDS.includes(item.kind))
        options.push({
            value: 'unlimited',
            label: t('application.compensationEditor.measure.unlimited'),
        })
    return options
}

const itemsOf = (category: CompensationCategory) =>
    model.value.items.filter((i) => i.category === category)

function add(category: CompensationCategory) {
    model.value.items.push(newItemDraft(category, nextKind(model.value, category)))
}

function remove(item: CompensationItemDraft) {
    const at = model.value.items.indexOf(item)
    // Gone already on a second click as the row slides out.
    if (at !== -1) model.value.items.splice(at, 1)
}

/** Puts `item` beside `target`, in the same section. Saved order is array order. */
function moveTo(item: CompensationItemDraft, target: CompensationItemDraft, after: boolean) {
    if (item === target || item.category !== target.category) return
    const items = model.value.items
    items.splice(items.indexOf(item), 1)
    items.splice(items.indexOf(target) + (after ? 1 : 0), 0, item)
}

/** The grip's arrow keys: one step within the section. */
function move(item: CompensationItemDraft, step: -1 | 1) {
    const siblings = itemsOf(item.category)
    const target = siblings[siblings.indexOf(item) + step]
    if (target) moveTo(item, target, step === 1)
}

const dragged = ref<CompensationItemDraft | null>(null)
/** The row the drop marker sits on, and which side of it. */
const dropAt = ref<{ item: CompensationItemDraft; after: boolean } | null>(null)

function dragStart(event: DragEvent, item: CompensationItemDraft) {
    dragged.value = item
    if (!event.dataTransfer) return
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(item.key))
    // The whole card, not just the grip, follows the cursor.
    const card = (event.currentTarget as HTMLElement).nextElementSibling
    if (card) event.dataTransfer.setDragImage(card, 0, 0)
}

function dragOver(event: DragEvent, item: CompensationItemDraft) {
    if (!dragged.value || dragged.value.category !== item.category) return
    event.preventDefault()
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    dropAt.value = { item, after: event.clientY > box.top + box.height / 2 }
}

function dragEnd() {
    dragged.value = null
    dropAt.value = null
}

function drop(event: DragEvent) {
    event.preventDefault()
    const item = dragged.value
    const at = dropAt.value
    dragEnd()
    if (item && at) moveTo(item, at.item, at.after)
}

// Rows open on first sight when they carry something only the details show.
const expanded = reactive(new Set<number>())
const seen = new Set<number>()
watch(
    () => model.value.items,
    (items) => {
        for (const item of items) {
            if (seen.has(item.key)) continue
            seen.add(item.key)
            const extras = [item.label, item.notes, item.vestingYears, item.cliffMonths]
            if (extras.some((v) => v.trim()) || EQUITY_KINDS.includes(item.kind)) {
                expanded.add(item.key)
            }
        }
    },
    { immediate: true, deep: true },
)

function toggle(key: number) {
    if (!expanded.delete(key)) expanded.add(key)
}

const estimate = computed(() => {
    const pkg = compensationFromDraft(model.value)
    return pkg?.items.length ? estimateCompensation(pkg) : null
})
</script>

<style scoped>
.tw-comp-row--dragging {
    opacity: 0.45;
}

.tw-comp-row--drop-before {
    box-shadow: 0 -2px 0 var(--color-brand-500);
}

.tw-comp-row--drop-after {
    box-shadow: 0 2px 0 var(--color-brand-500);
}
</style>
