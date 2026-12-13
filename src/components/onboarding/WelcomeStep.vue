<template>
    <div class="flex h-full flex-col items-center justify-center py-6 text-center">
        <LogoDark v-if="isDark" class="h-20 w-20" aria-hidden="true" />
        <LogoLight v-else class="h-20 w-20" aria-hidden="true" />

        <h1 class="text-ink mt-6 text-4xl font-semibold tracking-tight">
            {{ $t('onboarding.welcomeStep.title') }}
        </h1>
        <p class="text-ink-soft mt-3 text-lg">{{ $t('onboarding.welcomeStep.tagline') }}</p>
    </div>
</template>

<script setup lang="ts">
import { useEffectiveDark } from '../../composables/theme'
import LogoLight from '../../assets/logo/logo-light.svg?component'
import LogoDark from '../../assets/logo/logo-dark.svg?component'

const isDark = useEffectiveDark()
</script>
