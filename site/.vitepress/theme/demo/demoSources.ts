// Kept apart from lookup.ts so the page can name the sources without loading the lookup itself.

/** The sources the demo asks, in the order they are shown. */
export const DEMO_SOURCES = ['wikidata', 'jobs', 'dns', 'sec', 'gleif'] as const
export type DemoSource = (typeof DEMO_SOURCES)[number]
