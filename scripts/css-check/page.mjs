/* global CSS, CSSStyleSheet, CSSStyleRule, CSSKeyframesRule, CSSMediaRule, CSSSupportsRule, CSSLayerBlockRule, CSSLayerStatementRule, CSSNestedDeclarations, CSSFontFaceRule, document, getComputedStyle */

// Compares each stylesheet as written with the same sheet as packaged, rule by rule, using the
// CSS engine the app ships with. electron-main.mjs sends this function to a page as text, so it
// must not use anything defined outside itself.
// `pairs` is [{ name, raw, built }]; returns { rules, findings: [{ file, rule, property, raw, built }] }.
export function compareCss(pairs) {
    const scratch = document.createElement('div')
    document.body.append(scratch)
    const WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'currentcolor'])

    // One spelling for an sRGB color: the engine computes color-mix() to color(srgb ...) and the
    // rest to rgb() or rgba().
    function rgba(computed) {
        return computed.replace(/\b(rgba?|color)\((?:srgb )?([^()]+)\)/g, (all, kind, inside) => {
            const [r, g, b, a = 1] = inside.split(/[\s,/]+/).map(Number)
            if ([r, g, b, a].some(Number.isNaN)) return all
            const channel = (n) => Math.round(kind === 'color' ? n * 255 : n)
            return `rgba(${channel(r)},${channel(g)},${channel(b)},${Math.round(a * 1000) / 1000})`
        })
    }

    const colors = new Map()
    function color(token) {
        if (!colors.has(token)) {
            scratch.style.cssText = ''
            scratch.style.color = token
            colors.set(token, scratch.style.color ? rgba(getComputedStyle(scratch).color) : token)
        }
        return colors.get(token)
    }

    const SIDES = { top: '0deg', right: '90deg', bottom: '180deg', left: '270deg' }
    const PLACES = { left: '0', top: '0', center: '50%', right: '100%', bottom: '100%' }

    // For values the engine can't compute alone (custom properties, anything holding var()):
    // the spellings a minifier changes, made the same on both sides.
    function text(value) {
        return value
            .replace(/\s+/g, ' ')
            .replace(/\s*([,/()])\s*/g, '$1')
            .replace(/(\d*\.?\d+)ms\b/g, (_, n) => `${Number(n) / 1000}s`)
            .replace(/(^|[^\d.])0+\.(\d)/g, '$1.$2')
            .replace(/'/g, '"')
            .replace(/\bto (top|right|bottom|left)(?=,)/g, (_, side) => SIDES[side])
            .replace(
                /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\((?:[^()]|\([^()]*\))*\)/gi,
                color,
            )
            .replace(/(^|[\s,(])([a-z]+)(?=$|[\s,)])/gi, (all, before, word) =>
                !WIDE.has(word.toLowerCase()) && CSS.supports('color', word)
                    ? before + color(word)
                    : all,
            )
            .trim()
    }

    // The spellings of one condition: `(max-width: 900px)` is `(width <= 900px)`, and
    // `not (width >= 900px)` is `(width < 900px)`.
    const OPPOSITE = { '<': '>=', '>=': '<', '>': '<=', '<=': '>' }
    function condition(value) {
        let out = text(value)
            .replace(/\s*(:|[<>]=?)\s*/g, '$1')
            .replace(
                /\((min|max)-([a-z-]+):([^()]+)\)/g,
                (_, end, feature, size) => `(${feature}${end === 'min' ? '>=' : '<='}${size})`,
            )
            .replace(
                /\bnot ?\(([a-z-]+)([<>]=?)([^()<>]+)\)/g,
                (_, feature, sign, size) => `(${feature}${OPPOSITE[sign]}${size})`,
            )
        for (let before = ''; before !== out;) {
            before = out
            out = out.replace(/\((\([^()]*\))\)/g, '$1')
        }
        // Text left touching a bracket by a dropped `not` or by one side's spacing
        return out.replace(/ ?([()]) ?/g, '$1')
    }

    // What some properties need before they compute to more than one value: a border's width is 0
    // without a style, and every transform is `none` without a box. The box's sides differ and are
    // no round number, so a percentage meets neither the other axis nor a length.
    const STYLED =
        'display: none; border-style: solid; outline-style: solid; column-rule-style: solid'
    const BOXED = 'position: fixed; width: 1009px; height: 701px'
    const DEGREES = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }

    // A matrix is the same for 0deg and 360deg, which a keyframe is not
    function turns(transform) {
        const angles = transform.matchAll(
            /\brotate\w*\((?:[^()]*,)?\s*(-?[\d.]+)(deg|grad|rad|turn)\s*\)/g,
        )
        return [...angles]
            .map(([, n, unit]) => Math.round(Number(n) * DEGREES[unit]))
            .filter((degrees) => Math.abs(degrees) >= 180)
            .map((degrees) => ` ${degrees}deg`)
            .join('')
    }

    const canonical = new Map()
    function canon(property, value) {
        const key = `${property}\n${value}`
        if (canonical.has(key)) return canonical.get(key)
        const important = value.endsWith(' !important')
        const bare = important ? value.slice(0, -' !important'.length) : value
        let out = text(bare)
        if (!property.startsWith('--') && !property.startsWith('~') && !/\bvar\(/.test(bare)) {
            scratch.style.cssText = property === 'transform' ? BOXED : STYLED
            scratch.style.setProperty(property, bare)
            // Computed, so `4` and `4px`, `bold` and `700`, `transparent` and its rgba() all meet
            if (scratch.style.getPropertyValue(property))
                out = text(getComputedStyle(scratch).getPropertyValue(property))
            if (property === 'transform') out += turns(bare)
            // A place along an axis: the start is `left`, `0%` or `0px` alike
            if (/position|origin/.test(property))
                out = out
                    .replace(/\b(left|top|center|right|bottom)\b/g, (_, place) => PLACES[place])
                    .replace(/\b0(?:px|%)/g, '0')
        }
        // The one unit a minifier drops from a registered property's initial value
        if (property === '~rule') out = out.replace(/\b0px\b/g, '0')
        out += important ? ' !important' : ''
        canonical.set(key, out)
        return out
    }

    function splitTopLevel(value, separator) {
        const parts = []
        let depth = 0
        let quote = ''
        let current = ''
        for (const char of value) {
            if (quote) {
                if (char === quote) quote = ''
            } else if (char === '"' || char === "'") quote = char
            else if (char === '(' || char === '[') depth++
            else if (char === ')' || char === ']') depth--
            if (char === separator && depth === 0 && !quote) {
                parts.push(current.trim())
                current = ''
            } else current += char
        }
        if (current.trim()) parts.push(current.trim())
        return parts
    }

    function declarations(style) {
        const map = {}
        for (let i = 0; i < style.length; i++) {
            const property = style[i]
            const value = style.getPropertyValue(property)
            // Empty is a longhand of a shorthand holding var(); the shorthand is read below
            if (value === '') continue
            const priority = style.getPropertyPriority(property) ? ' !important' : ''
            map[property] = value.trim() + priority
        }
        for (const declaration of splitTopLevel(style.cssText, ';')) {
            const colon = declaration.indexOf(':')
            const property = declaration.slice(0, colon).trim()
            const value = declaration.slice(colon + 1).trim()
            if (/\bvar\(/.test(value) && !(property in map)) map[`~${property}`] = value
        }
        return map
    }

    function nested(parent, selector) {
        if (!parent) return selector
        const scope = splitTopLevel(parent, ',').length > 1 ? `:is(${parent})` : parent
        return selector.includes('&') ? selector.replaceAll('&', scope) : `${scope} ${selector}`
    }

    // One entry per selector, so merging two rules' selector lists changes nothing here. A selector
    // that is one whole :is() counts as its arguments, which is how a minifier writes such a merge.
    function selectors(list) {
        return splitTopLevel(list, ',').flatMap((selector) => {
            const inner = /^:is\((.*)\)$/s.exec(selector)?.[1]
            if (inner === undefined) return [selector]
            // `:is(a):is(b)` also starts and ends that way; its inside closes a bracket it never opened
            let depth = 0
            for (const char of inner) {
                if (char === '(') depth++
                else if (char === ')' && --depth < 0) return [selector]
            }
            return selectors(inner)
        })
    }

    function read(css) {
        const sheet = new CSSStyleSheet()
        sheet.replaceSync(css)
        const rules = new Map()
        const layers = []
        const seeLayer = (name) => layers.includes(name) || layers.push(name)
        const add = (context, selectorList, map) => {
            if (!Object.keys(map).length) return
            for (const selector of selectors(selectorList)) {
                const key = `${context.join(' ')} ${selector}`.trim()
                const entry = rules.get(key) ?? { map: {} }
                Object.assign(entry.map, map)
                rules.set(key, entry)
            }
        }
        const walk = (list, context, parent) => {
            for (const rule of list) {
                if (rule instanceof CSSStyleRule) {
                    const selector = nested(parent, rule.selectorText)
                    add(context, selector, declarations(rule.style))
                    walk(rule.cssRules, context, selector)
                } else if (rule instanceof CSSNestedDeclarations)
                    add(context, parent, declarations(rule.style))
                else if (rule instanceof CSSKeyframesRule)
                    for (const frame of rule.cssRules)
                        add(
                            context,
                            `@keyframes ${rule.name} ${frame.keyText}`,
                            declarations(frame.style),
                        )
                else if (rule instanceof CSSFontFaceRule)
                    add(
                        context,
                        `@font-face ${rule.style.getPropertyValue('font-family')} ${rule.style.getPropertyValue('unicode-range')}`,
                        declarations(rule.style),
                    )
                else if (rule instanceof CSSLayerStatementRule) rule.nameList.forEach(seeLayer)
                else if (rule instanceof CSSLayerBlockRule) {
                    seeLayer(rule.name)
                    walk(rule.cssRules, [...context, `@layer ${rule.name}`], parent)
                } else if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
                    const at = rule instanceof CSSMediaRule ? '@media' : '@supports'
                    walk(
                        rule.cssRules,
                        [...context, `${at} ${condition(rule.conditionText)}`],
                        parent,
                    )
                } else if (rule.cssRules)
                    walk(rule.cssRules, [...context, condition(rule.cssText.split('{')[0])], parent)
                else add(context, text(rule.cssText.split('{')[0]), { '~rule': rule.cssText })
            }
        }
        walk(sheet.cssRules, [], '')
        return { rules, layers }
    }

    const findings = []
    let count = 0
    for (const { name, raw, built } of pairs) {
        const a = read(raw)
        const b = read(built)
        count += a.rules.size
        if (a.layers.join() !== b.layers.join())
            findings.push({
                file: name,
                rule: '@layer order',
                property: '',
                raw: a.layers.join(', '),
                built: b.layers.join(', '),
            })
        const onlyIn = (side, key) =>
            findings.push({
                file: name,
                rule: key,
                property: '',
                raw: side === 'raw' ? 'present' : 'missing',
                built: side === 'built' ? 'present' : 'missing',
            })
        for (const [key, rule] of a.rules) {
            const other = b.rules.get(key)
            if (!other) {
                onlyIn('raw', key)
                continue
            }
            for (const property of new Set([...Object.keys(rule.map), ...Object.keys(other.map)])) {
                const [mine, theirs] = [rule.map[property], other.map[property]]
                // Merging longhands into a shorthand also resets what the shorthand covers
                if (
                    mine === undefined &&
                    theirs !== undefined &&
                    canon(property, theirs) === canon(property, 'initial')
                )
                    continue
                if (
                    mine === undefined ||
                    theirs === undefined ||
                    canon(property, mine) !== canon(property, theirs)
                )
                    findings.push({
                        file: name,
                        rule: key,
                        property: property.replace(/^~/, ''),
                        raw: mine ?? '(not set)',
                        built: theirs ?? '(not set)',
                    })
            }
        }
        for (const key of b.rules.keys()) if (!a.rules.has(key)) onlyIn('built', key)
    }
    return { rules: count, findings }
}
