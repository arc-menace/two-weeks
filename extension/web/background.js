// Everything that outlives the popup: reading the tab and talking to the app through
// the native messaging host (`two-weeks native-host`). See docs/extension.md.

const HOST = 'net.two_weeks.host'

/** Saves in flight by tab url, so a popup reopened during one joins it instead of saving twice. */
const saving = new Map()

/**
 * Runs in the page. Sends the markup the app's readers use and little else: no scripts
 * but the structured data, no styles, and no form fields or editors, so nothing typed
 * into an application form leaves the page.
 */
function capturePage() {
    const copy = document.documentElement.cloneNode(true)
    const dropped =
        'script:not([type="application/ld+json"]):not(#__NEXT_DATA__), style, link, svg, ' +
        'noscript, iframe, canvas, video, audio, input, textarea, select, ' +
        // A rich-text answer box
        '[contenteditable]:not([contenteditable="false" i])'
    for (const node of copy.querySelectorAll(dropped)) node.remove()
    return { url: location.href, html: copy.outerHTML }
}

const failure = (kind, message) => ({ ok: false, error: { kind, message } })

async function activeTab() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    return tab && /^https?:/.test(tab.url ?? '') ? tab : null
}

/** LinkedIn's terms ban automated reading. The app's own rule is `isLinkedIn` in src/shared/listingImport.ts. */
const isLinkedIn = (url) => /(^|\.)(linkedin\.com|lnkd\.in)\.?$/i.test(new URL(url).hostname)

/** Why this tab is left alone, before its page is read or the app is asked anything; else null. */
function refusal(tab) {
    if (!tab) return failure('notWebPage', '')
    return isLinkedIn(tab.url) ? failure('linkedIn', '') : null
}

async function toHost(message) {
    try {
        return await browser.runtime.sendNativeMessage(HOST, message)
    } catch (err) {
        return failure('noHost', String(err?.message ?? err))
    }
}

async function check() {
    const tab = await activeTab()
    const refused = refusal(tab)
    if (refused) return refused
    const title = tab.title ?? tab.url
    const inFlight = saving.get(tab.url)
    if (inFlight) return { ok: true, type: 'check', saving: true, applied: inFlight.applied, title }
    return { ...(await toHost({ type: 'check', url: tab.url })), title }
}

async function saveTab(tab, applied) {
    let page
    try {
        const [injected] = await browser.scripting.executeScript({
            target: { tabId: tab.id },
            func: capturePage,
        })
        page = injected.result
    } catch (err) {
        return failure('page', String(err?.message ?? err))
    }
    return toHost({ type: 'save', url: page.url, html: page.html, applied })
}

async function save(applied) {
    const tab = await activeTab()
    const refused = refusal(tab)
    if (refused) return refused
    const inFlight = saving.get(tab.url)
    if (inFlight) return inFlight.reply
    const reply = saveTab(tab, applied).finally(() => saving.delete(tab.url))
    saving.set(tab.url, { reply, applied })
    return reply
}

/** The result of a save in flight, or `ended` when it finished first: never starts one. */
async function join() {
    const tab = await activeTab()
    return saving.get(tab?.url)?.reply ?? { ok: true, type: 'ended' }
}

function answer(message) {
    if (message.type === 'check') return check()
    if (message.type === 'save') return save(message.applied === true)
    if (message.type === 'join') return join()
    if (message.type === 'open') return toHost({ type: 'open' })
    return null
}

// By sendResponse, not a returned promise: Chrome is still rolling those out, so some would drop the reply.
browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const reply = answer(message)
    if (!reply) return false
    reply.then(sendResponse, (err) =>
        sendResponse(failure('extension', String(err?.message ?? err))),
    )
    return true
})
