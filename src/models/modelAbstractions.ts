export interface DbModel {
    id: string
    objectCreated: Date
    objectUpdated: Date | null
}

export interface DeletableDbModel extends DbModel {
    objectDeleted: Date | null
}

// Fields the DB manages itself (id, defaults, timestamps) — callers never supply these on create.
export type NewDbModel<T extends DbModel> = Omit<T, 'id' | 'objectCreated' | 'objectUpdated'>
export type NewDeletableDbModel<T extends DeletableDbModel> = Omit<NewDbModel<T>, 'objectDeleted'>

/** An open-text discriminator: suggests `T` but accepts any string, so a value
 *  nobody anticipated is legal rather than a compile error. No CHECK backs it. */
export type Open<T extends string> = T | (string & {})
