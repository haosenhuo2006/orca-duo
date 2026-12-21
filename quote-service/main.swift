import AppKit

signal(SIGPIPE, SIG_IGN)
let command = FileManager.default.homeDirectoryForCurrentUser
    .appendingPathComponent(".codex/skills/gemini-collab/scripts/panel.py")
let provider = SelectionProvider(command: command) {
    NSWorkspace.shared.frontmostApplication?.bundleIdentifier
}
NSRegisterServicesProvider(provider, "OrcaGeminiQuote")
// A short grace period handles selecting multiple passages, then release the helper.
while ProcessInfo.processInfo.systemUptime - provider.lastRequest < 20 {
    RunLoop.current.run(until: Date(timeIntervalSinceNow: 1))
}
