import AppKit
import Foundation
signal(SIGPIPE, SIG_IGN)
guard [3,5].contains(CommandLine.arguments.count) else { fatalError("Run Tests/check.py") }
let tool = URL(fileURLWithPath:CommandLine.arguments[1])
let out = URL(fileURLWithPath:CommandLine.arguments[2])
let _ = NSApplication.shared
if CommandLine.arguments.count == 5 {
    precondition((buttonTitle == "Ask in Orca") == CommandLine.arguments[4].hasPrefix("(en"))
}
func checkBridge() {
    var lease = AccessibilityBridge()
    var writes = [String]()
    func set(_ flag: AccessibilityBridge.Flag,_ state: Bool) -> Bool {
        writes.append(flag.rawValue + String(state))
        return flag == .enhanced
    }
    lease.connect(read:{ $0 == .enhanced },set:set)
    precondition(lease.status == "existing")
    lease.disconnect(set:set)
    lease.connect(read:{ _ in nil },set:set)
    precondition(lease.status == "passive")
    lease.disconnect(set:set)
    precondition(writes.isEmpty)
    lease.connect(read:{ _ in false },set:set)
    lease.connect(read:{ _ in false },set:set)
    precondition(lease.status == "enhanced" && lease.readyAfter > 0)
    lease.disconnect(set:set)
    lease.disconnect(set:set)
    precondition(writes == ["AXManualAccessibilitytrue","AXEnhancedUserInterfacetrue","AXEnhancedUserInterfacefalse"])
    lease.connect(read:{ _ in false },set:{ flag,_ in flag == .manual })
    precondition(lease.status == "manual")
    lease.disconnect(set:{ flag,state in precondition(flag == .manual && !state); return true })
    print("AX flags, existing settings, fallback, release and unknown values PASS")
}
checkBridge()
let simple = SelectionBar(CGRect(x:40,y:90,width:96,height:34), CGRect(x:137,y:90,width:144,height:34))!
func allowed(_ x: Double, _ w: Double) -> CGRect { CGRect(x:x,y:0,width:w,height:200) }
let right = simple.place(in:allowed(0,550))!
precondition(right.minX == 281 && right.midY == 107)
precondition(simple.place(in:allowed(-170,480))!.maxX == 40)
precondition(simple.place(in:allowed(0,300))!.maxY == 86)
precondition(simple.place(in:allowed(0, simple.contentWidth - 1)) == nil)
precondition(simple.place(in:allowed(0,300), avoiding:CGRect(x:40,y:42,width:228,height:46))!.minY == 128)
precondition(simple.place(in:allowed(0,550),joined:false)!.minX == 284)
precondition(simple.attachment(of:right) == .right)
precondition(simple.attachment(of:simple.place(in:allowed(-170,480))!) == .left)
precondition(simple.attachment(of:simple.place(in:allowed(0,300))!) == .separate)
precondition(simple.font.pointSize == 16 && simple.separator == 1)
precondition(SelectionBar(simple.right,simple.left) == nil)
precondition(ActionLabel("在侧边聊天中提问") == .side && ActionLabel("添加到对话") == .add)
precondition(ActionLabel("Add to chat") == .add)
precondition(ActionLabel("Ask in side chat") == .side && ActionLabel(" 添加到对话里 ") == nil)
for x in stride(from:-1000, through:1000, by:13) {
    for h in [19,24,30,34,40,50,70] {
        let a = CGRect(x:x,y:150,width:95,height:h)
        let b = CGRect(x:x+96,y:150,width:135,height:h)
        let bar = SelectionBar(a,b)!
        let display = CGRect(x:-1130,y:-100,width:2400,height:700)
        guard let box = bar.place(in:display) else { fatalError("no placement") }
        precondition(display.contains(box) && box.intersection(bar.frame).isEmpty)
        precondition(flipped(flipped(box,primaryHeight:800),primaryHeight:800)==box)
    }
}
let panel = AskPanel()
precondition(!panel.canBecomeMain && !panel.canBecomeKey && panel.styleMask.contains(.nonactivatingPanel))
precondition(panel.ask.acceptsFirstMouse(for:nil))
precondition(panel.decorationIsPassive && !panel.hasShadow && !panel.ignoresMouseEvents)
for h in [19,24,30,34,40,50,70] {
    let a = CGRect(x:40,y:90,width:96,height:h)
    let b = CGRect(x:137,y:90,width:144,height:h)
    let bar = SelectionBar(a,b)!
    let position = bar.place(in:allowed(0,620))!
    panel.layout(position,bar:bar,edge:.right)
    for message in Delivery.allCases.map(\.message) + [draftNotice,buttonTitle] {
        panel.notice(message)
        let w = (message as NSString).size(withAttributes:[.font:bar.font]).width
        precondition(w <= bar.contentWidth - 8 && panel.frame.width == position.width, "feedback moved or clipped")
    }
}
precondition(!approvedHost(getpid()))
if let codex = NSRunningApplication.runningApplications(withBundleIdentifier:codexID).first {
    precondition(approvedHost(codex.processIdentifier), "signed host validation failed")
    print("Real host signature matched. No conversation lookup.")
}
print("geometry, 2 screens, scale, menu identity, nonactivating window PASS")
func preview(height: CGFloat, file: String) throws {
    let simple = SelectionBar(CGRect(x:40,y:90,width:96,height:height),
                              CGRect(x:137,y:90,width:144,height:height))!
    let right = simple.place(in:allowed(0,550))!
    precondition(simple.font.pointSize == 16 && right.height == height)
    let canvas = NSSize(width:454,height:176)
    let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(canvas.width*2),pixelsHigh:Int(canvas.height*2),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    bitmap.size = canvas
    let ctx = NSGraphicsContext(bitmapImageRep: bitmap)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ctx
    func composite(_ view:NSView, at rect:NSRect) {
        precondition(view.bounds.size == rect.size)
        let snapshot = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(rect.width*2),pixelsHigh:Int(rect.height*2),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        snapshot.size = rect.size
        view.cacheDisplay(in:view.bounds,to:snapshot)
        let image = NSImage(size:rect.size)
        image.addRepresentation(snapshot)
        image.draw(in:rect,from:.zero,operation:.sourceOver,fraction:1)
    }
    for dark in [false,true] {
        let area = NSRect(x:0,y:dark ? 0 : 88,width:canvas.width,height:88)
        NSColor(white:dark ? 0.105 : 1,alpha:1).setFill()
        area.fill()
        let x = floor((canvas.width-(simple.frame.width+right.width))/2)
        let y = area.minY+38
        let old = NSRect(x:x,y:y,width:simple.frame.width,height:height)
        let nb = NSRect(x:old.maxX,y:y,width:right.width,height:height)
        // Fixed 96 / 1 / 144 fixture for the host. Render the two actual Orca views below.
        let native = MenuStyle(dark:dark)
        native.paintPlate(old)
        native.rule.setFill()
        NSRect(x:x+96,y:y,width:1,height:height).fill()
        native.paintLabel(localText("添加到对话", "Add to chat"),in:NSRect(x:x,y:y,width:96,height:height),font:simple.font)
        native.paintLabel(localText("在侧边聊天中提问", "Ask in side chat"),in:NSRect(x:x+97,y:y,width:144,height:height),font:simple.font)
        panel.appearance = NSAppearance(named:dark ? .darkAqua : .aqua)
        panel.layout(nb,bar:simple,edge:.right)
        precondition(panel.ask.style.dark == dark)
        composite(panel.testBackplate,at:panel.testBackplate.window!.frame)
        composite(panel.ask,at:nb)
        ctx.flushGraphics()
        let top = Int((canvas.height - old.maxY)*2)
        func gray(_ px:Int, _ py:Int) -> Int {
            let c = bitmap.colorAt(x:px,y:py)!.usingColorSpace(.sRGB)!
            return Int((c.greenComponent*255).rounded())
        }
        let s1 = Int((old.minX+96)*2), s2 = Int(nb.minX*2)
        let first = (s1-4...s1+5).map { gray($0,top+30) }
        let second = (s2-4...s2+5).map { gray($0,top+30) }
        precondition(first == second && first[4] == first[5] && first[4] != first[3])
        func glyphRows(_ divider:Int) -> [Int] {
            (10..<57).filter { y in
                // Sample the full shared “Ask” prefix. Its horizontal inset varies by label width.
                (16..<(buttonTitle == "Ask in Orca" ? 100 : 50)).contains { x in
                    let level = gray(divider+x,top+y)
                    return dark ? level > 103 : level < 195
                }
            }
        }
        let nativeGlyph = glyphRows(s1), orcaGlyph = glyphRows(s2)
        precondition(!nativeGlyph.isEmpty && nativeGlyph == orcaGlyph, "vertical type mismatch \(nativeGlyph) vs \(orcaGlyph)")
        let bottom = Int(height*2)
        for row in [-2,-1,0,bottom-1,bottom,bottom+1,bottom+10] {
            let band = (s2-32...s2-2).map { gray($0,top+row) }
            precondition(band.max()! - band.min()! < 11, "discontinuity at seam")
        }
        print(dark ? "dark" : "light", height, "dividers match", first[4], "ink rows", nativeGlyph.first!,nativeGlyph.last!)
        let selected = localText("选中这句话", "Select this line") as NSString
        let attrs:[NSAttributedString.Key:Any] = [.font:simple.font,.foregroundColor:native.foreground]
        let size = selected.size(withAttributes:attrs)
        let pos = NSPoint(x:x+72,y:area.minY+9)
        NSColor.systemBlue.withAlphaComponent(0.25).setFill()
        NSRect(origin:pos,size:size).insetBy(dx:-1,dy:-1).fill()
        selected.draw(at:pos,withAttributes:attrs)
    }
    ctx.flushGraphics()
    NSGraphicsContext.restoreGraphicsState()
    try bitmap.representation(using:.png, properties:[:])!.write(to:out.appendingPathComponent(file))
}
try preview(height:34,file:"preview.png")
try preview(height:35,file:"preview-35.png")
func verifyVariants() {
    var checks=0
    func render(_ view:NSView,_ scale:CGFloat)->NSBitmapImageRep {
        let rect=view.bounds
        let snap=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:Int(rect.width*scale),pixelsHigh:Int(rect.height*scale),bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
        snap.size=rect.size
        view.cacheDisplay(in:rect,to:snap)
        return snap
    }
    func val(_ bmp:NSBitmapImageRep,_ x:Int,_ y:Int)->(g:Int,a:CGFloat) {
        let c=bmp.colorAt(x:x,y:y)!.usingColorSpace(.sRGB)!
        return (Int(round(255*c.greenComponent)),c.alphaComponent)
    }
    for theme in [NSAppearance.Name.aqua,NSAppearance.Name.darkAqua] {
        panel.appearance=NSAppearance(named:theme)
        for h in [24,30,34,35,38,44,50] {
            // The same two button widths were observed at both 34 and 35 pt.
            let s = h == 35 ? CGFloat(1) : CGFloat(h)/34
            let a=CGRect(x:300,y:180,width:(96*s).rounded(),height:CGFloat(h))
            let b=CGRect(x:a.maxX+1,y:180,width:(144*s).rounded(),height:CGFloat(h))
            let bar=SelectionBar(a,b)!
            let edges:[(Attachment,CGRect)]=[
                        (.right,CGRect(x:0,y:0,width:1100,height:600)),
                        (.left,CGRect(x:0,y:0,width:b.maxX+3,height:600)),
                        (.separate,CGRect(x:299,y:0,width:bar.frame.width+2,height:600))]
            for (edge,screen) in edges {
                let r=bar.place(in:screen)!
                precondition(bar.attachment(of:r)==edge)
                panel.layout(r,bar:bar,edge:edge)
                precondition(panel.testBackplate.window!.frame.insetBy(dx:20,dy:20)==panel.frame)
                for factor in [1,2] {
                    let btn=render(panel.ask,CGFloat(factor))
                    let plate=render(panel.testBackplate,CGFloat(factor))
                    let w=btn.pixelsWide,mid=h*factor/2
                    let bg=val(btn,5*factor,mid)
                    precondition(bg.a==1)
                    if edge != .separate {
                        let x=edge == .right ? 0 : w-1
                        precondition(abs(val(btn,x,mid).g-bg.g)>10)
                        for y in [1,mid,h*factor-2] {precondition(val(btn,x,y).a>0.98)}
                        let capX=(edge == .right ? 20*factor-1 : 20*factor+w)
                        for y in [1,mid,h*factor-2] {precondition(val(plate,capX,20*factor+y).a>0.98)}
                    }
                    precondition(val(plate,0,0).a<0.01)
                    for x in [3*factor,w/2,w-1-3*factor] {precondition(val(btn,x,mid).a>0.99)}
                    checks += 1
                }
            }
        }
    }
    print("PASS",checks,"renders at 1x / 2x, light and dark, left/right/stacked, heights 24/30/34/35/38/44/50")
}
verifyVariants()
func expect(_ text:String, _ want:Delivery) {
    let got = DraftBridge.deliver(text,to:tool)
    precondition(want == got, "unexpected receipt \(got.rawValue), expected \(want.rawValue)")
}
let exact = "原生侧栏 🌱\n  只进草稿"
expect("",.refused)
expect(String(repeating:"字",count:48001),.refused)
expect("这里不属于当前对话",.unmatched)
expect(exact,.added)
expect(exact,.duplicate)
precondition(Delivery.decode(Data("{\"added\":1,\"total\":1,\"sent\":true}".utf8),error:"",status:0) == .uncertain)
precondition(Delivery.decode(Data(),error:"有多个 Gemini 侧栏",status:1) == .ambiguous)
print("live subprocess, isolated delivery, original Unicode, idempotency, missing/invalid response PASS")
