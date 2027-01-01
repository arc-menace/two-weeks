// Records what happens in a part of the window as an mp4, with a pointer drawn in, since neither a
// screenshot nor the screencast holds the real one. Needs ffmpeg on PATH.
import type { Locator, Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const POINTER = `<svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 2.5v17l4.6-4.3 2.9 6.6 2.9-1.3-2.9-6.4h6.3z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`

type Point = { x: number; y: number }
type Area = Point & { width: number; height: number }

export class Recorder {
    private at: Point = { x: 0, y: 0 }

    constructor(
        private readonly page: Page,
        private readonly scale: number,
    ) {}

    /** Everything `act` does, saved to `file`. The last frame holds for a moment before it loops. */
    async record(file: string, area: Area, act: () => Promise<void>) {
        const { page, scale } = this
        const folder = mkdtempSync(path.join(os.tmpdir(), 'guide-clip-'))
        const cdp = await page.context().newCDPSession(page)
        const frames: { image: string; at: number }[] = []
        cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
            const image = path.join(folder, `${frames.length}.png`)
            writeFileSync(image, Buffer.from(data, 'base64'))
            frames.push({ image, at: metadata.timestamp ?? 0 })
            void cdp.send('Page.screencastFrameAck', { sessionId })
        })
        try {
            await this.show(area.x + area.width * 0.6, area.y + area.height * 0.7)
            await cdp.send('Page.startScreencast', { format: 'png' })
            await page.waitForTimeout(600)
            await act()
            await page.waitForTimeout(400)
            await cdp.send('Page.stopScreencast')

            const list = frames
                .map(({ image, at }, i) => {
                    const next = frames[i + 1]?.at ?? at + 1.8
                    return `file '${image}'\nduration ${(next - at).toFixed(3)}`
                })
                .join('\n')
            // ffmpeg ignores the last duration unless a file follows it
            writeFileSync(
                path.join(folder, 'list.txt'),
                `${list}\nfile '${frames.at(-1)!.image}'\n`,
            )
            const crop = [area.width, area.height, area.x, area.y].map((n) => n * scale).join(':')
            execFileSync('ffmpeg', [
                ...['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0'],
                ...['-i', path.join(folder, 'list.txt')],
                // 4:2:0 is what every browser plays
                ...['-vf', `crop=${crop},fps=25,scale=1280:-2:flags=lanczos,format=yuv420p`],
                ...['-c:v', 'libx264', '-preset', 'veryslow', '-crf', '31', '-tune', 'animation'],
                ...['-movflags', '+faststart', '-an', file],
            ])
        } finally {
            // A frame that came after would have nowhere to go
            await cdp.detach()
            rmSync(folder, { recursive: true, force: true })
        }
    }

    /** Shown again before each move, to stay above a dialog opened since. */
    private async show(x: number, y: number) {
        this.at = { x, y }
        await this.page.evaluate(
            ({ svg, x, y }) => {
                type El = {
                    id: string
                    popover: string
                    innerHTML: string
                    style: { cssText: string }
                    hidePopover(): void
                    showPopover(): void
                }
                const { document } = globalThis as unknown as {
                    document: {
                        getElementById(id: string): El | null
                        createElement(tag: string): El
                        body: { append(el: El): void }
                    }
                }
                let el = document.getElementById('clip-pointer')
                if (!el) {
                    el = document.createElement('div')
                    el.id = 'clip-pointer'
                    el.popover = 'manual'
                    el.innerHTML = svg
                    document.body.append(el)
                } else el.hidePopover()
                el.style.cssText = `position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;left:${x - 5}px;top:${y - 2}px`
                el.showPopover()
            },
            { svg: POINTER, x, y },
        )
    }

    async moveTo(target: Locator | Point) {
        let to = target as Point
        if (!('x' in target)) {
            const box = await target.boundingBox()
            if (!box) throw new Error(`Not on the page: ${String(target)}`)
            to = { x: box.x + Math.min(box.width / 2, 120), y: box.y + box.height / 2 }
        }
        const from = this.at
        const steps = 18
        for (let i = 1; i <= steps; i++) {
            const eased = 0.5 - Math.cos((Math.PI * i) / steps) / 2
            const x = from.x + (to.x - from.x) * eased
            const y = from.y + (to.y - from.y) * eased
            await this.show(x, y)
            await this.page.mouse.move(x, y)
            await this.page.waitForTimeout(16)
        }
    }

    async click(target: Locator) {
        await this.moveTo(target)
        await this.page.waitForTimeout(150)
        await this.page.mouse.down()
        await this.page.mouse.up()
        await this.page.waitForTimeout(350)
    }
}
