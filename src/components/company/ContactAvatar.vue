<template>
    <ImageOrMonogram
        :src="src"
        :name="name"
        :alt="$t('company.contactAvatar.alt', { name })"
        :size="size"
        round
    />
</template>

<script setup lang="ts">
import { computed } from 'vue'

import ImageOrMonogram from '../ui/ImageOrMonogram.vue'
import { contactFullName, type Contact } from '../../models'
import { imageAssetSrc } from '../../shared/imageAsset'

const props = withDefaults(defineProps<{ contact: Contact; size?: number }>(), { size: 36 })

const name = computed(() => contactFullName(props.contact))
const src = computed(() =>
    props.contact.photoFileName ? imageAssetSrc(props.contact.photoFileName) : null,
)
</script>
