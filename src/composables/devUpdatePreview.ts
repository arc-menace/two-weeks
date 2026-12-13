// The dev tools' made-up update state as one shared value, so the Dev page and the dev tools panel stay in
// step. Main holds the truth (it survives a reload) and pushes the state the sidebar and About show.
import { ref } from 'vue'
import type { UpdatePreview } from '../shared/appUpdate'
import { ipcErrorMessage } from './ipcError'

/** Null is the real state. */
export const devUpdatePreview = ref<UpdatePreview | null>(null)
export const devUpdatePreviewError = ref<string | null>(null)

let loaded: Promise<void> | null = null

/** Reads main's choice once per renderer load. */
export function loadDevUpdatePreview() {
    loaded ??= window.api.getUpdatePreview().then(
        (preview) => void (devUpdatePreview.value = preview),
        () => {
            loaded = null
        },
    )
    return loaded
}

export async function setDevUpdatePreview(preview: UpdatePreview | null) {
    devUpdatePreviewError.value = null
    devUpdatePreview.value = preview
    try {
        await window.api.setUpdatePreview(preview)
    } catch (err) {
        devUpdatePreviewError.value = ipcErrorMessage(err)
    }
}
