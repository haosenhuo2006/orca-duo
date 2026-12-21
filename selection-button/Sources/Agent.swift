import AppKit
import ApplicationServices

private let settingsURL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!

private func axChanged(_ observer: AXObserver, _ element: AXUIElement, _ name: CFString, _ context: UnsafeMutableRawPointer?) {
    guard let context else { return }
    let owner = Unmanaged<Agent>.fromOpaque(context).takeUnretainedValue()
    if name as String == "AXSelectedTextChanged" {
        owner.selectionChanged(element)
    } else {
        owner.dismiss()
    }
}

final class Agent: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let app = NSWorkspace.shared
    private let button = AskPanel()
    private let queue = DispatchQueue(label: "local.orca.duo.selection.accessibility", qos: .userInitiated)
    private var header: NSStatusItem!
    private var trusted = false
    private var enabled = true
    private var listening = false
    private var signatureRejected = false
    private var observer: AXObserver?
    private var monitor: Any?
    private var down: CGPoint?
    private var timer: Timer?
    private var watch: Timer?
    private var settingUp: pid_t?
    private var reader: HostReader?
    private var bridge = AccessibilityBridge()
    private var hint: AXUIElement?
    private var anchor: Anchor?
    private var generation = 0
    private var checking = false
    private var busy = false
    private var feedback = false
    private var pending: DispatchWorkItem?
    private var lastOutcome = "none"
    private var didLocate = false
    private var didShow = false
    private var lastState: [String:String] = [:]
    private var statusURL: URL?
    private var attachTicket = 0
    private var appearanceChoice = UserDefaults.standard.string(forKey: "appearance") ?? "auto"
    private var frontPID: pid_t? {
        guard let running = app.frontmostApplication, running.bundleIdentifier == codexID else { return nil }
        return running.processIdentifier
    }
    private func isCurrent(_ source: HostReader) -> Bool {
        reader === source && trusted && enabled && frontPID == source.pid
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let others = NSRunningApplication.runningApplications(withBundleIdentifier: "local.orca.duo.selection")
        if others.contains(where: { $0.processIdentifier != getpid() && !$0.isTerminated }) {
            NSApp.terminate(nil)
            return
        }
        signal(SIGPIPE, SIG_IGN)
        let cache = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("local.orca.duo.selection", isDirectory: true)
        if (try? FileManager.default.createDirectory(at: cache, withIntermediateDirectories: true,
                                                     attributes: [.posixPermissions: 0o700])) != nil {
            statusURL = cache.appendingPathComponent("status.json")
        }
        header = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        header.button?.image = NSImage(systemSymbolName: "quote.bubble", accessibilityDescription: localText("Orca 选中提问", "Ask in Orca"))
        header.button?.toolTip = localText("Orca 选中提问", "Ask in Orca")
        let menu = NSMenu()
        menu.delegate = self
        header.menu = menu
        button.ask.target = self
        button.ask.action = #selector(receiveSelection)
        button.joined = !UserDefaults.standard.bool(forKey:"separateButton")
        setAppearance()
        app.notificationCenter.addObserver(self, selector: #selector(focusEvent), name: NSWorkspace.didActivateApplicationNotification, object: nil)
        app.notificationCenter.addObserver(self, selector: #selector(focusEvent), name: NSWorkspace.activeSpaceDidChangeNotification, object: nil)
        app.notificationCenter.addObserver(self, selector: #selector(sleepEvent), name: NSWorkspace.screensDidSleepNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(focusEvent), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        checkPermission()
        if !trusted { prompt() }
        timer = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in self?.checkPermission() }
        timer?.tolerance = 0.3
    }

    func applicationWillTerminate(_ notification: Notification) {
        timer?.invalidate()
        disconnect()
        if let statusURL { try? FileManager.default.removeItem(at: statusURL) }
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !trusted { settings() } else { header?.button?.performClick(nil) }
        return false
    }
    private func prompt() {
        _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
    }
    @objc private func settings() { prompt(); app.open(settingsURL) }
    @objc private func quit() { NSApp.terminate(nil) }
    @objc private func toggle() { enabled.toggle(); reconnect() }
    @objc private func toggleJoined() {
        dismiss()
        button.joined.toggle()
        UserDefaults.standard.set(!button.joined, forKey:"separateButton")
    }
    @objc private func chooseMode(_ entry: NSMenuItem) {
        appearanceChoice = entry.representedObject as? String ?? "auto"
        UserDefaults.standard.set(appearanceChoice, forKey:"appearance")
        setAppearance()
    }
    private func setAppearance() {
        switch appearanceChoice {
        case "light": button.appearance = NSAppearance(named: .aqua)
        case "dark": button.appearance = NSAppearance(named: .darkAqua)
        default: button.appearance = nil
        }
    }
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func add(_ title: String, _ action: Selector? = nil) {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
            item.target = self
            item.isEnabled = action != nil
            menu.addItem(item)
        }
        add(localText("Orca 选中提问", "Ask in Orca"))
        if !trusted { add(localText("等待辅助功能授权", "Waiting for Accessibility access")) }
        else if !enabled { add(localText("已暂停", "Paused")) }
        else if signatureRejected { add(localText("无法核对当前 Codex 的签名", "Couldn’t verify the Codex signature")) }
        else { add(localText("选中文字后，点击菜单旁的 Orca 按钮", "Select text in Codex, then click Ask in Orca")) }
        menu.addItem(.separator())
        add(enabled ? localText("暂停选中提问", "Pause Ask in Orca") : localText("恢复选中提问", "Resume Ask in Orca"), #selector(toggle))
        add(localText("贴合原菜单", "Join Selection Menu"), #selector(toggleJoined))
        menu.items.last?.state = button.joined ? .on : .off
        let theme = NSMenu(title:localText("外观", "Appearance"))
        for (title, key) in [(localText("跟随系统", "System"),"auto"),(localText("浅色", "Light"),"light"),(localText("深色", "Dark"),"dark")] {
            let item = NSMenuItem(title: title, action: #selector(chooseMode(_:)), keyEquivalent: "")
            item.representedObject = key
            item.target = self
            item.state = appearanceChoice == key ? .on : .off
            theme.addItem(item)
        }
        let style = NSMenuItem(title: localText("外观", "Appearance"), action: nil, keyEquivalent: "")
        style.submenu = theme
        menu.addItem(style)
        add(localText("辅助功能设置…", "Accessibility Settings…"), #selector(settings))
        menu.addItem(.separator())
        add(localText("退出 Orca 选中提问", "Quit Ask in Orca"), #selector(quit))
    }
    // A single overwritten, local status receipt. No message, selection, path,
    // window title, coordinates, timestamps, event history, or content hashes.
    private func report() {
        guard let statusURL else { return }
        let status = ["pid":String(getpid()), "trusted":String(trusted), "enabled":String(enabled),
                      "approvedHost":signatureRejected ? "rejected" : reader != nil ? "yes" : "idle",
                      "observer":String(listening), "bridge":bridge.status, "matched":String(didLocate),
                      "shown":String(didShow), "lastClick":lastOutcome]
        guard status != lastState, let json = try? JSONSerialization.data(withJSONObject: status, options: [.sortedKeys]) else { return }
        lastState = status
        try? json.write(to: statusURL, options: .atomic)
    }
    @objc private func focusEvent() { signatureRejected = false; reconnect() }
    @objc private func sleepEvent() { disconnect() }
    private func checkPermission() {
        let now = AXIsProcessTrusted()
        if trusted != now { trusted = now; reconnect(); return }
        if trusted && enabled && !signatureRejected && settingUp == nil && frontPID != reader?.pid { reconnect() }
        report()
    }
    private func disconnect() {
        attachTicket += 1
        settingUp = nil
        dismiss()
        if let monitor { NSEvent.removeMonitor(monitor) }
        if let observer {
            CFRunLoopRemoveSource(CFRunLoopGetMain(),AXObserverGetRunLoopSource(observer),.commonModes)
        }
        monitor = nil
        down = nil
        observer = nil
        if let reader { bridge.disconnect(set:reader.setBridgeState) }
        reader = nil
        listening = false
        report()
    }
    private func reconnect() {
        disconnect()
        guard trusted && enabled, let pid = frontPID else { return }
        settingUp = pid
        let ticket = attachTicket
        queue.async {
            let approved = approvedHost(pid)
            DispatchQueue.main.async {
                guard self.attachTicket == ticket else { return }
                self.settingUp = nil
                guard self.enabled && self.trusted, self.frontPID == pid else { return }
                guard approved else { self.signatureRejected = true; self.report(); return }
                self.connect(HostReader(pid:pid))
            }
        }
    }
    private func connect(_ source: HostReader) {
        reader = source
        // The documented Electron flag may be absent on a Chromium host.
        // Only the verified foreground process can receive this request.
        bridge.connect(read:source.bridgeState,set:source.setBridgeState)
        guard isCurrent(source) else { disconnect(); return }
        var token: AXObserver?
        if AXObserverCreate(source.pid, axChanged, &token) == .success, let token {
            observer = token
            let ref = Unmanaged.passUnretained(self).toOpaque()
            for name in ["AXSelectedTextChanged", "AXFocusedWindowChanged", "AXWindowMoved", "AXWindowResized", "AXWindowMiniaturized"] {
                let status = AXObserverAddNotification(token,source.app,name as CFString,ref)
                if name == "AXSelectedTextChanged" { listening = status == .success }
            }
            CFRunLoopAddSource(CFRunLoopGetMain(),AXObserverGetRunLoopSource(token),.commonModes)
        }
        monitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown,.leftMouseUp,.rightMouseDown,.scrollWheel]) { [weak self] e in
            guard let self, self.isCurrent(source) else { return }
            if e.type == .leftMouseUp {
                let end = NSEvent.mouseLocation
                let dragged = self.down.map { hypot(end.x - $0.x,end.y - $0.y) >= 2 } ?? false
                self.down = nil
                if dragged || e.clickCount > 1 || e.modifierFlags.contains(.shift) {
                    self.seek(hint:self.hint)
                }
            } else {
                self.down = e.type == .leftMouseDown ? NSEvent.mouseLocation : nil
                if self.anchor != nil || self.pending != nil || self.button.isVisible || self.hint != nil {
                    self.dismiss()
                }
            }
        }
        report()
    }
    func dismiss() {
        generation += 1
        pending?.cancel()
        pending = nil
        watch?.invalidate()
        watch = nil
        anchor = nil
        hint = nil
        feedback = false
        button.orderOut(nil)
    }
    func selectionChanged(_ element: AXUIElement) {
        guard let reader, isCurrent(reader), !busy else { return }
        hint = element
        if NSEvent.pressedMouseButtons & 1 == 0 { seek(hint:element) }
    }
    private func seek(hint: AXUIElement?) {
        guard let reader, isCurrent(reader), !busy, let primary = NSScreen.screens.first else { return }
        dismiss()
        self.hint = hint
        let pos = NSEvent.mouseLocation
        let point = CGPoint(x: pos.x,y: primary.frame.height-pos.y)
        let token = generation
        let attempts: [TimeInterval] = ProcessInfo.processInfo.systemUptime < bridge.readyAfter
            ? [0.052, 0.15, 0.38, 0.75, 1.20, 1.25] : [0.052, 0.15]
        func schedule(_ index: Int) {
            let item = DispatchWorkItem { [weak self] in
                guard let self, self.generation == token, self.isCurrent(reader) else { return }
                self.queue.async {
                    let result = reader.locate(point: point, hint: hint, searchEdges:index > 0)
                    DispatchQueue.main.async {
                        guard self.generation == token, self.isCurrent(reader) else { return }
                        if let result {
                            self.didLocate = true
                            if self.button.show(result) {
                                self.didShow = true
                                self.anchor = result
                                self.startCheck()
                            }
                            self.report()
                        } else if index + 1 < attempts.count {
                            schedule(index + 1)
                            return
                        }
                        self.pending = nil
                    }
                }
            }
            pending = item
            DispatchQueue.main.asyncAfter(deadline:.now() + attempts[index], execute:item)
        }
        schedule(0)
    }
    private func startCheck() {
        watch?.invalidate()
        watch = Timer.scheduledTimer(withTimeInterval: 0.21, repeats:true) { [weak self] _ in
            guard let self, !self.busy, !self.feedback, !self.checking, let source = self.reader, let pair = self.anchor else { return }
            guard self.isCurrent(source) else { self.dismiss(); return }
            self.checking = true
            let token = self.generation
            self.queue.async {
                let ok = source.valid(pair, strict:false)
                DispatchQueue.main.async {
                    self.checking = false
                    if self.generation == token && !ok && !self.busy { self.dismiss() }
                }
            }
        }
    }
    @objc private func receiveSelection() {
        guard !busy, !feedback, let source = reader, let pair = anchor, isCurrent(source), AXIsProcessTrusted() else { return }
        busy = true
        button.ask.isEnabled = false
        let token = generation
        let lastHint = hint
        queue.async {
            let text = source.selectedText(pair, hint:lastHint)
            DispatchQueue.main.async {
                guard token == self.generation, self.isCurrent(source), AXIsProcessTrusted() else { self.busy = false; return }
                guard let text else { self.finish(.noSelection,token:token); return }
                let tool = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".codex/skills/gemini-collab/scripts/panel.py")
                self.button.notice(draftNotice)
                self.queue.async {
                    let result = DraftBridge.deliver(text, to:tool)
                    DispatchQueue.main.async { self.finish(result, token:token) }
                }
            }
        }
    }
    private func finish(_ result: Delivery, token: Int) {
        busy = false
        lastOutcome = result.rawValue
        report()
        guard token == generation, let reader, isCurrent(reader) else { return }
        feedback = true
        button.notice(result.message)
        DispatchQueue.main.asyncAfter(deadline: .now() + (result.success ? 1.3 : 3.2)) {
            if self.generation == token { self.dismiss() }
        }
    }
}
