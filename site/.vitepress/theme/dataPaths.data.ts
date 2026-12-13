import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineLoader } from 'vitepress'

export interface DataPath {
    os: string
    path: string
}

export declare const data: DataPath[]

const ROOT_PACKAGE = fileURLToPath(new URL('../../../package.json', import.meta.url))
// The database file's name; matches dbFile() in src/main/app/paths.ts.
const DB_FILE = 'two-weeks.db'

// Electron names the userData folder after the root package.json's productName.
export default defineLoader({
    watch: [ROOT_PACKAGE],
    load(): DataPath[] {
        const { productName } = JSON.parse(readFileSync(ROOT_PACKAGE, 'utf8')) as {
            productName: string
        }
        return dataPaths(productName)
    },
})

export function dataPaths(productName: string): DataPath[] {
    return [
        { os: 'macOS', path: `~/Library/Application Support/${productName}/${DB_FILE}` },
        { os: 'Windows', path: `%APPDATA%\\${productName}\\${DB_FILE}` },
        { os: 'Linux', path: `~/.config/${productName}/${DB_FILE}` },
    ]
}
