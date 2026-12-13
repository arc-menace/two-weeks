// A few seconds of confetti on a canvas. Hand-rolled rather than a package: it
// is one celebration, drawn once. Callers skip it under reduced motion.

const COLORS = [
    '#f43f5e',
    '#f59e0b',
    '#10b981',
    '#3b82f6',
    '#8b5cf6',
    '#ec4899',
    '#facc15',
    '#06b6d4',
]
// Corner cannons fire in waves so the burst keeps going instead of one puff
const WAVES = [0, 350, 700, 1100]
const PER_WAVE = 153
// A shower from the top fills the middle the cannons don't reach
const RAIN_COUNT = 383
const RAIN_SPAN_MS = 2200
const DURATION_MS = 4500
// Caps fall speed so pieces flutter down rather than drop
const TERMINAL_VY = 4.5

type Piece = {
    delay: number
    x: number
    y: number
    vx: number
    vy: number
    size: number
    spin: number
    angle: number
    wobble: number
    color: string
}

/** Fires waves of bursts from the lower corners plus a shower from the top. Returns a stop function. */
export function launchConfetti(canvas: HTMLCanvasElement): () => void {
    const ctx = canvas.getContext('2d')
    if (!ctx) return () => {}
    const ratio = window.devicePixelRatio || 1
    const width = window.innerWidth
    const height = window.innerHeight
    canvas.width = width * ratio
    canvas.height = height * ratio
    ctx.scale(ratio, ratio)

    const color = () => COLORS[Math.floor(Math.random() * COLORS.length)]
    const pieces: Piece[] = []
    for (const delay of WAVES) {
        for (let i = 0; i < PER_WAVE; i++) {
            const left = i % 2 === 0
            const angle = (left ? -60 : -120) * (Math.PI / 180) + (Math.random() - 0.5) * 0.9
            const speed = 10 + Math.random() * 12
            pieces.push({
                delay: delay + Math.random() * 120,
                x: left ? 0 : width,
                y: height,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: 5 + Math.random() * 7,
                spin: (Math.random() - 0.5) * 0.35,
                angle: Math.random() * Math.PI,
                wobble: Math.random() * Math.PI * 2,
                color: color(),
            })
        }
    }
    for (let i = 0; i < RAIN_COUNT; i++) {
        pieces.push({
            delay: Math.random() * RAIN_SPAN_MS,
            x: Math.random() * width,
            y: -20 - Math.random() * 40,
            vx: (Math.random() - 0.5) * 2,
            vy: 1 + Math.random() * 3,
            size: 5 + Math.random() * 7,
            spin: (Math.random() - 0.5) * 0.35,
            angle: Math.random() * Math.PI,
            wobble: Math.random() * Math.PI * 2,
            color: color(),
        })
    }

    let frame = 0
    const start = performance.now()
    const draw = (time: number) => {
        const elapsed = time - start
        ctx.clearRect(0, 0, width, height)
        ctx.globalAlpha = Math.max(
            0,
            1 - Math.max(0, elapsed - DURATION_MS * 0.7) / (DURATION_MS * 0.3),
        )
        for (const p of pieces) {
            if (elapsed < p.delay || p.y > height + 40) continue
            p.vy = Math.min(p.vy + 0.25, TERMINAL_VY)
            p.vx *= 0.985
            p.wobble += 0.1
            p.x += p.vx + Math.sin(p.wobble) * 0.6
            p.y += p.vy
            p.angle += p.spin
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.rotate(p.angle)
            ctx.fillStyle = p.color
            // Squashing the width with the wobble reads as the piece turning over
            ctx.fillRect(-p.size / 2, -p.size / 4, p.size * Math.cos(p.wobble), p.size / 2)
            ctx.restore()
        }
        if (elapsed < DURATION_MS) frame = requestAnimationFrame(draw)
        else ctx.clearRect(0, 0, width, height)
    }
    frame = requestAnimationFrame(draw)
    return () => {
        cancelAnimationFrame(frame)
        ctx.clearRect(0, 0, width, height)
    }
}
