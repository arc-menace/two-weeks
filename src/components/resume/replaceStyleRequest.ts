// ReplaceStyleDialog's request and answer, in a .ts file since typed lint can't read types from a .vue.
import type { DocumentKind } from '../../shared/documents'

export type ReplaceStyleRequest = { path: string; kind: DocumentKind; styleName: string }
export type ReplaceStyleAnswer = { source: string; clear: boolean }
