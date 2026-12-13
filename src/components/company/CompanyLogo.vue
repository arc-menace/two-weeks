<template>
    <ImageOrMonogram
        :src="src"
        :name="company.name"
        :alt="$t('company.logo.alt', { name: company.name })"
        :size="size"
    />
</template>

<script setup lang="ts">
import { computed } from 'vue'

import ImageOrMonogram from '../ui/ImageOrMonogram.vue'
import type { Company } from '../../models'
import { imageAssetSrc } from '../../shared/imageAsset'

const props = withDefaults(defineProps<{ company: Company; size?: number }>(), { size: 40 })

const src = computed(() =>
    props.company.logoFileName ? imageAssetSrc(props.company.logoFileName) : null,
)
</script>
