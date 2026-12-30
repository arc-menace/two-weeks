// The strokes of a drawn signature (sc-792) and turning them into a PNG. Kept as points
// rather than read back off the pad's canvas, so the image is sharp in print and cropped to the ink.

export type InkPoint = { x: number; y: number; pressure: number }
export type InkStroke = InkPoint[]

/** The pad's own units, whatever size it shows at. */
export const PAD = { width: 600, height: 200 } as const

/** Ink rather than the theme's text color: it is printed on white paper. */
const INK = '#111111'
const LINE_WIDTH = 3
/** The image's pixels per pad unit: about 600 dpi at the largest signature size. */
const IMAGE_SCALE = 4
/** The PDF scales a signature to a set height, so one cropped flatter than this would print huge. */
const MIN_HEIGHT = PAD.height * 0.75

/** Only a pen reports real pressure; a mouse says 0.5 and a finger's varies by device. */
export const inkPressure = (event: Pick<PointerEvent, 'pointerType' | 'pressure'>) =>
    event.pointerType === 'pen' && event.pressure > 0 ? event.pressure : 0.5

const widthAt = (pressure: number) => LINE_WIDTH * (0.5 + pressure)

type Brush = Pick<
    CanvasRenderingContext2D,
    | 'beginPath'
    | 'moveTo'
    | 'lineTo'
    | 'quadraticCurveTo'
    | 'stroke'
    | 'lineWidth'
    | 'lineCap'
    | 'lineJoin'
    | 'strokeStyle'
>

const middle = (a: InkPoint, b: InkPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** Curves through the midpoints, so quick strokes don't show the corners between pointer events. */
export function drawStrokes(brush: Brush, strokes: readonly InkStroke[]) {
    brush.strokeStyle = INK
    brush.lineCap = 'round'
    brush.lineJoin = 'round'
    for (const stroke of strokes) {
        stroke.forEach((point, i) => {
            const before = stroke[i - 1]
            const next = stroke[i + 1]
            const from = before ? middle(before, point) : point
            const to = next ? middle(point, next) : point
            brush.beginPath()
            brush.lineWidth = widthAt(point.pressure)
            brush.moveTo(from.x, from.y)
            // A tap is one point; a zero-length line with round caps draws its dot.
            if (stroke.length === 1) brush.lineTo(to.x, to.y)
            else brush.quadraticCurveTo(point.x, point.y, to.x, to.y)
            brush.stroke()
        })
    }
}

/** The box around the ink, line width included, and even space over and under a short one; null with none. */
export function inkBounds(strokes: readonly InkStroke[]) {
    const points = strokes.flat()
    if (!points.length) return null
    const edge = widthAt(1)
    const left = Math.min(...points.map((p) => p.x)) - edge
    const top = Math.min(...points.map((p) => p.y)) - edge
    const height = Math.max(...points.map((p) => p.y)) + edge - top
    const spare = Math.max(0, MIN_HEIGHT - height)
    return {
        left,
        top: top - spare / 2,
        width: Math.max(...points.map((p) => p.x)) + edge - left,
        height: height + spare,
    }
}

/** The strokes as a PNG with a clear background, cropped to the ink; null with nothing drawn. */
export async function signaturePng(strokes: readonly InkStroke[]): Promise<Uint8Array | null> {
    const box = inkBounds(strokes)
    if (!box) return null
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(box.width * IMAGE_SCALE)
    canvas.height = Math.ceil(box.height * IMAGE_SCALE)
    const context = canvas.getContext('2d')
    if (!context) return null
    context.scale(IMAGE_SCALE, IMAGE_SCALE)
    context.translate(-box.left, -box.top)
    drawStrokes(context, strokes)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    return blob && new Uint8Array(await blob.arrayBuffer())
}
