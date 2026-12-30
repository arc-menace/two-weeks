// `easter-egg`: a picture of the developer's dogs, for whoever reads the command list closely enough.
import type { Command } from '../spec'

const NOTE = 'You found the two weeks dogs, Butters and Mollie.'

export const easterEgg: Command[] = [
    {
        usage: 'easter-egg',
        summary: 'Meet the two weeks dogs',
        run: async (app) => {
            const image = await app.easterEgg()
            return { data: { note: NOTE, image }, text: `${NOTE}\n${image}`, image }
        },
    },
]
