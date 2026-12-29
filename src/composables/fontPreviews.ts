// Fonts only a render has (the app's, a resume folder's `.fonts/`), added to the page
// so the Style form can draw each family's name in itself. Kept for the session:
// a family's file rarely changes, and a stale preview only shows a near look-alike.
import { reactive } from 'vue'

/** Family → the name it's registered under, apart so it never shadows an installed family. */
const registered = reactive(new Map<string, string>())
const loading = new Set<string>()
let next = 0

/** The CSS family a render-only font is drawn with, once its preview has loaded. */
export const previewFamily = (family: string) => registered.get(family)

/** Fetches and registers each family not yet loaded; one with no file to send is asked again next time. */
export function loadFontPreviews(
    families: string[],
    fetch: (family: string) => Promise<Uint8Array | null>,
) {
    for (const family of families) {
        if (registered.has(family) || loading.has(family)) continue
        loading.add(family)
        void register(family, fetch).finally(() => loading.delete(family))
    }
}

async function register(family: string, fetch: (family: string) => Promise<Uint8Array | null>) {
    try {
        const bytes = await fetch(family)
        if (!bytes) return
        const name = `tw-preview-${next++}`
        const face = new FontFace(name, new Uint8Array(bytes))
        await face.load()
        document.fonts.add(face)
        registered.set(family, name)
    } catch (err) {
        // The name just stays in the UI font.
        console.warn('[font preview] not loaded:', err)
    }
}
