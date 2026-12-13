// Shows the Dev page in any build (sc-63). On by default in dev, off when packaged.
// Per machine, so it lives in localStorage rather than on the user row.
import { computed, ref } from 'vue'
import { persisted } from './persisted'

const STORAGE_KEY = 'devFeaturesEnabled'

export const devFeaturesEnabled = persisted(STORAGE_KEY, (stored) =>
    typeof stored === 'boolean' ? stored : import.meta.env.DEV,
)

/** Reports every AI provider as not installed, to preview that UI. Lasts the session. */
export const pretendNoAiProviders = ref(false)

/** A toggle's model for `pretendNoAiProviders` that reloads the providers on change.
 *  Takes the user store rather than importing it, since the store imports this file. */
export function usePretendNoAiProviders(deviceStore: { loadAiProviders(): Promise<unknown> }) {
    return computed({
        get: () => pretendNoAiProviders.value,
        set: (value: boolean) => {
            pretendNoAiProviders.value = value
            void deviceStore.loadAiProviders()
        },
    })
}
