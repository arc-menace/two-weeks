// NavigatorMoveDialog's request, in a .ts file since typed lint can't read types from a .vue.
import type { MoveTarget } from '../../composables/navigatorMoves'

export type MoveRequest = {
    /** The row being moved, for the heading. */
    name: string
    /** The top folder's own name, for its row. */
    topName: string
    targets: MoveTarget[]
}
