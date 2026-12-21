import AppKit

guard CommandLine.arguments.count == 2,
      let root = ProcessInfo.processInfo.environment["DUO_DATA"], root.contains("orca-selection-test-") else {
    fatalError("Run from selection.py with isolated test data.")
}
let test = SelectionProvider(command: URL(fileURLWithPath: CommandLine.arguments[1])) {
    "com.openai.codex"
}
let other = SelectionProvider(command: URL(fileURLWithPath: CommandLine.arguments[1])) {
    "example.other"
}
let board = NSPasteboard.withUniqueName()
defer { board.releaseGlobally() }
func invoke(_ provider: SelectionProvider, _ text: String) -> String? {
    board.clearContents()
    precondition(board.setString(text, forType: .string))
    var error: NSString?
    provider.quoteToGemini(board, userData: nil, error: &error)
    precondition(board.string(forType: .string) == text)
    return error as String?
}
precondition(test.responds(to: NSSelectorFromString("quoteToGemini:userData:error:")))
precondition(invoke(other, "测试引用") != nil)
precondition(invoke(test, "") != nil)
precondition(invoke(test, "这句话不属于目标对话") != nil)
precondition(invoke(test, String(repeating: "字", count:48001)) != nil)
for _ in 0..<2 {
    if let problem = invoke(test,"测试引用 🌿\n  这行保留缩进") { fatalError(problem) }
}
print("Selection callback, exact pasteboard, foreground filter, limits PASS")
