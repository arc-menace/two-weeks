import { describe, expect, it } from 'vitest'
import { dataPaths } from '../.vitepress/theme/dataPaths.data'

describe('data file paths', () => {
    it("put the database in Electron's userData folder, named after productName", () => {
        expect(dataPaths('Renamed App')).toEqual([
            { os: 'macOS', path: '~/Library/Application Support/Renamed App/two-weeks.db' },
            { os: 'Windows', path: '%APPDATA%\\Renamed App\\two-weeks.db' },
            { os: 'Linux', path: '~/.config/Renamed App/two-weeks.db' },
        ])
    })
})
