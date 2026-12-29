// Styles the workbook SheetJS wrote (sc-67): its free build writes no fills, frozen rows, conditional formats or
// dropdowns, so they are put into the file's XML here rather than through a second spreadsheet library.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { DEFAULT_STATUS_COLOR, iconColorOn } from '../../shared/applicationStatus'

export type StatusColor = { text: string; color: string }

export type SheetStyle = {
    /** The status column's letter and what its cells can hold. */
    status?: { column: string; colors: StatusColor[]; optionCount: number }
}

/** The sheet the status dropdown reads its options from, one per row in column A. */
export const STATUS_SHEET = 'Statuses'

/** Rows the colors and dropdown reach, so ones added by hand get them too. */
const STYLED_ROWS = 5000

/** Excel takes no longer text in a formula. */
const MAX_FORMULA_TEXT = 255

const xmlText = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const argb = (hex: string) => `FF${hex.slice(1).toUpperCase()}`

/** Throws when SheetJS no longer writes `find`, so an upgrade can't drop the styling silently. */
function patch(xml: string, find: RegExp, replace: (...match: string[]) => string) {
    if (!find.test(xml)) throw new Error(`the workbook has no ${find}`)
    return xml.replace(find, replace)
}

/** Adds one entry to a counted list; `index` is what cells refer to it by. */
function append(xml: string, list: string, entry: string) {
    let index = 0
    const next = patch(
        xml,
        new RegExp(`<${list} count="(\\d+)">(.*?)</${list}>`, 's'),
        (_all, count, entries) => {
            index = Number(count)
            return `<${list} count="${index + 1}">${entries}${entry}</${list}>`
        },
    )
    return { xml: next, index }
}

const colorFormat = ({ color }: StatusColor) =>
    `<dxf><font><color rgb="${argb(iconColorOn(color)!)}"/></font>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="${argb(color)}"/><bgColor rgb="${argb(color)}"/></patternFill></fill></dxf>`

/** Rules rather than cell fills, so the color follows a status picked in the spreadsheet. */
function statusRules({ column, colors, optionCount }: NonNullable<SheetStyle['status']>) {
    const range = `${column}2:${column}${STYLED_ROWS + 1}`
    const rules = colors.map(
        ({ text }, i) =>
            `<cfRule type="cellIs" dxfId="${i}" priority="${i + 1}" operator="equal">` +
            `<formula>${xmlText(`"${text.replace(/"/g, '""')}"`)}</formula></cfRule>`,
    )
    const formats = rules.length
        ? `<conditionalFormatting sqref="${range}">${rules.join('')}</conditionalFormatting>`
        : ''
    // No error on other text: the import takes any status.
    const dropdown = optionCount
        ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${range}">` +
          `<formula1>${STATUS_SHEET}!$A$1:$A$${optionCount}</formula1></dataValidation></dataValidations>`
        : ''
    return formats + dropdown
}

/** `styles` go with the workbook's first sheets, in order. Only one may have a status column. */
export function styleWorkbook(bytes: Uint8Array, styles: SheetStyle[]): Uint8Array {
    const files = unzipSync(bytes)
    const edit = (name: string, change: (xml: string) => string) => {
        const file = files[name]
        if (!file) throw new Error(`the workbook has no ${name}`)
        files[name] = strToU8(change(strFromU8(file)))
    }

    const colors = (styles.find((s) => s.status)?.status?.colors ?? []).filter(
        (c) =>
            c.text.length <= MAX_FORMULA_TEXT &&
            // Not allowed in XML; one would make Excel call the file damaged.
            !/\p{Cc}/u.test(c.text) &&
            iconColorOn(c.color) !== null,
    )

    let headerStyle = 0
    edit('xl/styles.xml', (xml) => {
        const font = append(
            xml,
            'fonts',
            '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>',
        )
        const fill = append(
            font.xml,
            'fills',
            `<fill><patternFill patternType="solid"><fgColor rgb="${argb(DEFAULT_STATUS_COLOR)}"/><bgColor indexed="64"/></patternFill></fill>`,
        )
        const format = append(
            fill.xml,
            'cellXfs',
            `<xf numFmtId="0" fontId="${font.index}" fillId="${fill.index}" borderId="0" xfId="0" applyFont="1" applyFill="1"/>`,
        )
        headerStyle = format.index
        return patch(
            format.xml,
            /<dxfs count="0"\/>/,
            () => `<dxfs count="${colors.length}">${colors.map(colorFormat).join('')}</dxfs>`,
        )
    })

    styles.forEach((style, i) =>
        edit(`xl/worksheets/sheet${i + 1}.xml`, (xml) => {
            let next = patch(
                xml,
                /<sheetView workbookViewId="0"\/>/,
                () =>
                    '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>',
            )
            next = patch(next, /<row r="1".*?<\/row>/s, (row) =>
                row.replace(/<c r="/g, `<c s="${headerStyle}" r="`),
            )
            if (!style.status) return next
            const rules = statusRules({ ...style.status, colors })
            // The schema wants them right after the filter.
            return patch(next, /<autoFilter [^>]*\/>/, (filter) => filter + rules)
        }),
    )
    return zipSync(files)
}
