import AppKit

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
            error.pointee = "请在 Codex 主对话中使用「引用到 Gemini」。"
            return
        }
        guard let text = board.string(forType: .string),
              !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              text.unicodeScalars.count <= 48_000 else {
            error.pointee = "请选中 1 至 48000 字的主对话原文。"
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
                error.pointee = (message.hasPrefix("Orca Duo · ") && message.count < 280
                    ? message : "请确认 Gemini 侧栏已打开，再试一次。") as NSString
            }
        } catch let failure {
            try? input.fileHandleForWriting.close()
            if process.isRunning { process.terminate() }
            error.pointee = ("无法连接本机 Gemini 侧栏。" + failure.localizedDescription) as NSString
        }
    }
}
