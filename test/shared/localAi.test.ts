// Which local model server urls are allowed (sc-121): only this machine, so the local
// provider can't become a way to send the user's journal to another host.
import { describe, expect, it } from 'vitest'
import { isLoopbackUrl, localAiBase } from '../../src/shared/localAi'

describe('only a server on this machine is allowed', () => {
    it.each([
        'http://localhost:11434',
        'http://127.0.0.1:1234/v1',
        'http://127.1:8080',
        'https://localhost',
        'http://[::1]:11434',
    ])('allows %s', (url) => {
        expect(isLoopbackUrl(url)).toBe(true)
    })

    it.each([
        ['another machine', 'http://192.168.1.20:11434'],
        ['a public host', 'https://api.example.com'],
        ['a name that only starts like localhost', 'http://localhost.example.com'],
        ['the unspecified address', 'http://0.0.0.0:11434'],
        ['a decimal IP that is not loopback', 'http://3232235777'],
        ['credentials in the url', 'http://user:pass@localhost:11434'],
        ['another scheme', 'file:///etc/passwd'],
        ['text that is not a url', 'localhost:11434'],
    ])('refuses %s', (_name, url) => {
        expect(isLoopbackUrl(url)).toBe(false)
    })
})

describe('the address is read the same with or without /v1', () => {
    it.each([
        ['http://localhost:1234', 'http://localhost:1234'],
        ['http://localhost:1234/', 'http://localhost:1234'],
        ['http://localhost:1234/v1', 'http://localhost:1234'],
        ['http://localhost:1234/v1/', 'http://localhost:1234'],
        ['http://localhost:1234/?x=1#y', 'http://localhost:1234'],
    ])('reads %s as %s', (url, base) => {
        expect(localAiBase(url)).toBe(base)
    })
})
