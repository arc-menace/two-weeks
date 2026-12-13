// ConfirmDialog's request, in a .ts file since typed lint can't read types from a .vue.
export type ConfirmRequest = {
    title: string
    message: string
    confirm: string
    /** The no button's label; "Cancel" when left out. */
    cancel?: string
    /** Colors the yes button as destructive. */
    danger?: boolean
}
