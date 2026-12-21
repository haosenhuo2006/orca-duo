import AppKit

let application = NSApplication.shared
application.setActivationPolicy(.accessory)
let owner = Agent()
application.delegate = owner
application.run()
