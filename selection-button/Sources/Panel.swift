import AppKit

// The AppKit panel is exactly the hit area of the new item. Its border, the
// seam at the old end cap and the shadow are drawn by a click-through sibling.
struct MenuStyle {
    var edge: Attachment = .separate
    var separator: CGFloat = 1
    var dark = false
    var background: NSColor { NSColor(white: dark ? 0.168 : 1, alpha: 1) }
    var foreground: NSColor {
        dark ? NSColor(white: 0.94, alpha: 1)
             : NSColor(srgbRed: 26/255, green: 28/255, blue: 31/255, alpha: 1)
    }
    var rule: NSColor {
        let channel: CGFloat = (dark ? 84 : 237) / 255
        return NSColor(srgbRed:channel,green:channel,blue:channel,alpha:1)
    }
    var outline: NSColor { (dark ? NSColor.white : NSColor.black).withAlphaComponent(dark ? 0.095 : 0.026) }
    func radius(_ height: CGFloat) -> CGFloat { min(15, max(5, (height * 0.32).rounded())) }
    func shape(_ rect: NSRect, radius: CGFloat) -> NSBezierPath {
        var r = rect
        // Shift the rounded end on the shared side outside the drawing clip.
        if edge == .right { r.origin.x -= radius * 2 }
        if edge != .separate { r.size.width += radius * 2 }
        return NSBezierPath(roundedRect: r, xRadius: radius, yRadius: radius)
    }

    // A shadow cast by just the added area complements the existing rounded
    // end. Clipping a second full shadow at the divider leaves a vertical line.
    private func addedArea(_ r: NSRect, radius: CGFloat) -> NSBezierPath {
        guard edge != .separate else { return shape(r, radius:radius) }
        let path = NSBezierPath()
        let start = NSPoint(x:r.minX-radius,y:r.maxY)
        path.move(to:start)
        path.appendArc(from:NSPoint(x:r.maxX,y:r.maxY),to:NSPoint(x:r.maxX,y:r.midY),radius:radius)
        path.appendArc(from:NSPoint(x:r.maxX,y:r.minY),to:NSPoint(x:r.midX,y:r.minY),radius:radius)
        path.line(to:NSPoint(x:r.minX-radius,y:r.minY))
        path.appendArc(from:NSPoint(x:r.minX,y:r.minY),to:NSPoint(x:r.minX,y:r.midY),radius:radius)
        path.appendArc(from:NSPoint(x:r.minX,y:r.maxY),to:start,radius:radius)
        path.close()
        if edge == .left {
            var flip = AffineTransform()
            flip.translate(x:r.midX * 2,y:0)
            flip.scale(x:-1,y:1)
            path.transform(using:flip)
        }
        return path
    }

    // The only overlap with Codex is decorative, inside the empty end padding.
    func paintPlate(_ item: NSRect) {
        let radius = radius(item.height)
        let body = shape(item, radius:radius)
        let border = shape(item.insetBy(dx:-0.5, dy:-0.5),radius:radius + 0.5)
        let paint = item.insetBy(dx:-20,dy:-20)
        let padding = min(6, floor(item.height * 0.20))
        func band(_ overlap: CGFloat) -> NSRect {
            let x = edge == .right ? item.minX-overlap : paint.minX
            return NSRect(x:x,y:item.minY,width:item.width+20+overlap,height:item.height)
        }
        NSGraphicsContext.saveGraphicsState()
        let shadow = NSShadow()
        shadow.shadowBlurRadius = 9
        shadow.shadowOffset = NSSize(width:0,height:-4)
        shadow.shadowColor = NSColor.black.withAlphaComponent(dark ? 0.24 : 0.087)
        shadow.set()
        background.setFill()
        addedArea(item,radius:radius).fill()
        NSGraphicsContext.restoreGraphicsState()

        NSGraphicsContext.saveGraphicsState()
        if edge != .separate {
            let mask = NSBezierPath(rect:band(padding))
            let side = band(radius)
            // Extend all the way to the tangent at the top/bottom only. The
            // center stays clear of text, even on a narrow last item.
            for y in [item.minY-1, item.maxY-padding] {
                mask.appendRect(NSRect(x:side.minX,y:y,width:side.width,height:padding+1))
            }
            mask.addClip()
        }
        background.setFill()
        body.fill()
        if edge != .separate {
            // Subtract the original curved border before painting the shared
            // contour. Two translucent strokes create a conspicuous bright spot.
            let x = edge == .right ? item.minX - 4 * radius : item.maxX
            let cap = NSRect(x:x,y:item.minY,width:4*radius,height:item.height)
            let remainder = NSBezierPath(rect:paint)
            remainder.append(NSBezierPath(roundedRect:cap.insetBy(dx:-1,dy:-1),
                                           xRadius:radius+1,yRadius:radius+1))
            remainder.windingRule = .evenOdd
            remainder.addClip()
        }
        outline.setStroke()
        border.lineWidth = 1
        border.stroke()
        NSGraphicsContext.restoreGraphicsState()
    }

