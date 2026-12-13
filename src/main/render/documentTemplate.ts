/**
 * A document's look (sc-316, sc-317): exactly one of a trimmed `style.typ`
 * (plain typst, rendered through the app's glue template for its kind) or a
 * full `pandoc-template.typ`. Looks come from strangers (shared templates), so
 * one gets no code of its own: no pandoc partials, and a symlink counts as
 * missing. See docs/rendering.md, "The look".
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
    STYLE_FILE,
    TEMPLATE_FILE,
    TEMPLATE_SETTINGS_FILE,
    type DocumentKind,
} from '../../shared/documents'
import { schemaFrom, type StyleSchema } from '../../shared/styleSettings'
import { entryAt, styleFile, templateFile } from '../documents/documentFolder'
import { t, type MessageParams } from '../../i18n'

export const MAX_TEMPLATE_BYTES = 256 * 1024
/** Far more than 50 declared settings take; stops a stray huge file hanging a render. */
export const MAX_TEMPLATE_SETTINGS_BYTES = 64 * 1024
// A pandoc partial (`$name()$`, `${ it:name() }`) reads another file, `../` included.
const PARTIAL = /\(\)\s*[$}]/

export const usesPartial = (template: string) => PARTIAL.test(template)

/** What can be wrong with a document's look; documentLook throws only the first three. */
export type TemplateProblem = 'both' | 'neither' | 'tooLarge' | 'includesFile' | 'folderGone'

/** Why a document's template can't be used, shown as the render's message. */
export class TemplateError extends Error {
    // The problem, not just text, so a caller can throw it as an AppError of its own
    constructor(
        readonly problem: TemplateProblem,
        readonly params?: MessageParams,
    ) {
        super(t(`errors.render.documentTemplate.${problem}`, params))
    }
}

/** The app's pandoc template that imports a `style.typ` of `kind`. */
export const glueTemplate = (glueFolder: string, kind: DocumentKind) =>
    path.join(glueFolder, `${kind}.typ`)

/** Which look file `folder` has, refusing both or neither. */
export async function documentLook(folder: string) {
    const [style, template] = await Promise.all([
        entryAt(styleFile(folder)),
        entryAt(templateFile(folder)),
    ])
    const hasStyle = !!style?.isFile()
    const hasTemplate = !!template?.isFile()
    if (hasStyle && hasTemplate) throw new TemplateError('both')
    if (!hasStyle && !hasTemplate) throw new TemplateError('neither')
    const info = hasStyle ? style! : template!
    const name: typeof STYLE_FILE | typeof TEMPLATE_FILE = hasStyle ? STYLE_FILE : TEMPLATE_FILE
    if (info.size > MAX_TEMPLATE_BYTES) throw new TemplateError('tooLarge', { name })
    return { name, file: path.join(folder, name), style: hasStyle }
}

/**
 * The checked pandoc template for the document in `folder`: its own full
 * template, or the glue for `kind` when its look is a `style.typ`.
 */
export async function documentTemplate(folder: string, kind: DocumentKind, glueFolder: string) {
    const look = await documentLook(folder)
    if (look.style) return { template: glueTemplate(glueFolder, kind), style: true }
    if (usesPartial(await readFile(look.file, 'utf8'))) throw new TemplateError('includesFile')
    return { template: look.file, style: false }
}

/**
 * The settings a full template's style declared before it was converted (sc-324),
 * from `template-settings.json` beside it: `fixed` without one. Checked like the
 * style's own, since the file may come from a stranger's package.
 */
export async function templateSettingsSchema(folder: string): Promise<StyleSchema> {
    const file = path.join(folder, TEMPLATE_SETTINGS_FILE)
    const info = await entryAt(file)
    if (!info?.isFile()) return { kind: 'fixed' }
    if (info.size > MAX_TEMPLATE_SETTINGS_BYTES)
        return { kind: 'error', message: t('main.render.documentTemplate.settingsTooLarge') }
    let raw: unknown
    try {
        raw = JSON.parse(await readFile(file, 'utf8'))
    } catch {
        return { kind: 'error', message: t('main.render.documentTemplate.settingsNotJson') }
    }
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
        return { kind: 'error', message: t('main.render.documentTemplate.settingsNotDictionary') }
    return schemaFrom(raw)
}
