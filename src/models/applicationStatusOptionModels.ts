import type { StatusKind } from '../shared/applicationStatus'
import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

/**
 * One entry in the user's configured list of application statuses — a preset
 * the "Add event" popup offers. Picking one copies its fields onto a new
 * ApplicationTrackerStatus; it is never referenced by the event afterwards, so
 * editing a preset does not rewrite the history it was used in.
 */
export interface ApplicationStatusOption extends DeletableDbModel {
    status: string
    /** Basename of an SVG under src/assets/icons, no extension. Null renders
     *  the timeline's plain dot. */
    icon: string | null
    /** '#rrggbb', or null for the timeline's default accent. */
    color: string | null
    /** What the status means to the stats and ghosting. Null for none. */
    kind: StatusKind | null
    /** Position in the picker, a fractional key (shared/orderKey.ts). */
    sortOrder: string
}

/** Without a `sortOrder` the handler puts it last. */
export type NewApplicationStatusOption = Omit<
    NewDeletableDbModel<ApplicationStatusOption>,
    'sortOrder'
> & { sortOrder?: string }

/** What a reset wrote, and the ids it soft-deleted, for its undo. */
export interface StatusOptionReset {
    options: ApplicationStatusOption[]
    replaced: string[]
}
