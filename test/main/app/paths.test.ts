// The window's icon, by platform and by the build that is running.
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const app = vi.hoisted(() => ({
    isPackaged: true,
    version: '1.0.0',
    getVersion: () => app.version,
    getAppPath: () => 'repo',
}))
vi.mock('electron', () => ({ app }))

import { windowIcon } from '../../../src/main/app/paths'

const real = { platform: process.platform, resourcesPath: process.resourcesPath }

function on(platform: NodeJS.Platform, packaged: boolean, version: string) {
    Object.defineProperty(process, 'platform', { value: platform })
    app.isPackaged = packaged
    app.version = version
}

beforeEach(() => {
    Object.defineProperty(process, 'resourcesPath', { value: 'resources', configurable: true })
})

afterEach(() => {
    Object.defineProperty(process, 'platform', { value: real.platform })
    Object.defineProperty(process, 'resourcesPath', { value: real.resourcesPath })
})

describe('windowIcon', () => {
    // covers APP-19
    it('is the shipped .png of the running version on Linux', () => {
        on('linux', true, '1.0.0')
        expect(windowIcon()).toBe(path.join('resources', 'icon.png'))
        on('linux', true, '1.1.0-beta.1')
        expect(windowIcon()).toBe(path.join('resources', 'icon-beta.png'))
    })

    // covers APP-19
    it('is the dev icon from the repo in dev, whatever the version', () => {
        on('linux', false, '1.0.0')
        expect(windowIcon()).toBe(path.join('repo', 'assets', 'app-icon', 'icon-dev.png'))
        on('win32', false, '1.1.0-beta.1')
        expect(windowIcon()).toBe(path.join('repo', 'assets', 'app-icon', 'icon-dev.ico'))
    })

    it('is left to the app bundle or exe everywhere else', () => {
        on('win32', true, '1.1.0-beta.1')
        expect(windowIcon()).toBeUndefined()
        on('darwin', true, '1.1.0-beta.1')
        expect(windowIcon()).toBeUndefined()
        on('darwin', false, '1.0.0')
        expect(windowIcon()).toBeUndefined()
    })
})
