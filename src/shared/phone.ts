/** A tel: or sms: target: the digits, and the + when there is one. An
 *  extension ("x12", "ext. 12", "#12") is dropped rather than dialed. */
export function phoneHrefNumber(phone: string): string {
    return phone.replace(/(?:ext|x|#|;|,).*$/is, '').replace(/[^\d+]/g, '')
}

/** A North American number as "(555) 123-4567", "+1 " in front when it was
 *  given with the country code, and any extension as " ext. 89". Anything
 *  else is returned trimmed but otherwise as typed, since other countries
 *  group digits their own way. */
export function formatPhone(phone: string): string {
    const trimmed = phone.trim()
    const match = /^(.*?)[\s,;]*(?:(?:ext\.?|x|#|;ext=|,)\s*(\d+))?$/i.exec(trimmed)
    const main = match?.[1] ?? trimmed
    const extension = match?.[2]
    const digits = main.replace(/\D/g, '')
    if (/[^\d\s()+.\-/]/.test(main)) return trimmed
    let local: string
    if (digits.length === 10 && !main.startsWith('+')) local = digits
    else if (digits.length === 11 && digits.startsWith('1')) local = digits.slice(1)
    else return trimmed
    const formatted = `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`
    const withCountry = digits.length === 11 ? `+1 ${formatted}` : formatted
    return extension ? `${withCountry} ext. ${extension}` : withCountry
}
