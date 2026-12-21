import AppKit
import ApplicationServices
import Security

// Check the host's signing identity, including the actual running PID. A bundle
// with the same display name or a copied Info.plist must not activate the tool.
func approvedHost(_ pid: pid_t) -> Bool {
    var code: SecCode?
    var check: SecRequirement?
    let attrs = [kSecGuestAttributePid as String: NSNumber(value: pid)] as CFDictionary
    let rule = "anchor apple generic and identifier \"com.openai.codex\" and certificate leaf[subject.OU] = \"2DC432GLL2\""
    guard SecCodeCopyGuestWithAttributes(nil, attrs, [], &code) == errSecSuccess,
          let code, SecRequirementCreateWithString(rule as CFString, [], &check) == errSecSuccess,
          let check else { return false }
    return SecCodeCheckValidity(code, [], check) == errSecSuccess
}

private typealias Element = AXUIElement

private func attr(_ node: Element, _ name: String) -> CFTypeRef? {
    var result: CFTypeRef?
    guard AXUIElementCopyAttributeValue(node, name as CFString, &result) == .success else { return nil }
    return result
}
private func param(_ node: Element, _ name: String, _ value: CFTypeRef) -> CFTypeRef? {
    var result: CFTypeRef?
    guard AXUIElementCopyParameterizedAttributeValue(node, name as CFString, value, &result) == .success else { return nil }
    return result
}
private func element(_ value: CFTypeRef?) -> Element? {
    guard let value, CFGetTypeID(value) == AXUIElementGetTypeID() else { return nil }
    return (value as! Element)
}
private func value<T>(_ raw: CFTypeRef?, _ kind: AXValueType, into result: inout T) -> Bool {
    guard let raw, CFGetTypeID(raw) == AXValueGetTypeID() else { return false }
    return withUnsafeMutablePointer(to: &result) { ptr in
        AXValueGetValue(raw as! AXValue, kind, ptr)
    }
}
private func box(_ node: Element) -> CGRect? {
    var origin = CGPoint.zero
    var size = CGSize.zero
    guard value(attr(node, "AXPosition"), .cgPoint, into: &origin),
          value(attr(node, "AXSize"), .cgSize, into: &size),
          size.width > 0, size.height > 0 else { return nil }
    return CGRect(origin: origin, size: size)
}
private func parent(_ node: Element) -> Element? { element(attr(node, "AXParent")) }
private func tail(_ node: Element, _ limit: Int) -> [Element] {
    var count = 0
    var result: CFArray?
    guard AXUIElementGetAttributeValueCount(node, "AXChildren" as CFString, &count) == .success,
          count > 0, AXUIElementCopyAttributeValues(node, "AXChildren" as CFString, max(0, count-limit),
                                                   min(limit,count), &result) == .success else { return [] }
    return (result as? [Element]) ?? []
}
private func role(_ node: Element) -> String { attr(node, "AXRole") as? String ?? "" }
private func label(_ node: Element) -> ActionLabel? {
    // Never read message bodies while locating the two known controls.
    guard role(node) == "AXButton" else { return nil }
    for key in ["AXTitle", "AXDescription", "AXHelp"] {
        if let raw = attr(node, key) as? String, let action = ActionLabel(raw) { return action }
    }
    return nil
}

struct Anchor {
    let bar: SelectionBar
    let window: AXUIElement
    let left: AXUIElement
    let right: AXUIElement
    let windowFrame: CGRect
    let selection: CGRect?
    let origin: CGPoint
}

// A foreground-only lease on a per-process AX flag. Only acquire a flag
// observed to be off, and never disable a flag we found already enabled.
struct AccessibilityBridge {
    enum Flag: String, CaseIterable {
        case manual = "AXManualAccessibility", enhanced = "AXEnhancedUserInterface"
    }
    private(set) var changed: Flag?
    private(set) var status = "idle"
    private(set) var readyAfter: TimeInterval = 0

