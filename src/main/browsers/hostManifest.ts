// How a browser finds the program its extension talks to: a manifest file naming it, in the browser's own folder
// or, on Windows, wherever a registry key says. Shared with scripts/register-native-host.ts. See docs/extension.md.
import path from 'node:path'
import {
    CHROMIUM_EXTENSION_ID,
    EDGE_STORE_EXTENSION_ID,
    FIREFOX_EXTENSION_ID,
    NATIVE_HOST_NAME,
    type Browser,
} from '../../shared/browserExtension'

type Place = {
    /** Under HKCU\Software. */
    registry: string
    /** Under the home folder. */
    mac: string
    linux: string
}

const PLACES: Record<Browser, Place> = {
    chrome: {
        registry: 'Google\\Chrome',
        mac: 'Library/Application Support/Google/Chrome/NativeMessagingHosts',
        linux: '.config/google-chrome/NativeMessagingHosts',
    },
    edge: {
        registry: 'Microsoft\\Edge',
        mac: 'Library/Application Support/Microsoft Edge/NativeMessagingHosts',
        linux: '.config/microsoft-edge/NativeMessagingHosts',
    },
    firefox: {
        registry: 'Mozilla',
        mac: 'Library/Application Support/Mozilla/NativeMessagingHosts',
        linux: '.mozilla/native-messaging-hosts',
    },
}

export const registryKey = (browser: Browser, root = 'HKCU\\Software') =>
    `${root}\\${PLACES[browser].registry}\\NativeMessagingHosts\\${NATIVE_HOST_NAME}`

/** Where the browser looks on macOS and Linux. */
export const manifestInHome = (browser: Browser, home: string, platform: NodeJS.Platform) =>
    path.join(
        home,
        platform === 'darwin' ? PLACES[browser].mac : PLACES[browser].linux,
        `${NATIVE_HOST_NAME}.json`,
    )

/** The manifest that lets the extension in `browser` start `program`. */
export function hostManifest(browser: Browser, program: string): string {
    const allowed =
        browser === 'firefox'
            ? { allowed_extensions: [FIREFOX_EXTENSION_ID] }
            : // The same ids for both, since Edge may read Chrome's
              {
                  allowed_origins: [CHROMIUM_EXTENSION_ID, EDGE_STORE_EXTENSION_ID].map(
                      (id) => `chrome-extension://${id}/`,
                  ),
              }
    const manifest = {
        name: NATIVE_HOST_NAME,
        description: 'two weeks: saves job listings from the browser',
        path: program,
        type: 'stdio',
        ...allowed,
    }
    return JSON.stringify(manifest, null, 4) + '\n'
}

/** Arguments for reg.exe. It prints paths in the console's code page, so one with letters outside it can't be read
 *  back, but `find` can search for it. Not with `/ve`, which makes reg.exe ignore the search and always succeed. */
export const regArgs = {
    exists: (key: string) => ['query', key],
    find: (key: string, file: string) => ['query', key, '/d', '/e', '/f', file],
    show: (key: string) => ['query', key, '/ve'],
    set: (key: string, file: string) => ['add', key, '/ve', '/t', 'REG_SZ', '/d', file, '/f'],
    remove: (key: string) => ['delete', key, '/f'],
}

/** Whether what `find` printed includes the key's default value, which is all a browser reads. It finds named
 *  values too, and Windows translates "(Default)", so the line is the one `show` prints. */
export function foundDefault(found: string, shown: string): boolean {
    // A value's line is indented; the key's own, which both print, isn't
    const values = (output: string) => output.split(/\r?\n/).filter((line) => /^\s+\S/.test(line))
    const [line] = values(shown)
    return line !== undefined && values(found).includes(line)
}
