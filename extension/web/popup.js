// The toolbar popup: says whether this tab's listing is already saved, and saves it.
// The work is the background script's, so a save can finish after the popup closes.

const page = document.getElementById('page')
const status = document.getElementById('status')
const actions = document.getElementById('actions')
const saveButton = document.getElementById('save')
const appliedButton = document.getElementById('save-applied')
const openButton = document.getElementById('open')

// One popup for every browser. In this order, since Edge's user agent also names Chrome.
const [, BROWSER] = [
    ['Firefox/', 'Firefox'],
    ['Edg/', 'Edge'],
    ['Chrome/', 'Chrome'],
    ['', 'Safari'],
].find(([mark]) => navigator.userAgent.includes(mark))

// Only Firefox needs a restart: the others look the host up again for each message.
const SETUP = {
    Firefox:
        'In the app, turn on Settings > "Experimental", then "Firefox" under it, and restart Firefox.',
    Edge: 'In the app, turn on Settings > "Experimental", then "Edge" under it.',
    Chrome: 'In the app, turn on Settings > "Experimental", then "Chrome" under it.',
    // The app sets the connection up as it starts, but only from Applications.
    Safari: 'Check that two weeks is in your Applications folder, quit it and open it again, then try once more.',
}[BROWSER]

const named = ({ title, company }) => (company ? `${title} — ${company}` : title)

function say(text, isError = false) {
    status.textContent = text
    status.classList.toggle('error', isError)
}

function sayFailure({ kind, message }) {
    if (kind === 'notWebPage') return say("This tab isn't a web page.")
    if (kind === 'linkedIn')
        return say(
            "LinkedIn's terms don't allow extensions to read its pages, so two weeks can't save from here. " +
                "Open the job on the company's own site to save it, or add it by hand in the app.",
        )
    if (kind === 'page') return say(`${BROWSER} doesn't let extensions read this page.`, true)
    if (kind === 'noHost') return say(`Couldn't reach two weeks. ${SETUP} (${message})`, true)
    // Safari's handler only: the host started but gave no reply.
    if (kind === 'noAnswer') return say(`two weeks didn't answer. (${message})`, true)
    if (kind === 'extension')
        return say(`Something went wrong in the extension. (${message})`, true)
    return say(message, true)
}

/** The background script's answer; a rejection or no answer is a failure like any other. */
async function ask(message) {
    try {
        const reply = await browser.runtime.sendMessage(message)
        return reply ?? { ok: false, error: { kind: 'extension', message: 'no answer' } }
    } catch (err) {
        return { ok: false, error: { kind: 'extension', message: String(err?.message ?? err) } }
    }
}

async function check() {
    const reply = await ask({ type: 'check' })
    if (!reply.ok) return sayFailure(reply.error)
    page.textContent = reply.title
    page.hidden = false
    actions.hidden = false
    if (reply.saving) return joinSave(reply.applied)
    if (reply.saved) {
        say(`Already saved as ${named(reply.saved)}.`)
        saveButton.textContent = 'Save again'
        // Saving again makes a second application, so opening the app leads instead.
        saveButton.classList.remove('primary')
        openButton.hidden = false
    } else if (!reply.running) {
        say("two weeks isn't running. Saving starts it in the background, which can take a minute.")
    } else {
        say('Save this listing to your current job search.')
    }
}

async function waitForSave(message) {
    saveButton.disabled = appliedButton.disabled = true
    say('Saving…')
    const reply = await ask(message)
    saveButton.disabled = appliedButton.disabled = false
    return reply
}

/** Shows a save an earlier popup started; one that ended meanwhile is found by checking again. */
async function joinSave(applied) {
    const reply = await waitForSave({ type: 'join' })
    return reply.type === 'ended' ? check() : showSaved(reply, applied)
}

const save = async (applied) => showSaved(await waitForSave({ type: 'save', applied }), applied)

function showSaved(reply, applied) {
    if (!reply.ok) return sayFailure(reply.error)
    actions.hidden = true
    openButton.hidden = false
    const saved = applied
        ? `Saved ${named(reply)} to ${reply.search}, as applied.`
        : `Saved ${named(reply)} to ${reply.search}.`
    say(reply.duplicate ? `${saved} It was already saved, so you now have it twice.` : saved)
}

saveButton.addEventListener('click', () => void save(false))
appliedButton.addEventListener('click', () => void save(true))
openButton.addEventListener('click', async () => {
    const reply = await ask({ type: 'open' })
    if (reply.ok) window.close()
    else sayFailure(reply.error)
})

void check()
