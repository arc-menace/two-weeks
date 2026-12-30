// The browser extension's names, and Settings > "Browser extension", which lets the installed app answer it
// (sc-776, docs/extension.md).

/** The host's name in its manifest, and the extensions allowed to start it. The
 *  extension's own files repeat them (a test pins them). */
export const NATIVE_HOST_NAME = 'net.two_weeks.host'
export const FIREFOX_EXTENSION_ID = 'firefox@two-weeks.net'
/** Chrome's store copy, and an unpacked one in Chrome or Edge, which derive it from the `key` in the manifest. */
export const CHROMIUM_EXTENSION_ID = 'kmhnalhjdnhnnlpkpniibebfljnoedad'
/** The copy in Edge's store, which gives its own. */
export const EDGE_STORE_EXTENSION_ID = 'jbmhiooclijlmdgenhbgidblhplpbfji'

export const BROWSERS = ['chrome', 'edge', 'firefox'] as const
export type Browser = (typeof BROWSERS)[number]

/** Product names, the same in every language. */
export const BROWSER_NAMES: Record<Browser, string> = {
    chrome: 'Chrome',
    edge: 'Edge',
    firefox: 'Firefox',
}

export type BrowserConnections =
    /** No shipped CLI for a browser to start: a dev run, or a copy no installer placed. */
    | { kind: 'unsupported' }
    /** macOS: the browser would be sent to a disk image or a folder the app may leave. */
    | { kind: 'moveToApplications' }
    | {
          kind: 'browsers'
          connected: Record<Browser, boolean>
          /** Windows: Edge isn't connected itself, but finds Chrome's connection. */
          edgeUsesChrome: boolean
          /** Linux: a Snap or Flatpak browser can't be promised to work. */
          mayBeSandboxed: boolean
      }

export type BrowserChange = { browser: Browser; on: boolean }
