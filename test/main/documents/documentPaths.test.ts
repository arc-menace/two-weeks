import { describe, expect, it } from 'vitest'
import { portableName } from '../../../src/main/documents/documentPaths'

describe('portableName', () => {
    it.each(['Résumé.docx', '.cv.pdf', 'icon.png', 'com.pdf', 'com10.pdf', 'Lpt.txt', 'a.con'])(
        'keeps %s, which every system can write',
        (name) => {
            expect(portableName(name)).toBe(name)
        },
    )

    it.each([
        ['a<b>c:d"e/f\\g|h?i*j\tk.pdf', 'a_b_c_d_e_f_g_h_i_j_k.pdf'],
        ['cv. .', 'cv___'],
        ['..', '__'],
        ['CON', '_CON'],
        ['nul.txt', '_nul.txt'],
        ['com1.pdf', '_com1.pdf'],
        ['LPT9', '_LPT9'],
    ])('renames %s', (name, portable) => {
        expect(portableName(name)).toBe(portable)
    })
})
