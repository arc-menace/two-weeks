// The home page's "AI features" switch, mirroring the app's own (Settings, "AI features").
// One ref for the page, so every switch and every AI piece moves together.
import { onMounted, readonly, ref } from 'vue'

const STORAGE_KEY = 'two-weeks-site-ai'

const aiOn = ref(true)
let restored = false

function setAi(on: boolean) {
    aiOn.value = on
    try {
        localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
    } catch {
        // Private windows can refuse storage; the switch still works for this visit.
    }
}

export function useAiMode() {
    // On in the prerender, since the hero's AI interview sits above the only switch; a returning
    // visitor's choice is restored once mounted.
    onMounted(() => {
        if (restored) return
        restored = true
        try {
            aiOn.value = localStorage.getItem(STORAGE_KEY) !== 'off'
        } catch {
            // As above.
        }
    })
    return { aiOn: readonly(aiOn), setAi }
}
