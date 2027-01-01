<template>
    <section class="flex flex-col gap-3">
        <div class="min-w-0">
            <h3 class="text-base font-semibold">
                {{ $t('settings.homeAddressSettings.title') }}
            </h3>
            <p class="text-ink-soft mt-0.5 text-sm">
                {{ $t('settings.homeAddressSettings.hint') }}
            </p>
        </div>
        <TextField
            id="settings-home-address"
            v-model="address"
            :aria-label="$t('settings.homeAddressSettings.title')"
            :placeholder="$t('settings.homeAddressSettings.placeholder')"
            class="max-w-xl"
        />
    </section>
</template>

<script setup lang="ts">
// Written straight through like the other settings, but after a pause in typing
// so each keystroke isn't a save.
import { ref, watch } from 'vue'

import TextField from '../ui/TextField.vue'
import { useDebouncedSave } from '../../composables/debouncedSave'
import { showIfFailed } from '../../composables/failureNotice'
import { useUserStore } from '../../store/user'

const SAVE_DELAY_MS = 500

const userStore = useUserStore()
const address = ref<string | number | null>(userStore.user?.homeAddress ?? '')

function save() {
    const text = String(address.value ?? '').trim() || null
    if (text !== (userStore.user?.homeAddress ?? null))
        showIfFailed(userStore.updateUser({ homeAddress: text }))
}

const { schedule } = useDebouncedSave(save, SAVE_DELAY_MS)

watch(address, () => schedule(null))
</script>
