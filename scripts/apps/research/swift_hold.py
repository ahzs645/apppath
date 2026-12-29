"""SwiftAnywhere 0.1.0 context menu recognition for the local SwiftUI build.

A plain button inside a context menu used to receive both the long press and
the ordinary tap. Keep quick taps, cancelled touches and drags on their normal
paths. A delayed display frame can also arrive after the finger is lifted.
Menus attached to lazy rows may be registered only during layout.
"""
from pathlib import Path


def _once(source, old, new):
    if source.count(old) != 1:
        raise ValueError("Unexpected SwiftAnywhere context menu or pointer implementation")
    return source.replace(old, new)


def _late_popups(source):
    # Core/ForEach.swift resolves a LazyRowNode only when it enters the
    # viewport. A menu in that row can register after the early popup pass.
    # Keep the original app content so later overlays share the same root
    # as navigation sheets. A second layout can duplicate registrations.
    early = '        if !overlays.isEmpty { rootNode = _SCRootNode(content: rootNode, overlays: overlays) }'
    source = _once(source, early, '        let appContent = rootNode\n' + early)
    end = '        graph.endFrame()'
    return _once(source, end, """        // A lazy view may have registered a menu during measurement
        // or placement. Resolve only those new popups before commit.
        if pi < graph.popups.count {
            while pi < graph.popups.count {
                let popup = graph.popups[pi]()
                pi += 1
                overlays.append(popup)
                popup.place(_scScreenRect, proposal: ProposedViewSize(_scScreenRect.size), safeRect: _scScreenRect)
            }
            // Adopt the placed root's geometry without laying out its
            // content, sheets or previously placed popups a second time.
            let composed = _SCRootNode(content: appContent, overlays: overlays)
            composed.frame = rootNode.frame
            composed.proposal = rootNode.proposal
            composed.safeRect = rootNode.safeRect
            composed.placed = rootNode.placed
            rootNode = composed
            self.rootNode = composed
        }

""" + end)


def hold_source(file: Path, source: str) -> str:
    """Transform the matching SDK source in memory, leaving its checkout intact."""
    if file.parts[-2:] == ("Controls", "Picker.swift"):
        marker = "final class _SCContextMenuInteraction: _SCInteraction {"
        source = _once(source, marker, marker + """
    // The animation callback normally opens the menu while the finger is
    // still down. If it missed the deadline, use the originating event times.
    func consumeHold(_ p: CGPoint, _ start: CGPoint, elapsed: Double) -> Bool {
        if state.open { return true }
        guard press.downAt >= 0, elapsed >= 500,
              hypot(p.x - start.x, p.y - start.y) <= 10 else { return false }
        press.downAt = -1
        _scOpenPopup(state)
        _scHost.haptic("impact")
        return true
    }
""")
        start = "        press.downAt = _scHost.now()"
        return _once(source, start, start + "\n        _scScheduleInvalidate()")
    if file.parts[-2:] == ("Runtime", "Runtime.swift"):
        source = _late_popups(source)
        target = "        // Deliver the tap to the innermost tap-like interaction; cancel the rest."
        return _once(source, target, """        // The context menu owns a completed hold. Cancel the underlying
        // pressed button before it can perform its normal tap action.
        for case let menu as _SCContextMenuInteraction in st.chain {
            if menu.consumeHold(p, st.start, elapsed: t - st.startTime) {
                for i in st.chain { i.pointerCancelled() }
                return
            }
        }
""" + target)
    return source
