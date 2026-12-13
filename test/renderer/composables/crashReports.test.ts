import { createApp } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reportRendererErrors } from '../../../src/composables/crashReports'
import { fakeApi, type FakeApi } from '../helpers/api'

let api: FakeApi

beforeEach(() => {
    api = fakeApi()
    api.captureRendererError.mockResolvedValue(undefined)
})

describe('reportRendererErrors', () => {
    it("hands Vue's errors to main, still logging them", () => {
        const app = createApp({})
        reportRendererErrors(app)
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        app.config.errorHandler?.(new TypeError('bad'), null, 'render function')
        expect(error).toHaveBeenCalled()
        expect(api.captureRendererError).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'TypeError', message: 'bad' }),
            'renderer-vue',
        )
        error.mockRestore()
    })

    it('hands unhandled rejections to main', () => {
        reportRendererErrors(createApp({}))
        const event = new Event('unhandledrejection') as PromiseRejectionEvent
        Object.assign(event, { reason: new Error('lost') })
        window.dispatchEvent(event)
        expect(api.captureRendererError).toHaveBeenCalledWith(
            expect.objectContaining({ message: 'lost' }),
            'renderer-rejection',
        )
    })

    it('swallows a report that fails, so it raises nothing new', async () => {
        api.captureRendererError.mockRejectedValue(new Error('main is gone'))
        const app = createApp({})
        reportRendererErrors(app)
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        app.config.errorHandler?.(new Error('bad'), null, '')
        await Promise.resolve()
        error.mockRestore()
    })
})
