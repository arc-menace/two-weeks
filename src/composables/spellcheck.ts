// Spelling squiggles and quick fixes for the markdown editor (sc-274). Monaco
// draws its own text, so Chromium's native underline never shows on it.
import { wordsToCheck, type SpellcheckBridge } from '../shared/spellcheck'
import { showIfFailed } from './failureNotice'
import { monaco } from './monaco'
import { t } from '../i18n'

export const SPELLCHECK_MARKERS = 'spellcheck'
const ADD_WORD = 'two-weeks.spellcheck.addWord'
// Read when a marker is made, after the locale is set; the code actions match markers by it
const source = () => t('composables.spellcheck.source')
const DEBOUNCE_MS = 300

/** Word → misspelled, across documents. */
const verdicts = new Map<string, boolean>()

/** Models checked so far, to recheck when a dictionary loads. */
const checked = new Set<monaco.editor.ITextModel>()

const bridge = (): SpellcheckBridge | undefined => window.spellcheck

export function checkSpelling(model: monaco.editor.ITextModel) {
    const spellcheck = bridge()
    if (!spellcheck || model.isDisposed()) return
    if (!checked.has(model)) {
        checked.add(model)
        model.onWillDispose(() => checked.delete(model))
    }
    const words = wordsToCheck(model.getValue())
    const unknown = [...new Set(words.map((w) => w.word))].filter((w) => !verdicts.has(w))
    if (unknown.length) {
        const misspelled = new Set(spellcheck.misspelled(unknown))
        for (const word of unknown) verdicts.set(word, misspelled.has(word))
    }
    monaco.editor.setModelMarkers(
        model,
        SPELLCHECK_MARKERS,
        words
            .filter((w) => verdicts.get(w.word))
            .map((w) => ({
                severity: monaco.MarkerSeverity.Info,
                message: t('composables.spellcheck.notInDictionary', { word: w.word }),
                source: source(),
                code: w.word,
                startLineNumber: w.line,
                startColumn: w.column,
                endLineNumber: w.line,
                endColumn: w.endColumn,
            })),
    )
}

/** Checks the editor's model when shown and shortly after each edit. */
export function spellcheckEditor(editor: monaco.editor.IStandaloneCodeEditor): monaco.IDisposable {
    let timer: ReturnType<typeof setTimeout> | undefined
    const now = () => {
        clearTimeout(timer)
        const model = editor.getModel()
        if (model) checkSpelling(model)
    }
    const subscriptions = [
        editor.onDidChangeModel(now),
        editor.onDidChangeModelContent(() => {
            clearTimeout(timer)
            timer = setTimeout(now, DEBOUNCE_MS)
        }),
    ]
    now()
    return {
        dispose() {
            clearTimeout(timer)
            subscriptions.forEach((s) => s.dispose())
        },
    }
}

monaco.editor.registerCommand(ADD_WORD, (_accessor, word: string) => {
    verdicts.set(word, false)
    for (const model of monaco.editor.getModels()) {
        if (
            monaco.editor.getModelMarkers({ resource: model.uri, owner: SPELLCHECK_MARKERS }).length
        )
            checkSpelling(model)
    }
    showIfFailed(window.api.addSpellcheckWord(word))
})

// Before a Hunspell dictionary loads every word passes, so those verdicts are dropped.
if (bridge()) {
    window.api.onSpellcheckDictionaryLoaded(() => {
        verdicts.clear()
        checked.forEach(checkSpelling)
    })
}

monaco.languages.registerCodeActionProvider('markdown', {
    provideCodeActions(model, _range, context) {
        const actions = context.markers
            .filter((m) => m.source === source() && typeof m.code === 'string')
            .flatMap((marker): monaco.languages.CodeAction[] => {
                const word = marker.code as string
                const fixes = (bridge()?.suggestions(word) ?? [])
                    .slice(0, 5)
                    .map((suggestion, i) => ({
                        title: t('composables.spellcheck.changeTo', { suggestion }),
                        kind: 'quickfix',
                        diagnostics: [marker],
                        isPreferred: i === 0,
                        edit: {
                            edits: [
                                {
                                    resource: model.uri,
                                    versionId: model.getVersionId(),
                                    textEdit: { range: marker, text: suggestion },
                                },
                            ],
                        },
                    }))
                return [
                    ...fixes,
                    {
                        title: t('composables.spellcheck.addWord', { word }),
                        kind: 'quickfix',
                        diagnostics: [marker],
                        command: {
                            id: ADD_WORD,
                            title: t('composables.spellcheck.addToDictionary'),
                            arguments: [word],
                        },
                    },
                ]
            })
        return { actions, dispose() {} }
    },
})
