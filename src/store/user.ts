// The user's profile and the settings that follow them between machines. This
// machine's own settings are in the deviceSettings store.
import { defineStore } from 'pinia'
import { noUndo, type RecordUndo } from '../composables/undo'
import type { User, UserPatch } from '../models'
import { toSiteUrl } from '../shared/externalLink'
import { unmovedFields } from '../shared/sameValue'
import { USER_JSON_COLUMNS, patchedUser } from '../shared/settingsPatch'
import { reconcile } from './reconcile'
import { rowFromMain, writePatch } from './singletonWrites'

export const useUserStore = defineStore('user', {
    state: () => ({
        /** Null only until initStore() loads it, which App.vue awaits before any page mounts. */
        user: null as User | null,
        /** Profile link icons by site origin, looked up once a session; null while loading or when a site has none. */
        linkIcons: new Map<string, string | null>(),
    }),
    getters: {
        /** The loaded row; main makes it at startup, so only reading before initStore() throws. */
        loadedUser(state): User {
            if (!state.user) throw new Error('user read before initStore() loaded it')
            return state.user
        },

        /** The user's standing answer to "is a step whose date has passed done". */
        autoCompleteStatuses(): boolean {
            return this.loadedUser.autoCompleteStatuses
        },

        /** The icon of a link's site, once loadLinkIcon has found one. */
        linkIconOf(state) {
            return (url: string) => {
                const origin = toSiteUrl(url)?.origin
                return (origin && state.linkIcons.get(origin)) || null
            }
        },
    },
    actions: {
        /** Shown at once (see writePatch). No undo by default, since settings aren't undoable
         *  yet (sc-176); a caller that wants one passes `record`, and undo writes back only the
         *  patched fields that still hold this write's value, so a later edit to long notes
         *  isn't lost (sc-652). A JSON column's patch names keys, not a value to write back, so
         *  undo leaves those columns out. A function patch is built from the row as shown, in-flight
         *  writes included. */
        async updateUser(
            patch: UserPatch | ((user: User) => UserPatch),
            record: RecordUndo = noUndo,
            replay?: true,
        ): Promise<User> {
            const row = this.loadedUser
            const fields = typeof patch === 'function' ? patch(row) : patch
            // An undo whose every field was changed since has nothing left to write.
            if (!Object.keys(fields).length) return row
            const undoable = Object.keys(fields).filter(
                (key) => !(USER_JSON_COLUMNS as readonly string[]).includes(key),
            )
            const old = pick(row, undoable)
            const saved = await writePatch(
                this,
                row,
                fields,
                patchedUser,
                (next) => window.api.updateUser(next, replay),
                (next) => {
                    this.user = next
                },
            )
            // What main stored, not the patch, so a field it normalized still counts as unmoved.
            const wrote = pick(saved, undoable)
            const write = (from: UserPatch, to: UserPatch) => async () => {
                await this.updateUser((row) => unmovedFields(row, from, to), noUndo, true)
                return true
            }
            record({ undo: write(wrote, old), redo: write(old, wrote) })
            return saved
        },

        /** Asks main for a link's site icon, once per site a session; a miss or failure keeps the link icon. */
        async loadLinkIcon(url: string) {
            const origin = toSiteUrl(url)?.origin
            if (!origin || this.linkIcons.has(origin)) return
            this.linkIcons.set(origin, null)
            try {
                this.linkIcons.set(origin, (await window.api.getLinkIcon(origin)) ?? null)
            } catch {
                // An unreachable site is an ordinary outcome; the link icon stays.
            }
        },

        /** A row read from main, under the writes still in flight. */
        takeUser(user: User) {
            const next = rowFromMain(this, user, patchedUser)
            this.user = this.user ? reconcile(this.user, next) : next
        },
    },
})

function pick(row: User, keys: string[]): UserPatch {
    return Object.fromEntries(keys.map((key) => [key, row[key as keyof User]]))
}
