import AppKit

private let prefersChinese = Locale.preferredLanguages.first?.lowercased().hasPrefix("zh") == true
func localText(_ zh: String, _ en: String) -> String {
    prefersChinese ? zh : en
}

let buttonTitle = localText("在 Orca 协作中提问", "Ask in Orca")
let draftNotice = localText("正在加入草稿…", "Adding…")
let codexID = "com.openai.codex"

enum ActionLabel: Equatable {
    case add, side
    init?(_ value: String) {
        let plain = value.lowercased().filter { !$0.isWhitespace }
        switch plain {
        case "添加到对话", "添加至对话", "添加到聊天", "加入對話", "加入聊天", "新增至對話",
             "addtochat", "addtoconversation", "addtothread": self = .add
        case "在侧边聊天中提问", "在侧边对话中提问", "在侧边提问", "在側邊聊天中提問", "在側邊對話中提問",
             "askinsidechat", "askinasidechat": self = .side
        default: return nil
        }
    }
}

enum Attachment: Equatable {
    case right, left, separate
    func inner(_ box: CGRect, separator: CGFloat) -> CGRect {
        switch self {
        case .right: return box.insetBy(dx: separator/2, dy: 0).offsetBy(dx: separator/2, dy: 0)
        case .left: return box.insetBy(dx: separator/2, dy: 0).offsetBy(dx: -separator/2, dy: 0)
        case .separate: return box
        }
    }
}

struct SelectionBar {
    let left: CGRect
    let right: CGRect
    var frame: CGRect { left.union(right) }

    init?(_ a: CGRect, _ b: CGRect) {
        guard [a, b].allSatisfy({ (16...78).contains($0.height) && (30...440).contains($0.width) }),
              abs(a.midY - b.midY) <= 4, abs(a.height - b.height) <= 6,
              (-2...16).contains(b.minX - a.maxX) else { return nil }
        left = a
        right = b
    }

    var font: NSFont {
        // The two Chinese labels differ by three full-width characters.
        let measured = (right.width - left.width) / 3
        let fit = (0.41...0.51).contains(measured/right.height) ? measured : right.height * 0.47
        return .systemFont(ofSize: min(22, max(11, (fit*2).rounded()/2)), weight: .semibold)
    }

    var separator: CGFloat { min(2, max(1, right.minX - left.maxX)) }
    var contentWidth: CGFloat {
        ceil((buttonTitle as NSString).size(withAttributes: [.font: font]).width + max(13, right.height * 0.47))
    }
    func attachment(of box: CGRect) -> Attachment {
        if box.midY == frame.midY {
            if box.minX == frame.maxX { return .right }
            if box.maxX == frame.minX { return .left }
        }
        return .separate
    }

    // Rectangles here are in top-left accessibility coordinates (points, not pixels).
    func place(in allowed: CGRect, avoiding selection: CGRect? = nil, joined: Bool = true) -> CGRect? {
        let h = right.height
        let w = contentWidth
        let aligned = joined && abs(left.minY - right.minY) <= 0.5 && abs(left.height - right.height) <= 0.5
        let gap: CGFloat = aligned ? 0 : 3
        let sideWidth = w + (aligned ? separator : 0)
        let bar = frame
        let x = min(max(allowed.minX, bar.maxX - w), allowed.maxX - w)
        let y = bar.midY - h/2
        let positions = [
            CGRect(x: bar.maxX + gap, y: y, width: sideWidth, height: h),
            CGRect(x: bar.minX - gap - sideWidth, y: y, width: sideWidth, height: h),
            CGRect(x: x, y: bar.minY - h - 4, width: w, height: h),
            CGRect(x: x, y: bar.maxY + 4, width: w, height: h)
        ]
        for box in positions {
            if allowed.contains(box), box.intersection(bar).isEmpty,
               selection.map({ $0.intersection(box).isEmpty }) ?? true {
                return box
            }
        }
        return nil
    }
}

func flipped(_ r: CGRect, primaryHeight: CGFloat) -> CGRect {
    CGRect(x: r.minX, y: primaryHeight - r.maxY, width: r.width, height: r.height)
}

enum Delivery: String, CaseIterable {
    case added, duplicate, noSelection, noPanel, ambiguous, unmatched, refused, unavailable, uncertain
    var success: Bool { self == .added || self == .duplicate }
    var message: String {
        switch self {
        case .added: return localText("已加入草稿", "Draft ready")
        case .duplicate: return localText("草稿中已有引用", "In draft")
        case .noSelection: return localText("请重新选中原文", "Reselect")
        case .noPanel: return localText("请先展开协作侧栏", "Open panel")
        case .ambiguous: return localText("请拖入目标侧栏", "Drag to tab")
        case .unmatched: return localText("未匹配，请拖入", "Drag to tab")
        case .refused: return localText("请检查长度和凭据", "Check text")
        case .unavailable: return localText("请先打开协作", "Open Orca")
        case .uncertain: return localText("请核对协作草稿", "Check draft")
        }
    }
    static func decode(_ data: Data, error: String, status: Int32) -> Delivery {
        if status == 0 {
            struct Receipt: Decodable { let added: Int; let total: Int; let sent: Bool }
            guard let reply = try? JSONDecoder().decode(Receipt.self, from: data),
                  !reply.sent, (1...12).contains(reply.total), (0...1).contains(reply.added)
            else { return .uncertain }
            return reply.added == 1 ? .added : .duplicate
        }
        if error.contains("多个") { return .ambiguous }
        if error.contains("确认原文") || error.contains("已改变") { return .unmatched }
        if error.contains("凭据") || error.contains("上限") || error.contains("超出") || error.contains("最多") { return .refused }
        if error.contains("打开") || error.contains("面板") { return .noPanel }
        return .uncertain
    }
}

enum DraftBridge {
    static func deliver(_ text: String, to tool: URL) -> Delivery {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              text.unicodeScalars.count <= 48_000, !text.utf8.contains(0) else { return .refused }
        guard FileManager.default.isReadableFile(atPath: tool.path) else { return .unavailable }
        let proc = Process(), input = Pipe(), output = Pipe(), error = Pipe()
        proc.executableURL = URL(fileURLWithPath: "/usr/bin/python3")
        proc.arguments = ["-I", tool.path, "selection"]
        proc.environment = ["HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LANG": "en_US.UTF-8"]
        #if TEST
        guard let testRoot = ProcessInfo.processInfo.environment["DUO_DATA"],
              testRoot.contains("/orca-selection-test-") else { fatalError("isolated fixture required") }
        proc.environment?["DUO_DATA"] = testRoot
        #endif
        proc.currentDirectoryURL = FileManager.default.homeDirectoryForCurrentUser
        proc.standardInput = input
        proc.standardOutput = output
        proc.standardError = error
        do {
            try proc.run()
            let limit = DispatchWorkItem { if proc.isRunning { proc.terminate() } }
            DispatchQueue.global().asyncAfter(deadline: .now() + 11, execute: limit)
            defer { limit.cancel() }
            try input.fileHandleForWriting.write(contentsOf: Data(text.utf8))
            try input.fileHandleForWriting.close()
            let data = output.fileHandleForReading.readDataToEndOfFile()
            let detail = error.fileHandleForReading.readDataToEndOfFile()
            proc.waitUntilExit()
            return Delivery.decode(data, error: String(decoding: detail, as: UTF8.self), status: proc.terminationStatus)
        } catch {
            try? input.fileHandleForWriting.close()
            if proc.isRunning { proc.terminate() }
            return .unavailable
        }
    }
}
