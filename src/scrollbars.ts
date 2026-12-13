// Marks <html> with whether scrollbars overlay content (no width) or take up
// space, for index.css's --spacing-bar-gap. Re-checked on focus, since the
// macOS setting can change while the app is open, as can a mouse being
// plugged in under "Automatically".
function mark() {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll'
    document.body.append(probe)
    const overlay = probe.offsetWidth === probe.clientWidth
    probe.remove()
    document.documentElement.dataset.scrollbars = overlay ? 'overlay' : 'classic'
}

export function trackScrollbarStyle() {
    mark()
    window.addEventListener('focus', mark)
}
