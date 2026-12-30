// The app Safari requires around a checkout's extension; the installed app carries its own.
// Opening it registers the extension; it says whether Safari has it turned on and offers
// Safari's settings. See docs/extension.md.
import AppKit
import SafariServices

let extensionId = "net.two-weeks.safari.extension"

let app = NSApplication.shared
app.setActivationPolicy(.regular)

func ask(enabled: Bool) {
    let alert = NSAlert()
    alert.messageText = enabled ? "two weeks is on in Safari" : "Turn on two weeks in Safari"
    alert.informativeText = enabled
        ? "Open a job listing and click the two weeks button to save it."
        : "In Safari, open Settings, turn on Developer > Allow unsigned extensions, then turn on two weeks under Extensions."
    alert.addButton(withTitle: "Open Safari Settings")
    alert.addButton(withTitle: "Close")
    if #available(macOS 14, *) { app.activate() } else { app.activate(ignoringOtherApps: true) }
    guard alert.runModal() == .alertFirstButtonReturn else { return app.terminate(nil) }
    SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionId) { _ in
        DispatchQueue.main.async { app.terminate(nil) }
    }
}

SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionId) { state, _ in
    DispatchQueue.main.async { ask(enabled: state?.isEnabled ?? false) }
}
app.run()
