// Whether the window is in macOS full screen, where the traffic lights and the title strip's logo are hidden.
import { onUnmounted, ref, type Ref } from 'vue'

export const isMac = navigator.userAgent.includes('Mac')

/** Always false off macOS: elsewhere full screen keeps the strip, so nothing moves. */
export function useMacFullScreen(): Readonly<Ref<boolean>> {
    const full = ref(false)
    if (!isMac) return full
    void window.api.isFullScreen().then((value) => (full.value = value))
    onUnmounted(window.api.onFullScreenChanged((value) => (full.value = value)))
    return full
}