    func paintLabel(_ text: String, in rect: NSRect, font: NSFont) {
        let attrs: [NSAttributedString.Key:Any] = [.font:font, .foregroundColor:foreground]
        let size = (text as NSString).size(withAttributes:attrs)
        // Match Chromium's grayscale text, including the baseline in a 34 pt row.
        NSGraphicsContext.saveGraphicsState()
        let context = NSGraphicsContext.current?.cgContext
        context?.setShouldSmoothFonts(false)
        context?.setAllowsFontSmoothing(false)
        context?.setShouldSubpixelPositionFonts(true)
        let x = rect.midX - size.width/2 - 0.125
        (text as NSString).draw(at: NSPoint(x:x,y:rect.midY - size.height/2),withAttributes:attrs)
        NSGraphicsContext.restoreGraphicsState()
    }
}

private final class PlateView: NSView {
    static let margin: CGFloat = 20
    var style = MenuStyle() { didSet { needsDisplay = true } }
    override var isOpaque: Bool { false }
    override func draw(_ dirtyRect: NSRect) {
        NSColor.clear.setFill()
        dirtyRect.fill(using:.copy)
        style.paintPlate(bounds.insetBy(dx:Self.margin,dy:Self.margin))
    }
}

final class AskButton: NSButton {
    private var isOver = false { didSet { needsDisplay = true } }
    private var tracking: NSTrackingArea?
    var style = MenuStyle() { didSet { needsDisplay = true } }
    override var isOpaque: Bool { false }
    override var acceptsFirstResponder: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override var needsPanelToBecomeKey: Bool { false }

    override init(frame: NSRect) {
        super.init(frame: frame)
        isBordered = false
        focusRingType = .none
        title = buttonTitle
        setAccessibilityLabel(buttonTitle)
        setAccessibilityHelp(localText("将主对话选区加入 Gemini 协作草稿，不自动发送", "Quote the selection in your Gemini draft without sending it"))
        setButtonType(.momentaryChange)
    }
    required init?(coder: NSCoder) { fatalError() }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect],
                                  owner: self, userInfo: nil)
        addTrackingArea(area)
        tracking = area
    }
    override func mouseEntered(with event: NSEvent) { isOver = true }
    override func mouseExited(with event: NSEvent) { isOver = false }
    func resetHover() { isOver = false }
    override func resetCursorRects() {
        if isEnabled { addCursorRect(bounds, cursor: .pointingHand) }
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.clear.setFill()
        dirtyRect.fill(using: .copy)
        let content = style.edge.inner(bounds, separator:style.separator)
        let weight = isEnabled && isHighlighted ? 0.09 : (isOver && isEnabled ? 0.047 : 0)
        let radius = style.radius(bounds.height)
        // Fully transparent pixels can pass clicks through a borderless window.
        let path = style.shape(bounds,radius:radius)
        style.background.setFill()
        path.fill()
        if weight > 0 {
            let wash = style.dark ? NSColor.white : NSColor.black
            wash.withAlphaComponent(weight).setFill()
            path.fill()
        }
        if style.edge != .separate {
            style.rule.setFill()
            let x = style.edge == .right ? bounds.minX : bounds.maxX - style.separator
            NSRect(x:x,y:0,width:style.separator,height:bounds.height).fill()
        }
        style.paintLabel(title,in:content,font:font ?? .systemFont(ofSize:16,weight:.semibold))
    }
}

