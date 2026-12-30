// Pairs the comparison must get right, checked on every run of css-check.ts: it needs Chromium,
// which the test suite has none of. Each `same: false` is a change it once let through or could.
export const SELF_TEST: { name: string; same: boolean; raw: string; built: string }[] = [
    // Values
    differ('nameless animation', '.a{animation:200ms ease-in both}', '.a{animation:none}'),
    differ('transform dropped', '.a{transform:translate(50%)}', '.a{transform:none}'),
    differ('transform percentage', '.a{transform:translate(50%)}', '.a{transform:translate(20%)}'),
    differ('transform axis', '.a{transform:translateX(50%)}', '.a{transform:translateY(50%)}'),
    differ('full turn', '.a{transform:rotate(360deg)}', '.a{transform:rotate(0deg)}'),
    differ(
        'keyframe transform',
        '@keyframes k{to{transform:translate(-10px,-10px)}}',
        '@keyframes k{to{transform:translate(-10px)}}',
    ),
    differ('border width', '.a{border-width:1px}', '.a{border-width:2px}'),
    differ(
        'logical border width',
        '.a{border-inline-start-width:1px}',
        '.a{border-inline-start-width:0}',
    ),
    differ('border width added', '.a{color:red}', '.a{color:red;border-top-width:5px}'),
    differ('!important dropped', '.a{color:red!important}', '.a{color:red}'),
    differ('value beside var()', '.a{padding:var(--x) 4px}', '.a{padding:var(--x) 5px}'),
    match('translateX', '.a{transform:translateX(-6px)}', '.a{transform:translate(-6px)}'),
    match('turn units', '.a{transform:rotate(360deg)}', '.a{transform:rotate(1turn)}'),
    match(
        'border shorthand',
        '.a{border-width:1px;border-style:solid;border-color:red}',
        '.a{border:1px solid red}',
    ),
    match('color spelling', '.a{color:#ff0000;border-width:0px}', '.a{color:red;border-width:0}'),
    // Rules
    differ(
        'media condition lost',
        '@media (prefers-reduced-motion: reduce){.a{opacity:0}}',
        '.a{opacity:0}',
    ),
    differ(
        'media condition changed',
        '@media (max-width: 900px){.a{opacity:0}}',
        '@media (width < 900px){.a{opacity:0}}',
    ),
    differ(
        'container condition inverted',
        '@container (width < 800px){.a{opacity:0}}',
        '@container (width >= 800px){.a{opacity:0}}',
    ),
    differ('selector changed', '.a:hover{opacity:0}', '.b{opacity:0}'),
    differ('rule lost', '.a{opacity:0}.c{opacity:0}', '.b{opacity:0}'),
    differ('one of two alike lost', '.a{opacity:0}.c{opacity:0}', '.a{opacity:0}'),
    match(
        'max-width',
        '@media (max-width: 900px){.a{opacity:0}}',
        '@media (width<=900px){.a{opacity:0}}',
    ),
    match(
        'container range',
        '@container (width < 800px){.a{opacity:0}}',
        '@container not (width>=800px){.a{opacity:0}}',
    ),
    match(
        'supports brackets',
        '@supports ((hyphens: none) and (not (margin-trim: block))){.a{opacity:0}}',
        '@supports (((hyphens:none)) and (not (margin-trim:block))){.a{opacity:0}}',
    ),
    match('merged selectors', '.a{opacity:0}.b{opacity:0}', '.a,.b{opacity:0}'),
]

function differ(name: string, raw: string, built: string) {
    return { name, same: false, raw, built }
}

function match(name: string, raw: string, built: string) {
    return { name, same: true, raw, built }
}
