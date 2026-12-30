// Settings > "Command line": how `two-weeks` gets on PATH, and its short name (sc-235, docs/cli.md).

export const CLI_COMMAND = 'two-weeks'
export const DEFAULT_SHORT_NAME = 'tw'

export type CommandLineState =
    /** Nothing to put on PATH: a dev run, or a copy no installer placed. */
    | { kind: 'unsupported' }
    /** macOS: the link would point at a disk image or a folder the app may leave. */
    | { kind: 'moveToApplications' }
    /** Linux: the deb or rpm owns the commands. */
    | { kind: 'package'; shortName: string | null }
    | {
          kind: 'switch'
          on: boolean
          /** The wanted short name; null for none. */
          shortName: string | null
          /** The other program that already has the short name, which was left alone. */
          shortNameTakenBy: string | null
          /** Whether the short name runs two-weeks. False when it was taken, even once it is free again. */
          shortNameLinked: boolean
          /** Changing it asks for an administrator's password (macOS). */
          needsAdmin: boolean
      }

export type CommandLineChange = { on: boolean; shortName: string | null }

/** Lowercase, and nothing a shell or a file name would read as more than a word. */
export const isShortName = (name: string) =>
    /^[a-z][a-z0-9_-]{0,31}$/.test(name) && name !== CLI_COMMAND
