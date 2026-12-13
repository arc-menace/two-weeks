// Tab indents in Monaco, so the editors name its focus toggle while focused (sc-664).
import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { tabFocusBinding } from '../shared/shortcuts'
import { t } from '../i18n'
import { monaco } from './monaco'
import { formatBinding, IS_MAC } from './shortcuts'

export function tabFocusHint(tabMoves: boolean, mac = IS_MAC): string {
    const key = formatBinding(tabFocusBinding(mac), mac)
    return tabMoves
        ? t('resume.editorTabHint.tabMoves', { key })
        : t('resume.editorTabHint.tabIndents', { key })
}

/** Follows an editor's text focus and Monaco's tab focus mode, which is global to every editor.
 *  In a component, the listeners go with it. */
export function useTabFocusHint() {
    const focused = ref(false)
    const tabMoves = ref(false)
    const watches: monaco.IDisposable[] = []
    if (getCurrentScope()) onScopeDispose(() => watches.forEach((w) => w.dispose()))

    function attach(editor: monaco.editor.IStandaloneCodeEditor): monaco.IDisposable {
        const option = monaco.editor.EditorOption.tabFocusMode
        const read = () => (tabMoves.value = editor.getOption(option))
        read()
        const subscriptions = [
            editor.onDidFocusEditorText(() => {
                focused.value = true
                read()
            }),
            editor.onDidBlurEditorText(() => (focused.value = false)),
            editor.onDidChangeConfiguration((e) => {
                if (e.hasChanged(option)) read()
            }),
        ]
        const watch = { dispose: () => subscriptions.forEach((s) => s.dispose()) }
        watches.push(watch)
        return watch
    }

    return { focused, tabMoves, attach }
}
