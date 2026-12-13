<template>
    <OnboardingStepShell :title="$t('onboarding.termsAndTelemetryAgreement.title')">
        <!-- A plain-language summary with the full text behind a disclosure,
             rather than a scrollbox of legalese. The step then fits an 800x600
             window without stacking a second scrollbar inside the first. -->
        <ul class="m-0 flex list-none flex-col gap-2.5 p-0">
            <li v-for="point in SUMMARY" :key="point" class="flex items-start gap-2.5">
                <IconCheck class="text-brand-500 mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden="true" />
                <span class="text-ink-soft text-sm leading-relaxed">{{ $t(point) }}</span>
            </li>
        </ul>

        <label class="mt-5 flex cursor-pointer items-start gap-3 select-none">
            <input v-model="acceptedTos" type="checkbox" class="sr-only" />
            <span
                class="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-md border-[1px] border-solid transition-colors"
                :class="
                    acceptedTos
                        ? 'border-primary bg-primary text-white'
                        : 'border-line-strong bg-card text-transparent'
                "
            >
                <IconCheck class="h-3 w-3" aria-hidden="true" />
            </span>
            <span class="text-ink text-sm leading-5">
                {{ $t('onboarding.termsAndTelemetryAgreement.accept') }}
                <span class="text-ink-faint">
                    {{ $t('onboarding.termsAndTelemetryAgreement.required') }}
                </span>
            </span>
        </label>

        <details class="border-line mt-5 rounded-xl border-[1px] border-solid">
            <summary class="text-ink-soft hover:text-ink cursor-pointer px-4 py-2.5 text-sm">
                {{ $t('onboarding.termsAndTelemetryAgreement.readTerms') }}
            </summary>
            <div class="text-ink-soft px-4 pb-4 text-sm leading-relaxed">
                <p>{{ $t('onboarding.termsAndTelemetryAgreement.terms.storage') }}</p>
                <p class="mt-2">{{ $t('onboarding.termsAndTelemetryAgreement.terms.ai') }}</p>
                <p class="mt-2">
                    {{ $t('onboarding.termsAndTelemetryAgreement.terms.noGuarantee') }}
                </p>
                <!-- The license needs no acceptance (AGPL-3.0 section 9), so it sits outside the terms. -->
                <p class="mt-2">{{ $t('onboarding.termsAndTelemetryAgreement.terms.license') }}</p>
            </div>
        </details>

        <!-- Opt-in, and visibly separate from the required checkbox so the two
             never read as one decision. -->
        <div class="border-line mt-5 rounded-xl border-[1px] border-solid p-4">
            <div class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                    <p class="text-ink text-sm font-semibold">
                        {{ $t('onboarding.termsAndTelemetryAgreement.telemetry') }}
                    </p>
                    <p class="text-ink-soft mt-1 text-sm leading-relaxed">
                        {{ $t('shared.telemetry.description') }}
                        {{ $t('onboarding.termsAndTelemetryAgreement.telemetryOff') }}
                    </p>
                </div>
                <ToggleSwitch
                    v-model="telemetryEnabled"
                    :label="$t('onboarding.termsAndTelemetryAgreement.telemetry')"
                />
            </div>
        </div>
    </OnboardingStepShell>
</template>

<script setup lang="ts">
// Step 2. Owns nothing: the page holds the draft and decides when either
// answer reaches the user row.
import OnboardingStepShell from './OnboardingStepShell.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import IconCheck from '../../assets/icons/check.svg?component'
import type { MessageKey } from '../../i18n'

const SUMMARY: MessageKey[] = [
    'onboarding.termsAndTelemetryAgreement.summary.license',
    'onboarding.termsAndTelemetryAgreement.summary.local',
    'onboarding.termsAndTelemetryAgreement.summary.ai',
]

const acceptedTos = defineModel<boolean>('acceptedTos', { required: true })
const telemetryEnabled = defineModel<boolean>('telemetryEnabled', { required: true })
</script>
