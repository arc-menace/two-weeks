/** Set by scripts/build-cli.ts in the executable that ships with the app; undeclared when run from source. */
declare const __SHIPPED_CLI_VERSION__: string | undefined

/** The shipped CLI's version, or null for a source checkout. Shipped targets the install, source the dev app. */
export const SHIPPED_VERSION =
    typeof __SHIPPED_CLI_VERSION__ === 'string' ? __SHIPPED_CLI_VERSION__ : null
