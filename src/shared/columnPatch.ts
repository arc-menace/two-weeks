declare const columnPatch: unique symbol

/**
 * A JSON settings column's per-key patch, made only by its builder (sc-733). Each patch has only
 * optional fields, so without the brand TypeScript takes the whole stored column in its place,
 * and sending that back overwrites a write made elsewhere meanwhile (sc-729).
 */
export type ColumnPatch<T> = T & { readonly [columnPatch]: true }

/** For a patch's builder and tests only; lint refuses it elsewhere. Main's param check casts to the brand instead. */
export const asColumnPatch = <T>(patch: T) => patch as ColumnPatch<T>
