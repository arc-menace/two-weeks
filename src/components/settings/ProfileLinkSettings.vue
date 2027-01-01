<template>
    <section class="flex flex-col gap-3">
        <div>
            <h3 class="text-base font-semibold">
                {{ $t('settings.profileLinkSettings.title') }}
            </h3>
        </div>
        <!-- Capped width keeps each name next to its switch; the switch's label makes the whole row the target. -->
        <ul class="m-0 grid max-w-xl list-none grid-cols-1 gap-x-4 gap-y-1 p-0 sm:grid-cols-2">
            <li v-for="network in SOCIAL_NETWORKS" :key="network">
                <ToggleSwitch
                    :model-value="!hidden.includes(network)"
                    :label="
                        $t('settings.profileLinkSettings.show', {
                            network: SOCIAL_NETWORK_NAMES[network],
                        })
                    "
                    label-side="start"
                    class="hover:bg-line/60 justify-between rounded-md px-3 py-1.5"
                    @update:model-value="(shown) => setShown(network, shown)"
                >
                    {{ SOCIAL_NETWORK_NAMES[network] }}
                </ToggleSwitch>
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import ToggleSwitch from '../ui/ToggleSwitch.vue'
import {
    SOCIAL_NETWORK_NAMES,
    SOCIAL_NETWORKS,
    type SocialNetwork,
} from '../../shared/companyProfile'
import { showIfFailed } from '../../composables/failureNotice'
import { useUserStore } from '../../store/user'

const userStore = useUserStore()

const hidden = computed(() => userStore.user?.hiddenProfileLinks ?? [])

function setShown(network: SocialNetwork, shown: boolean) {
    const rest = hidden.value.filter((n) => n !== network)
    showIfFailed(userStore.updateUser({ hiddenProfileLinks: shown ? rest : [...rest, network] }))
}
</script>
