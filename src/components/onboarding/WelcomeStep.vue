<template>
    <div class="flex h-full flex-col text-center">
        <div class="flex flex-1 flex-col items-center justify-center py-6">
            <LogoDark v-if="isDark" class="h-20 w-20" aria-hidden="true" />
            <LogoLight v-else class="h-20 w-20" aria-hidden="true" />

            <h1 class="text-ink mt-6 text-4xl font-semibold tracking-tight">
                {{ $t('onboarding.welcomeStep.title') }}
            </h1>
            <p class="text-ink-soft mt-3 text-lg">{{ $t('onboarding.welcomeStep.tagline') }}</p>
        </div>

        <!-- Only once a translation is showing: English is the original -->
        <p v-if="translated" class="text-ink-soft text-xs">
            {{ $t('settings.languageSetting.aiNote') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { useEffectiveDark } from '../../composables/theme'
import { DEFAULT_LOCALE, uiLocale } from '../../i18n'
import LogoLight from '../../assets/logo/logo-light.svg?component'
import LogoDark from '../../assets/logo/logo-dark.svg?component'

const isDark = useEffectiveDark()
// A pick reloads the page, so this never changes under it
const translated = uiLocale() !== DEFAULT_LOCALE
</script>
