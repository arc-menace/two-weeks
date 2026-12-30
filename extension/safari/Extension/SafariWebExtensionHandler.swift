// Safari hands `browser.runtime.sendNativeMessage` to this app extension, not to a host the
// browser starts. It relays each message to `two-weeks native-host` and returns its reply.
// See docs/extension.md.
import Foundation
import SafariServices

/// The script the app (or `npm run extension:safari`) writes into this extension's Application Scripts folder.
let hostScript = "two-weeks-host"

func failure(_ kind: String, _ message: String) -> [String: Any] {
    ["ok": false, "error": ["kind": kind, "message": message]]
}

/// Native messaging's frame, as the host reads it: a 32-bit little-endian length, then the JSON.
func frame(_ body: Data) -> Data {
    var length = UInt32(body.count).littleEndian
    return Data(bytes: &length, count: 4) + body
}

/// The first framed reply in what the host wrote, or nil when it wrote none.
func unframe(_ output: Data) -> Any? {
    guard output.count >= 4 else { return nil }
    let length = output.prefix(4).withUnsafeBytes { UInt32(littleEndian: $0.loadUnaligned(as: UInt32.self)) }
    let start = output.startIndex + 4
    guard output.count >= 4 + Int(length) else { return nil }
    return try? JSONSerialization.jsonObject(with: output[start..<start + Int(length)])
}

/// What the host wrote, filled on the reading queue and read after it finishes.
final class Collected: @unchecked Sendable {
    private let lock = NSLock()
    private var data = Data()
    func append(_ more: Data) { lock.withLock { data.append(more) } }
    var all: Data { lock.withLock { data } }
}

/// Runs the host once per message: NSUserUnixTask runs a script from the Application Scripts
/// folder outside the sandbox, so the host can reach the app's socket and start the app.
func relay(_ message: Any, reply: @escaping @Sendable ([String: Any]) -> Void) {
    let body: Data
    do {
        body = try JSONSerialization.data(withJSONObject: message)
    } catch {
        return reply(failure("usage", "message is not JSON"))
    }
    let task: NSUserUnixTask
    do {
        let scripts = try FileManager.default.url(
            for: .applicationScriptsDirectory, in: .userDomainMask, appropriateFor: nil, create: false)
        task = try NSUserUnixTask(url: scripts.appendingPathComponent(hostScript))
    } catch {
        return reply(failure("noHost", error.localizedDescription))
    }
    // A host that exits without reading makes the write fail rather than kill the extension.
    signal(SIGPIPE, SIG_IGN)
    let input = Pipe()
    let output = Pipe()
    let collected = Collected()
    // Read and write off the request's thread, so a reply or a page bigger than a pipe's buffer
    // can't block either side.
    let read = DispatchGroup()
    read.enter()
    DispatchQueue.global().async {
        collected.append(output.fileHandleForReading.readDataToEndOfFile())
        read.leave()
    }
    task.standardInput = input.fileHandleForReading
    task.standardOutput = output.fileHandleForWriting
    task.execute(withArguments: nil) { error in
        // Ours were the last ends left open: closing them ends the read and fails a stuck write.
        try? output.fileHandleForWriting.close()
        try? input.fileHandleForReading.close()
        read.wait()
        if let answer = unframe(collected.all) as? [String: Any] { return reply(answer) }
        let reason = error?.localizedDescription ?? "it stopped without answering"
        reply(failure("noAnswer", reason))
    }
    DispatchQueue.global().async {
        // The host serves until its input ends, so closing it after the one message ends the host.
        try? input.fileHandleForWriting.write(contentsOf: frame(body))
        try? input.fileHandleForWriting.close()
    }
}

@objc(SafariWebExtensionHandler)
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let message = item?.userInfo?[SFExtensionMessageKey] ?? [String: Any]()
        // Completed once, from the host's exit; nothing else touches it meanwhile.
        nonisolated(unsafe) let context = context
        relay(message) { answer in
            let response = NSExtensionItem()
            response.userInfo = [SFExtensionMessageKey: answer]
            context.completeRequest(returningItems: [response], completionHandler: nil)
        }
    }
}
