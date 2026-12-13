/** A square icon button on a pane's toolbar row, without its colors, for one that draws a pressed state. */
export const TOOL_BUTTON_SHAPE =
    'flex h-6 w-6 flex-none cursor-pointer items-center justify-center rounded-md border-0 transition-colors disabled:cursor-default disabled:opacity-50'

export const TOOL_BUTTON = `${TOOL_BUTTON_SHAPE} text-ink-soft hover:text-ink hover:bg-paper bg-transparent`

export const TOOL_BUTTON_PRESSED = `${TOOL_BUTTON_SHAPE} bg-paper text-ink`
