<template>
    <section class="flex flex-col gap-3">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">{{ $t('settings.payTargetSettings.title') }}</h3>
            <p class="text-ink-soft mt-0.5 text-sm">{{ $t('settings.payTargetSettings.hint') }}</p>
        </div>
        <div class="flex flex-wrap gap-3">
            <TextField
                id="settings-target-pay"
                v-model="target"
                :label="$t('settings.payTargetSettings.target')"
                :placeholder="$t('settings.payTargetSettings.targetPlaceholder')"
                input-class="w-36"
                :error="targetError"
            />
            <TextField
                id="settings-currency"
                v-model="currency"
                :label="$t('settings.payTargetSettings.currency')"
                :placeholder="$t('settings.payTargetSettings.currencyPlaceholder')"
                input-class="w-24"
                :maxlength="3"
                :error="currencyError"
            />
        </div>
        <ChangedOutsideBar v-if="targetChanged || currencyChanged" @reload="reload" />
    </section>
</template>

<script setup lang="ts">
// Written straight through like the goal; an invalid value stays in its field unsaved.
import { computed, ref } from 'vue'

import ChangedOutsideBar from '../ui/ChangedOutsideBar.vue'
import TextField from '../ui/TextField.vue'
import { useWrittenFields } from '../../composables/outsideChange'
import { t } from '../../i18n'
import { currencyProblem, plain, readFigure } from '../../drafts/compensationDraft'
import { toHundredths } from '../../shared/compensation'
import { isValidTargetAnnualPay } from '../../shared/userSettings'
import { useUserStore } from '../../store/user'

const userStore = useUserStore()
const user = userStore.user

const target = ref<string | number | null>(
    user?.targetAnnualPay != null ? plain(user.targetAnnualPay / 100) : '',
)
const currency = ref<string | number | null>(user?.currency ?? '')

/** Hundredths, null when blank, NaN when unreadable. */
const targetAmount = computed(() => {
    const figure = readFigure(String(target.value ?? ''))
    return figure === null ? null : toHundredths(figure)
})

const targetError = computed(() => {
    const amount = targetAmount.value
    return amount === null || isValidTargetAnnualPay(amount)
        ? undefined
        : t('settings.payTargetSettings.targetError')
})
const currencyError = computed(() => currencyProblem(String(currency.value ?? '')) ?? undefined)

const { changedOutside: targetChanged, reload: reloadTarget } = useWrittenFields({
    row: () => userStore.user?.targetAnnualPay ?? null,
    local: () => {
        const amount = targetAmount.value
        return amount !== null && !isValidTargetAnnualPay(amount) ? undefined : amount
    },
    apply: (amount) => (target.value = amount === null ? '' : plain(amount / 100)),
    write: (amount) => userStore.updateUser({ targetAnnualPay: amount }),
})

const { changedOutside: currencyChanged, reload: reloadCurrency } = useWrittenFields({
    row: () => userStore.user?.currency ?? null,
    local: () => {
        const code = String(currency.value ?? '')
            .trim()
            .toUpperCase()
        return currencyProblem(code) ? undefined : code || null
    },
    apply: (code) => (currency.value = code ?? ''),
    write: (code) => userStore.updateUser({ currency: code }),
})

function reload() {
    if (targetChanged.value) reloadTarget()
    if (currencyChanged.value) reloadCurrency()
}
</script>
