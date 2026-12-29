// A drawn signature's strokes (sc-792): the crop around them and what a pointer's pressure means.
import { describe, expect, it, vi } from 'vitest'
import { drawStrokes, inkBounds, inkPressure } from '../../../src/composables/signaturePad'

const at = (x: number, y: number) => ({ x, y, pressure: 0.5 })

function brush() {
    const calls: string[] = []
    const log =
        (name: string) =>
        (...args: number[]) =>
            void calls.push(`${name} ${args.join(',')}`)
    return {
        calls,
        beginPath: vi.fn(),
        stroke: vi.fn(),
        moveTo: log('move'),
        lineTo: log('line'),
        quadraticCurveTo: log('curve'),
        lineWidth: 0,
        lineCap: 'butt' as const,
        lineJoin: 'miter' as const,
        strokeStyle: '',
    }
}

describe('inkBounds', () => {
    it('covers every stroke with room for the line itself', () => {
        const box = inkBounds([[at(20, 30), at(50, 10)], [at(80, 60)]])!

        expect(box.left).toBeLessThan(20)
        expect(box.top).toBeLessThan(10)
        expect(box.left + box.width).toBeGreaterThan(80)
        expect(box.top + box.height).toBeGreaterThan(60)
    })

    it('is null with nothing drawn', () => {
        expect(inkBounds([])).toBeNull()
    })
})

describe('drawStrokes', () => {
    it('joins a stroke from its first point to its last without a gap', () => {
        const pen = brush()
        drawStrokes(pen, [[at(0, 0), at(10, 0), at(10, 10)]])
        expect(pen.calls).toEqual([
            'move 0,0',
            'curve 0,0,5,0',
            'move 5,0',
            'curve 10,0,10,5',
            'move 10,5',
            'curve 10,10,10,10',
        ])
    })

    it('draws a tap as a dot', () => {
        const pen = brush()
        drawStrokes(pen, [[at(4, 5)]])
        expect(pen.calls).toEqual(['move 4,5', 'line 4,5'])
        expect(pen.stroke).toHaveBeenCalledOnce()
    })
})

describe('inkPressure', () => {
    it('is the pen’s own, and even for anything else', () => {
        expect(inkPressure({ pointerType: 'pen', pressure: 0.8 })).toBe(0.8)
        expect(inkPressure({ pointerType: 'pen', pressure: 0 })).toBe(0.5)
        expect(inkPressure({ pointerType: 'touch', pressure: 1 })).toBe(0.5)
    })
})
