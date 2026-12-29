// The shipped CLI's build. Injecting into a real Node is too slow and big for a unit test; the release
// workflow runs the packaged executable instead (docs/cli.md).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundleCli, stripPeSignature } from '../../../scripts/build-cli'

const ROOT = path.resolve(__dirname, '../../..')

describe('bundleCli', () => {
    it('runs as one CommonJS file outside the repo, reporting its built-in version', async () => {
        const dir = mkdtempSync(path.join(os.tmpdir(), 'two-weeks-bundle-'))
        const file = path.join(dir, 'cli.cjs')
        writeFileSync(file, await bundleCli(ROOT, '9.8.7'))
        const request = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }
        const result = spawnSync(process.execPath, [file, 'mcp'], {
            cwd: dir,
            encoding: 'utf8',
            input: JSON.stringify(request) + '\n',
        })
        expect(result.stderr).toBe('')
        expect(JSON.parse(result.stdout)).toMatchObject({
            result: { serverInfo: { version: '9.8.7' } },
        })
    })
})

describe('stripPeSignature', () => {
    const PE = 0x80
    const CERTIFICATE_ENTRY = PE + 24 + 112 + 32

    /** A PE32+ header, then a body, then a certificate table of `signature` bytes. */
    function image(signature: number, trailing = 0) {
        const body = 0x400
        const file = Buffer.alloc(body + signature + trailing, 1)
        file.writeUInt32LE(PE, 0x3c)
        file.write('PE\0\0', PE, 'latin1')
        file.writeUInt16LE(0x20b, PE + 24)
        file.writeUInt32LE(signature ? body : 0, CERTIFICATE_ENTRY)
        file.writeUInt32LE(signature, CERTIFICATE_ENTRY + 4)
        return file
    }

    it('drops the certificate table and its directory entry, and nothing else', () => {
        const signed = image(64)
        const expected = Buffer.from(signed.subarray(0, 0x400))
        expected.fill(0, CERTIFICATE_ENTRY, CERTIFICATE_ENTRY + 8)
        expect(stripPeSignature(signed).equals(expected)).toBe(true)
    })

    it('leaves an unsigned image alone', () => {
        const unsigned = image(0)
        expect(stripPeSignature(unsigned).equals(unsigned)).toBe(true)
    })

    it('refuses to cut a file with something after the signature, or that is not a PE image', () => {
        expect(() => stripPeSignature(image(64, 8))).toThrow('not at the end')
        expect(() => stripPeSignature(Buffer.alloc(0x200))).toThrow('Not a PE image')
    })
})