    mutating func connect(read: (Flag) -> Bool?, set: (Flag, Bool) -> Bool) {
        guard changed == nil else { return }
        let states = Flag.allCases.map { ($0, read($0)) }
        if states.contains(where: { $0.1 == true }) { status = "existing"; return }
        for (flag, initial) in states where initial == false {
            if set(flag,true) {
                changed = flag
                status = flag == .manual ? "manual" : "enhanced"
                readyAfter = ProcessInfo.processInfo.systemUptime + 3.8
                return
            }
        }
        status = "passive"
    }

    mutating func disconnect(set: (Flag, Bool) -> Bool) {
        if let changed { _ = set(changed,false) }
        changed = nil
        status = "idle"
        readyAfter = 0
    }
}

final class HostReader {
    let pid: pid_t
    let app: AXUIElement
    init(pid: pid_t) {
        self.pid = pid
        self.app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.12)
    }

    func bridgeState(_ flag: AccessibilityBridge.Flag) -> Bool? {
        attr(app,flag.rawValue) as? Bool
    }
    func setBridgeState(_ flag: AccessibilityBridge.Flag, _ active: Bool) -> Bool {
        AXUIElementSetAttributeValue(app,flag.rawValue as CFString,active ? kCFBooleanTrue : kCFBooleanFalse) == .success
    }

    private func hit(_ p: CGPoint) -> Element? {
        var node: Element?
        guard AXUIElementCopyElementAtPosition(app, Float(p.x), Float(p.y), &node) == .success,
              let node, belongs(node) else { return nil }
        return node
    }
    private func belongs(_ node: Element) -> Bool {
        var actual: pid_t = -1
        return AXUIElementGetPid(node, &actual) == .success && actual == pid
    }

    private func candidates(_ point: CGPoint, window: Element, hint: Element?) -> [Element] {
        var results = [Element]()
        let focused = element(attr(app, "AXFocusedUIElement"))
        for initial in [hint, focused, hit(point)] {
            guard let start = initial, belongs(start) else { continue }
            if let other = element(attr(start, "AXWindow")), !CFEqual(other, window) { continue }
            var cursor: Element? = start
            for _ in 0..<14 {
                guard let node = cursor, !results.contains(where: {CFEqual($0,node)}) else { break }
                let kind = role(node)
                if ["AXApplication", "AXWindow", "AXTextField", "AXTextArea", "AXComboBox", "AXSecureTextField"].contains(kind) { break }
                results.append(node)
                if kind == "AXWebArea" { break }
                cursor = parent(node)
            }
        }
        return results
    }

    private func rangeBounds(_ node: Element) -> CGRect? {
        var rect = CGRect.zero
        var span = CFRange()
        if let range = attr(node, "AXSelectedTextRange"),
           value(range, .cfRange, into: &span), span.length > 0, span.length <= 192_000,
           value(param(node, "AXBoundsForRange", range), .cgRect, into: &rect), rect.width > 0, rect.height > 0 { return rect }
        if let markers = attr(node, "AXSelectedTextMarkerRange"),
           value(param(node, "AXBoundsForTextMarkerRange", markers), .cgRect, into: &rect),
           rect.width > 0, rect.height > 0 { return rect }
        return nil
    }

    private func button(at point: CGPoint) -> (Element,ActionLabel)? {
        var candidate = hit(point)
        for _ in 0..<4 {
            guard let n = candidate else { return nil }
            if let l = label(n) { return (n,l) }
            candidate = parent(n)
        }
        return nil
    }

    private func pair(_ node: Element, _ item: ActionLabel) -> (Element,Element,SelectionBar)? {
        guard let rect = box(node) else { return nil }
        func qualify(_ other: Element) -> (Element,Element,SelectionBar)? {
            guard let second = label(other), second != item, let size = box(other) else { return nil }
            let first = item == .add
            guard let bar = SelectionBar(first ? rect : size, first ? size : rect) else { return nil }
            return first ? (node,other,bar) : (other,node,bar)
        }
        if let container = parent(node) {
            for neighbor in tail(container, 6) {
                if let result = qualify(neighbor) { return result }
            }
        }
        let next = CGPoint(x: item == .add ? rect.maxX + 22 : rect.minX - 22, y: rect.midY)
        if let neighbor = button(at: next)?.0 { return qualify(neighbor) }
        return nil
    }

    func locate(point: CGPoint, hint: AXUIElement?, searchEdges: Bool) -> Anchor? {
        guard let window = element(attr(app, "AXFocusedWindow")), let frame = box(window) else { return nil }
        let start = ProcessInfo.processInfo.systemUptime
        let limit = start + (searchEdges ? 0.40 : 0.18)
        var selected: CGRect?
        func anchor(_ node: Element, _ kind: ActionLabel) -> Anchor? {
            guard let (a,b,bar) = pair(node, kind),
                  frame.insetBy(dx: -8, dy: -8).contains(bar.frame) else { return nil }
            if let owner = element(attr(a, "AXWindow")), !CFEqual(owner, window) { return nil }
            return Anchor(bar: bar, window: window, left: a, right: b,
                          windowFrame: frame, selection: selected, origin: point)
        }
        func probe(_ p: CGPoint) -> Anchor? {
            guard frame.contains(p), let (node,kind) = button(at: p) else { return nil }
            return anchor(node, kind)
        }
        for y in [-34, -17, -53, 34, 17, 53] as [CGFloat] {
            if ProcessInfo.processInfo.systemUptime > limit { return nil }
            if let found = probe(CGPoint(x: point.x, y: point.y + y)) { return found }
        }
        for node in candidates(point, window: window, hint: hint) {
            if ProcessInfo.processInfo.systemUptime > limit { return nil }
            guard let rect = rangeBounds(node), rect.intersects(frame) else { continue }
            selected = rect
            for x in [rect.midX, rect.minX+8, rect.maxX-8] {
                for y in [rect.minY-18, rect.minY-34, rect.maxY+20] {
                    if let found = probe(CGPoint(x: x, y: y)) { return found }
                }
            }
            break
        }
        guard searchEdges else { return nil }
        // A long drag can end far from the menu. Chromium normally attaches
        // popovers at the end of a web area. Bound the search by time and size.
        var stack = [(window,0)]
        var budget = 168
        while let (node,depth) = stack.popLast(), budget > 0, ProcessInfo.processInfo.systemUptime <= limit {
            budget -= 1
            let kind = role(node)
            if kind == "AXButton", let l = label(node), let found = anchor(node,l) { return found }
            if depth < 14 && ["AXWindow","AXWebArea","AXScrollArea","AXGroup","AXToolbar","AXPopover","AXSplitGroup","AXLayoutArea","AXUnknown"].contains(kind) {
                for child in tail(node, depth < 5 ? 12 : 5) { stack.append((child, depth+1)) }
            }
        }
        return nil
    }

    func valid(_ anchor: Anchor, strict: Bool) -> Bool {
        guard let window = element(attr(app, "AXFocusedWindow")), CFEqual(window,anchor.window),
              let rect = box(anchor.right), abs(rect.midX - anchor.bar.right.midX) <= 0.5,
              abs(rect.midY - anchor.bar.right.midY) <= 0.5, rect.size == anchor.bar.right.size else { return false }
        for (node, expected, frame) in [(anchor.right, ActionLabel.side, rect), (anchor.left, ActionLabel.add, anchor.bar.left)] {
            if !strict && expected == .add { continue }
            guard let (hit,kind) = button(at: CGPoint(x: frame.midX,y: frame.midY)),
                  expected == kind, CFEqual(node, hit) else { return false }
        }
        return true
    }

    // This is the only code path that requests selected text. The caller is a
    // direct activation of our non-key panel, never an observer or a timer.
    func selectedText(_ anchor: Anchor, hint: AXUIElement?) -> String? {
        guard valid(anchor, strict: true) else { return nil }
        let nodes = candidates(anchor.origin, window: anchor.window, hint: hint)
        func acceptable(_ raw: CFTypeRef?) -> String? {
            guard let text = raw as? String, !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  text.unicodeScalars.count <= 48_000 else { return nil }
            return text
        }
        for node in nodes {
            if let markers = attr(node, "AXSelectedTextMarkerRange"),
               let text = acceptable(param(node, "AXStringForTextMarkerRange", markers)) { return text }
        }
        for node in nodes {
            if let text = acceptable(attr(node, "AXSelectedText")) { return text }
        }
        return nil
    }
}
