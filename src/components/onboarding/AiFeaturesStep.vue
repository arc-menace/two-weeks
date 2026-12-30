<template>
    <OnboardingStepShell :title="$t('onboarding.aiFeaturesStep.title')">
        <div class="border-line rounded-xl border-[1px] border-solid p-4">
            <div class="flex items-center justify-between gap-4">
                <p class="text-ink text-sm font-semibold">
                    {{ $t('onboarding.aiFeaturesStep.useAi') }}
                </p>
                <ToggleSwitch v-model="aiEnabled" :label="$t('onboarding.aiFeaturesStep.useAi')" />
            </div>
        </div>

        <div v-if="aiEnabled" class="mt-6">
            <Transition name="tw-scan-swap" mode="out-in">
                <AiToolScan v-if="providers === null" :timing="scan" />

                <div v-else>
                    <p id="onboarding-ai-provider" class="text-ink text-sm font-semibold">
                        {{ $t('onboarding.aiFeaturesStep.pickProvider') }}
                    </p>

                    <AiProvidersMissing
                        v-if="!installed.length"
                        class="mt-2"
                        :providers="providers"
                        @refresh="emit('refresh')"
                    />

                    <div
                        v-else
                        role="radiogroup"
                        aria-labelledby="onboarding-ai-provider"
                        class="mt-2 grid grid-cols-2 gap-3"
                    >
                        <button
                            v-for="(provider, i) in installed"
                            :key="provider.id"
                            type="button"
                            role="radio"
                            :aria-checked="aiProvider === provider.id"
                            :tabindex="i === tabStop ? 0 : -1"
                            class="tw-found-card bg-card cursor-pointer rounded-xl border-[1px] border-solid p-4 text-start transition-colors"
                            :class="
                                aiProvider === provider.id
                                    ? 'border-brand-500 ring-brand-500 ring-1'
                                    : 'border-line hover:border-ink-faint'
                            "
                            :style="{ animationDelay: `${i * scan.staggerMs}ms` }"
                            @click="aiProvider = provider.id"
                            @keydown="onKey"
                        >
                            <span class="text-ink block text-sm font-semibold">{{
                                provider.label
                            }}</span>
                            <span class="text-ink-faint mt-1 block text-xs">
                                {{
                                    provider.version
                                        ? $t('onboarding.aiFeaturesStep.version', {
                                              version: provider.version,
                                          })
                                        : $t('onboarding.aiFeaturesStep.installed')
                                }}
                            </span>
                        </button>
                    </div>

                    <AiSignIn
                        v-if="picked?.signedIn === false && picked.canSignIn"
                        :key="picked.id"
                        class="mt-3"
                        :provider="picked"
                        @signed-in="emit('refresh')"
                    />
                </div>
            </Transition>
        </div>
    </OnboardingStepShell>
</template>

<script setup lang="ts">
// Step 4. The AI switch belongs to the user and outlives any given job search.
import { computed } from 'vue'

import { AI_SCAN, type AiScanTiming } from './aiScanTiming'
import AiToolScan from './AiToolScan.vue'
import OnboardingStepShell from './OnboardingStepShell.vue'
import { useRovingRadio } from '../../composables/rovingFocus'
import AiProvidersMissing from '../ui/AiProvidersMissing.vue'
import AiSignIn from '../ui/AiSignIn.vue'
import ToggleSwitch from '../ui/ToggleSwitch.vue'
import type { AiProviderInfo } from '../../shared/ai'

const props = defineProps<{
    /** null while the page is still checking what is installed. */
    providers: AiProviderInfo[] | null
    /** Dev preview only; AI_SCAN otherwise. */
    timing?: Partial<AiScanTiming>
}>()
const emit = defineEmits<{ refresh: [] }>()

const aiEnabled = defineModel<boolean>('aiEnabled', { required: true })
const aiProvider = defineModel<string | null>('aiProvider', { required: true })

const scan = computed(() => ({ ...AI_SCAN, ...props.timing }))
const installed = computed(() => props.providers?.filter((p) => p.installed) ?? [])
const picked = computed(() => installed.value.find((p) => p.id === aiProvider.value) ?? null)

const { tabStop, onKey } = useRovingRadio<string | null>(
    () => installed.value.map((p) => p.id),
    () => aiProvider.value,
    (id) => (aiProvider.value = id),
)
</script>

<style scoped>
.tw-scan-swap-enter-active,
.tw-scan-swap-leave-active {
    transition: opacity 140ms ease;
}

.tw-scan-swap-enter-from,
.tw-scan-swap-leave-to {
    opacity: 0;
}

/* Found tools come in one after another. */
.tw-found-card {
    animation: tw-found-card 320ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
}

@keyframes tw-found-card {
    from {
        opacity: 0;
        transform: translateY(8px) scale(0.96);
    }
}

@media (prefers-reduced-motion: reduce) {
    .tw-found-card {
        animation: none;
    }
}
</style>