private final class Decoration: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    // The shadow margin can extend beyond the visible screen. Keep the
    // painted portion aligned with the hit target at the menu bar and dock.
    override func constrainFrameRect(_ frameRect:NSRect, to screen:NSScreen?) -> NSRect { frameRect }
}

final class AskPanel: NSPanel {
    let ask = AskButton(frame: .zero)
    private let plate = PlateView(frame: .zero)
    private let backdrop = Decoration(contentRect:.zero,styleMask:[.borderless,.nonactivatingPanel],
                                      backing:.buffered,defer:false)
    var joined = true
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    var decorationIsPassive: Bool {
        backdrop.ignoresMouseEvents && !backdrop.canBecomeKey && !backdrop.canBecomeMain && !backdrop.hasShadow
    }

    init() {
        super.init(contentRect: .zero, styleMask: [.borderless,.nonactivatingPanel], backing: .buffered, defer: false)
        for panel in [self as NSPanel,backdrop] {
            panel.isReleasedWhenClosed = false
            panel.isOpaque = false
            panel.backgroundColor = .clear
            panel.becomesKeyOnlyIfNeeded = true
            panel.hidesOnDeactivate = false
            panel.level = .floating
            panel.collectionBehavior = [.moveToActiveSpace,.fullScreenAuxiliary,.ignoresCycle,.transient]
            panel.hasShadow = false
            panel.animationBehavior = .none
        }
        backdrop.ignoresMouseEvents = true
        backdrop.setAccessibilityElement(false)
        plate.setAccessibilityElement(false)
        backdrop.contentView = plate
        contentView = ask
    }

    func layout(_ rect: NSRect, bar: SelectionBar, edge: Attachment) {
        let dark = effectiveAppearance.bestMatch(from:[.darkAqua,.aqua]) == .darkAqua
        let style = MenuStyle(edge:edge,separator:bar.separator,dark:dark)
        ask.style = style
        ask.font = bar.font
        ask.title = buttonTitle
        ask.setAccessibilityLabel(buttonTitle)
        ask.isEnabled = true
        ask.resetHover()
        backdrop.appearance = appearance
        plate.style = style
        backdrop.setFrame(rect.insetBy(dx:-PlateView.margin,dy:-PlateView.margin),display:true)
        setFrame(rect,display:true)
    }

    func show(_ anchor: Anchor) -> Bool {
        guard let primary = NSScreen.screens.first else { return false }
        let h = primary.frame.height
        let bar = anchor.bar
        let midpoint = NSPoint(x: bar.frame.midX, y: h - bar.frame.midY)
        guard let screen = NSScreen.screens.first(where: { $0.frame.contains(midpoint) }) else { return false }
        let visible = flipped(screen.visibleFrame, primaryHeight: h)
        let area = visible.intersection(anchor.windowFrame).insetBy(dx: 2,dy: 2)
        let avoid = anchor.selection ?? CGRect(x: anchor.origin.x-5,y: anchor.origin.y-11,width: 10,height: 22)
        guard let frame = bar.place(in: area, avoiding: avoid, joined:joined) else { return false }
        layout(flipped(frame,primaryHeight:h),bar:bar,edge:bar.attachment(of:frame))
        if !isVisible {
            let animate = !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
            alphaValue = animate ? 0 : 1
            backdrop.alphaValue = alphaValue
            backdrop.orderFrontRegardless()
            orderFrontRegardless()
            if animate {
                NSAnimationContext.runAnimationGroup { context in
                    context.duration = 0.075
                    self.backdrop.animator().alphaValue = 1
                    self.animator().alphaValue = 1
                }
            }
        }
        return true
    }

    override func orderOut(_ sender: Any?) {
        super.orderOut(sender)
        backdrop.orderOut(sender)
    }

    func notice(_ message: String) {
        // Hold the same width and seam during pending, successful and error feedback.
        ask.isEnabled = false
        ask.title = message
        ask.setAccessibilityLabel(message)
        ask.needsDisplay = true
        invalidateCursorRects(for:ask)
    }

    #if TEST
    var testBackplate: NSView { plate }
    #endif
}
