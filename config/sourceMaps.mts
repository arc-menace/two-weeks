/**
 * On only in the release workflow, which uploads the maps to Sentry (docs/telemetry.md, "Source maps").
 * `hidden` leaves out the comment naming the map, since the packaged app doesn't have it.
 */
export const SOURCE_MAPS = process.env.TWOWEEKS_SOURCE_MAPS === '1' ? 'hidden' : false
