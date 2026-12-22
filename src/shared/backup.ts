/** A backup picked for a restore, unpacked and checked in main under `token`. */
export type OpenedBackup = {
    token: string
    createdAt: Date
    /** One of the automatic copies made before an update, which holds no images or other files. */
    databaseOnly: boolean
}
