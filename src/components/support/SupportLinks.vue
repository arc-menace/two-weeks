<template>
    <div class="flex flex-col gap-1">
        <div class="flex flex-wrap gap-2">
            <AppButton
                :href="REPO_URL"
                target="_blank"
                rel="noopener noreferrer"
                variant="tonal"
                size="small"
            >
                <IconStar class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {{ $t('support.supportLinks.star') }}
            </AppButton>
            <AppButton variant="tonal" size="small" @click="share">
                <IconLink class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {{ $t('support.supportLinks.share') }}
            </AppButton>
            <AppButton
                :href="SPONSOR_URL"
                target="_blank"
                rel="noopener noreferrer"
                variant="tonal"
                size="small"
            >
                <IconGear class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {{ $t('support.supportLinks.sponsor') }}
            </AppButton>
            <AppButton
                :href="COFFEE_URL"
                target="_blank"
                rel="noopener noreferrer"
                variant="tonal"
                size="small"
            >
                <IconMugHot class="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {{ $t('support.supportLinks.coffee') }}
            </AppButton>
        </div>
        <p v-if="shared" class="text-ink-soft m-0 text-xs" role="status">{{ shared }}</p>
    </div>
</template>

<script setup lang="ts">
// Star, share, sponsor and buy a coffee. Links leave through the window's link guard, which
// opens them in the browser; nothing here handles payment.
import { ref } from 'vue'

import IconGear from '../../assets/icons/gear.svg?component'
import IconLink from '../../assets/icons/link.svg?component'
import IconMugHot from '../../assets/icons/mug-hot.svg?component'
import IconStar from '../../assets/icons/star.svg?component'
import { t } from '../../i18n'
import { COFFEE_URL, REPO_URL, SITE_URL, SPONSOR_URL, shareText } from '../../shared/support'
import AppButton from '../ui/AppButton.vue'

const shared = ref<string | null>(null)

async function share() {
    try {
        await navigator.clipboard.writeText(shareText())
        shared.value = t('support.supportLinks.copied')
    } catch {
        shared.value = t('support.supportLinks.copyFailed', { url: SITE_URL })
    }
}
</script>
