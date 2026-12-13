// The import dialog's choices (sc-68): which field each column fills, what each
// status value becomes, and which rows import by default.
import type {
    ImportFieldKey,
    ImportMapping,
    ImportPreviewRow,
    ImportStatusChoice,
    ImportStatusValue,
} from '../shared/applicationImport'

/** The field `column` fills, or '' for none. */
export function fieldOfColumn(mapping: ImportMapping, column: number): ImportFieldKey | '' {
    const entry = Object.entries(mapping).find(([, c]) => c === column)
    return (entry?.[0] as ImportFieldKey | undefined) ?? ''
}

/** Points `field` at `column`, taking it off any other column and clearing what `column` filled. */
export function assignColumn(
    mapping: ImportMapping,
    column: number,
    field: ImportFieldKey | '',
): ImportMapping {
    const next: ImportMapping = {}
    for (const [key, c] of Object.entries(mapping) as [ImportFieldKey, number][]) {
        if (c !== column && key !== field) next[key] = c
    }
    if (field) next[field] = column
    return next
}

/** A choice as a select value: 'create', 'ignore' or 'option:<id>'. */
export function statusChoiceValue(
    choice: ImportStatusChoice | undefined,
    value: ImportStatusValue,
): string {
    const chosen =
        choice ??
        (value.matchId
            ? { action: 'option' as const, optionId: value.matchId }
            : { action: 'create' as const })
    return chosen.action === 'option' ? `option:${chosen.optionId}` : chosen.action
}

export function statusChoiceOf(selectValue: string): ImportStatusChoice {
    if (selectValue.startsWith('option:'))
        return { action: 'option', optionId: selectValue.slice('option:'.length) }
    return selectValue === 'ignore' ? { action: 'ignore' } : { action: 'create' }
}

/** Errors never import; duplicates start skipped. */
export function defaultIncluded(rows: readonly ImportPreviewRow[]): Set<number> {
    return new Set(rows.filter((r) => !r.errors.length && !r.duplicate).map((r) => r.row))
}
