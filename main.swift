import Cocoa
import WebKit

private let prefersChinese = Locale.preferredLanguages.first?.lowercased().hasPrefix("zh") == true
func localText(_ zh: String, _ en: String) -> String {
    prefersChinese ? zh : en
}

let root = Bundle.main.resourceURL!
let hiddenTest = ProcessInfo.processInfo.environment["ORCA_BACKGROUND_LAUNCH"] == "1"
let tester = ProcessInfo.processInfo.environment["DUO_SHOT"]
let catalogQueue = DispatchQueue(label:"local.orca.duo.catalog")
let workerQueue = DispatchQueue(label:"local.orca.duo")
final class Bridge {
    let child = Process(), writer = Pipe(), reader = Pipe()
    func ask(_ data:Data) throws -> Any {
        if child.executableURL == nil {
            child.executableURL = URL(fileURLWithPath:"/usr/bin/python3")
            child.arguments = ["-I",root.appendingPathComponent("scripts/duo.py").path,"serve"]
            child.standardInput = writer
            child.standardOutput = reader
            child.currentDirectoryURL = root
            try child.run()
            try reader.fileHandleForWriting.close()
            try writer.fileHandleForReading.close()
        }
        try writer.fileHandleForWriting.write(contentsOf:data + Data([10]))
        var line = Data()
        while line.last != 10 {
            let chunk = reader.fileHandleForReading.availableData
            if chunk.isEmpty {throw NSError(domain:"Duo",code:1,userInfo:[NSLocalizedDescriptionKey:localText("本地任务服务已退出，请重新打开应用。", "Local task service stopped. Reopen Orca Duo.")])}
            line.append(chunk)
        }
        return try JSONSerialization.jsonObject(with:line)
    }
}
class App:NSObject,NSApplicationDelegate,WKScriptMessageHandlerWithReply,WKNavigationDelegate,WKUIDelegate {
    var window:NSWindow!
    var web:WKWebView!
    var collaboration:WKWebView!
    var legacy:WKWebView?
    var endpoint:URL?
    var connecting=false
    let bridge = Bridge(), catalog = Bridge()
    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu=NSMenu(), app=NSMenu(), edit=NSMenu(title:localText("编辑", "Edit"))
        let rootItem=NSMenuItem(); menu.addItem(rootItem); rootItem.submenu=app
        app.addItem(withTitle:localText("隐藏 Orca Duo", "Hide Orca Duo"),action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:localText("退出 Orca Duo", "Quit Orca Duo"),action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let editItem=NSMenuItem(); menu.addItem(editItem); editItem.submenu=edit
        for (name,sel,key) in [(localText("撤销", "Undo"),"undo:","z"),(localText("重做", "Redo"),"redo:","Z"),(localText("剪切", "Cut"),"cut:","x"),(localText("拷贝", "Copy"),"copy:","c"),(localText("粘贴", "Paste"),"paste:","v"),(localText("全选", "Select All"),"selectAll:","a")] {
            edit.addItem(withTitle:name,action:Selector(sel),keyEquivalent:key)
        }
        let view=NSMenu(title:localText("视图", "View")), entry=NSMenuItem()
        menu.addItem(entry);entry.submenu=view
        view.addItem(withTitle:localText("Gemini 项目协作", "Gemini Panel"),action:#selector(goProject),keyEquivalent:"1").target=self
        view.addItem(withTitle:localText("独立任务", "Standalone Tasks"),action:#selector(goLegacy),keyEquivalent:"2").target=self
        view.addItem(withTitle:localText("重新连接协作面板", "Reconnect Panel"),action:#selector(reconnect),keyEquivalent:"r").target=self
        NSApp.mainMenu=menu
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let frame=NSRect(x:0,y:0,width:1220,height:800)
        window=NSWindow(contentRect:frame,styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.title="Orca Duo"
        window.minSize=NSSize(width:360,height:480)
        window.center()
        if !hiddenTest {window.setFrameAutosaveName("OrcaDuoWindow")}
        web=WKWebView(frame:frame,configuration:config)
        collaboration=web
        web.navigationDelegate=self
        web.uiDelegate=self
        window.contentView=web
        window.isReleasedWhenClosed=false
        reconnect()
        if hiddenTest && ProcessInfo.processInfo.environment["DUO_TEST_PAGE"]=="legacy"{goLegacy()}
        if !hiddenTest { window.makeKeyAndOrderFront(nil) }
        if hiddenTest, let path=tester {
            DispatchQueue.main.asyncAfter(deadline:.now()+4) {self.shot(path)}
        }
    }
    @objc func reconnect(){
        if connecting{return}
        connecting=true
        DispatchQueue.global(qos:.userInitiated).async {
            let p=Process(), output=Pipe()
            p.executableURL=URL(fileURLWithPath:"/usr/bin/python3")
            p.arguments=["-I",root.appendingPathComponent("scripts/panel.py").path,"desktop"]
            p.currentDirectoryURL=root
            p.standardOutput=output
            p.standardInput=FileHandle.nullDevice
            var result:URL?
            do {
                try p.run()
                let bytes=output.fileHandleForReading.readDataToEndOfFile()
                p.waitUntilExit()
                if p.terminationStatus==0,let text=String(data:bytes,encoding:.utf8),
                    let url=URL(string:text.trimmingCharacters(in:.whitespacesAndNewlines)),
                    url.scheme=="http",url.host=="127.0.0.1",url.port != nil,url.path=="/" {
                    result=url
                }
            } catch {}
            let next=result
            DispatchQueue.main.async {
                self.connecting=false
                guard let url=next else {
                    self.collaboration.loadHTMLString("<html><meta charset=utf-8><style>body{font:15px -apple-system;margin:48px}</style>" + localText("本地面板暂时无法连接。按 ⌘ R 重试，或按 ⌘ 2 打开独立任务。", "Can’t connect to the local panel. Press ⌘ R to retry or ⌘ 2 for standalone tasks.") + "</html>",baseURL:nil)
                    return
                }
                self.endpoint=url
                self.collaboration.load(URLRequest(url:url))
            }
        }
    }
    @objc func goProject(){
        web=collaboration
        window.contentView=web
        window.title="Orca Duo"
        window.minSize=NSSize(width:360,height:480)
        if endpoint==nil{reconnect()}
    }
    @objc func goLegacy(){
        if legacy==nil{
            let config=WKWebViewConfiguration()
            config.userContentController.addScriptMessageHandler(self, contentWorld:.page,name:"duo")
            let v=WKWebView(frame:window.contentView!.bounds,configuration:config)
            v.navigationDelegate=self
            let ui=root.appendingPathComponent("ui")
            v.loadFileURL(ui.appendingPathComponent("index.html"),allowingReadAccessTo:ui)
            legacy=v
        }
        window.minSize=NSSize(width:850,height:630)
        if window.frame.width<850 || window.frame.height<630 {window.setContentSize(NSSize(width:max(850,window.frame.width),height:max(630,window.frame.height)))}
        web=legacy
        window.contentView=web
        window.title=localText("Orca Duo · 独立任务", "Orca Duo · Standalone Tasks")
    }
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void){
        guard webView===collaboration,frame.isMainFrame,frame.request.url?.host=="127.0.0.1" else {completionHandler(nil);return}
        let picker=NSOpenPanel()
        picker.canChooseDirectories=false
        picker.allowsMultipleSelection=parameters.allowsMultipleSelection
        picker.title=localText("添加文本，先预览再发送", "Add text to preview before sending")
        picker.beginSheetModal(for:window){result in completionHandler(result == .OK ? picker.urls : nil)}
    }
    func shot(_ path:String){
        if hiddenTest && web===collaboration {
            web.evaluateJavaScript("""
            (() => {
              const shell = document.getElementById('shell')
              const model = document.getElementById('model')
              return {ready: !!shell && !shell.hidden, models: !!model && !!model.children.length,
                      opacity: shell && getComputedStyle(shell).opacity, width:shell && shell.clientWidth}
            })()
            """) { state, error in
                if let state=state as? [String:Any] {print("Panel readiness",state)}
                else {print("Panel readiness unavailable")}
                self.savePreview(path)
            }
        } else {savePreview(path)}
    }
    func savePreview(_ path:String){
        web.takeSnapshot(with:nil){ img,err in
            if let raw=img?.tiffRepresentation, let png=NSBitmapImageRep(data:raw)?.representation(using:.png,properties:[:]){
                try? png.write(to:URL(fileURLWithPath:path))
            }
            NSApp.terminate(nil)
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){
        if webView===collaboration {
            guard let url=action.request.url, action.targetFrame?.isMainFrame==true else{decisionHandler(.cancel);return}
            if url.absoluteString=="about:blank"{decisionHandler(.allow);return}
            if url.scheme=="http",url.host=="127.0.0.1",url.port==endpoint?.port{
                if url.path=="/legacy"{decisionHandler(.cancel);goLegacy();return}
                if url.path=="/"{decisionHandler(.allow);return}
            }
            if url.scheme=="codex",let comps=URLComponents(url:url,resolvingAgainstBaseURL:false){
                let thread=url.host=="threads" && UUID(uuidString:url.lastPathComponent) != nil && url.query==nil
                let project=url.host=="new" && comps.queryItems?.count==1 && comps.queryItems?.first?.name=="path" && comps.queryItems?.first?.value?.hasPrefix("/")==true
                if (thread || project) && !hiddenTest {NSWorkspace.shared.open(url)}
            }
            decisionHandler(.cancel);return
        }
        decisionHandler(action.request.url?.standardizedFileURL == root.appendingPathComponent("ui/index.html").standardizedFileURL ? .allow : .cancel)
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL==true,
              let q=message.body as? [String:Any],let op=q["op"] as? String,
              let data=try? JSONSerialization.data(withJSONObject:q) else {replyHandler(nil,localText("消息格式有误", "Invalid message format"));return}
        if op=="project" {goProject();replyHandler(["value":true],nil);return}
        if op=="login" {
            NSWorkspace.shared.open(root.appendingPathComponent("login.command"))
            replyHandler(["value":true],nil);return
        }
        if op=="copy", let s=q["text"] as? String {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(s,forType:.string)
            replyHandler(["value":true],nil);return
        }
        if op=="import" {
            let panel=NSOpenPanel()
            panel.title=localText("选取一个 UTF-8 文本文件，内容会先填到输入框", "Choose a UTF-8 text file to insert into your draft")
            panel.beginSheetModal(for:window){ result in
                guard result == .OK,let url=panel.url else {replyHandler(["value":""],nil);return}
                guard let size=try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize,size <= 192000,
                      let text=try? String(contentsOf:url,encoding:.utf8),text.count<=48000 else {
                    replyHandler(nil,localText("请选不超过 48000 字的 UTF-8 文本文件。", "Choose a UTF-8 text file of up to 48,000 characters."));return
                }
                replyHandler(["value":"\n【"+url.lastPathComponent+"】\n"+text],nil)
            }
            return
        }
        let queue = op == "models" ? catalogQueue : workerQueue
        queue.async {
            do {
                let result=try (op == "models" ? self.catalog : self.bridge).ask(data)
                DispatchQueue.main.async {replyHandler(result,nil)}
            } catch {
                DispatchQueue.main.async {replyHandler(nil,error.localizedDescription)}
            }
        }
    }
}
let application=NSApplication.shared
let delegate=App()
application.delegate=delegate
application.setActivationPolicy(hiddenTest ? .accessory : .regular)
application.run()
