import AppKit

private let prefersChinese = Locale.preferredLanguages.first?.lowercased().hasPrefix("zh") == true
func localText(_ zh: String, _ en: String) -> String {
    prefersChinese ? zh : en
}

// Cocoa supplies a service-specific pasteboard for this explicit operation.
// This process does not observe keystrokes, general clipboard or screen content.
final class SelectionProvider: NSObject {
    let command: URL
    let activeID: () -> String?
    private(set) var lastRequest = ProcessInfo.processInfo.systemUptime

    init(command: URL, activeID: @escaping () -> String?) {
        self.command = command
        self.activeID = activeID
    }

    @objc func quoteToGemini(_ board: NSPasteboard, userData: String?,
                             error: AutoreleasingUnsafeMutablePointer<NSString?>) {
        lastRequest = ProcessInfo.processInfo.systemUptime
        guard activeID() == "com.openai.codex" else {
            error.pointee = localText("请在 Codex 主对话中使用「引用到 Gemini」。", "Use Quote in Gemini from a Codex thread.") as NSString
            return
        }
        guard let text = board.string(forType: .string),
              !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              text.unicodeScalars.count <= 48_000 else {
            error.pointee = localText("请选中 1 至 48000 字的主对话原文。", "Select 1 to 48,000 characters in the Codex thread.") as NSString
            return
        }
        let process = Process(), input = Pipe(), output = Pipe()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        process.arguments = ["-I", command.path, "selection"]
        process.standardInput = input
        process.standardOutput = FileHandle.nullDevice
        process.standardError = output
        do {
            try process.run()
            try input.fileHandleForWriting.write(contentsOf: Data(text.utf8))
            try input.fileHandleForWriting.close()
            let err = output.fileHandleForReading.readDataToEndOfFile()
            process.waitUntilExit()
            if process.terminationStatus != 0 {
                let message = String(decoding: err, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
                error.pointee = (prefersChinese && message.hasPrefix("Orca Duo · ") && message.count < 280
                    ? message : localText("请确认 Gemini 侧栏已打开，再试一次。", "Open the Gemini panel in this thread and drag the selection into your draft.")) as NSString
            }
        } catch let failure {
            try? input.fileHandleForWriting.close()
            if process.isRunning { process.terminate() }
            error.pointee = (localText("无法连接本机 Gemini 侧栏。", "Couldn’t connect to the local Gemini panel. ") + failure.localizedDescription) as NSString
        }
    }
}
