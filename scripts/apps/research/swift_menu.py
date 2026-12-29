"""Build a SwiftAnywhere 0.1.0 SwiftUI override for toolbar menus and titles.

Uses the SwiftPM description from a trusted local wasm framework build.
Only the caller's scratch directory is written. Supply the resulting object
to the linker instead of the original SwiftUI.build objects.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess


def menu_rows(source):
    marker = "func _scMenuRowContext("
    reset = "    c.environment[_MenuItemsKey.self] = nil"
    before, found, body = source.partition(marker)
    function, end, rest = body.partition("\n}")
    if not found or not end or function.count(reset) != 1 or "_SCBarIconOnlyKey" in function:
        raise ValueError("Unexpected menu row context. Check the installed SwiftUI version.")
    # A toolbar button can be icon-only. Its popup still needs the original
    # Label to split into an icon, visible title and accessibility label.
    replacement = reset + "\n    c.environment[_SCBarIconOnlyKey.self] = false"
    updated = before + found + function.replace(reset, replacement) + end + rest
    # Picker options can be resolved into concrete layout nodes before
    # the row context runs. Leave the presenting icon in the toolbar, but
    # clear its inherited icon-only style before collecting menu children.
    marker = "    c.environment[_MenuItemsKey.self] = _SCMenuCollector()"
    return once(updated, marker, marker + """
    if c.environment[_SCBarIconOnlyKey.self] {
        c.environment[_SCBarIconOnlyKey.self] = false
        c.environment[_LabelStyleKey.self] = nil
    }""")


def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError("The SwiftUI navigation implementation has changed")
    return source.replace(old, new)


def toolbar_context(source):
    return once(source, '            if kind != .principal {',
                '''            if kind == .principal { c.environment.lineLimit = 1 }
            if kind != .principal {''')


def principal_layout(source):
    """Keep inline titles inside the gap left by the actual control groups."""
    source = once(source, '    var inlineTitleHidden = false',
                  '    var inlineTitleHidden = false\n    var principalHidden = false')
    source = once(source, '        c += principal\n',
                  '        if !principalHidden { c += principal }\n')
    source = once(source, 'for n in leading + trailing + principal where',
                  'for n in leading + trailing + (principalHidden ? [] : principal) where')
    source = once(source, 'glassGroups.append(placeGroup(visibleLeading, x: leadingX, alignTrailing: false, y: top, inset: 4, height: 44))',
                  '''let leftGroup = placeGroup(visibleLeading, x: leadingX, alignTrailing: false, y: top, inset: 4, height: 44)
            glassGroups.append(leftGroup)
            leadingX = leftGroup.0.maxX + 12''')
    # The SDK hides a centered inline title if either button group touches
    # it. Unequal controls (Close / Save history) often leave ample space
    # elsewhere in the bar. Keep the original placement when it already fits.
    overlap = '            inlineTitleHidden = glassGroups.contains { $0.0.insetBy(dx: -4, dy: 0).intersects(t.frame) }'
    source = once(source, overlap, overlap + '''
            if inlineTitleHidden, !screen.inlineLarge, principal.isEmpty, subtitleNode == nil {
                let available = trailingX - leadingX
                if available >= 28 {
                    let proposal = ProposedViewSize(width: available, height: 44)
                    let size = t.sizeThatFits(proposal)
                    let x = max(leadingX, min(frame.midX - size.width / 2, trailingX - size.width))
                    let rect = CGRect(x: x, y: t.frame.minY, width: size.width, height: size.height)
                    if size.width <= available + 0.5, size.height <= 44.5,
                       !glassGroups.contains(where: { $0.0.insetBy(dx: -4, dy: 0).intersects(rect) }) {
                        t.place(rect, proposal: proposal, safeRect: safeRect)
                        inlineTitleHidden = false
                    }
                }
            }''')
    return once(source, '''        if !principal.isEmpty {
            let row = principal[0]
            let q = ProposedViewSize(width: frame.width - 160, height: 44)
            let s = row.sizeThatFits(q)
            row.place(CGRect(x: frame.midX - s.width / 2, y: top + (44 - s.height) / 2, width: s.width, height: s.height), proposal: q, safeRect: safeRect)
        }''', '''        principalHidden = false
        if let row = principal.first {
            let available = max(0, trailingX - leadingX)
            let q = ProposedViewSize(width: min(max(0, frame.width - 160), available), height: 44)
            let s = row.sizeThatFits(q)
            let left = max(leadingX, min(frame.midX - s.width / 2, trailingX - s.width))
            let rect = CGRect(x: left, y: top + (44 - s.height) / 2, width: s.width, height: s.height)
            principalHidden = available < 28 || s.width > available + 0.5 || s.height > 44.5
                || glassGroups.contains { $0.0.insetBy(dx: -4, dy: 0).intersects(rect) }
            if !principalHidden { row.place(rect, proposal: q, safeRect: safeRect) }
        }''')


def with_menu_objects(paths, replacement):
    """Keep the SDK's link order and include the rebuilt module exactly once."""
    if not replacement.is_file() or replacement.stat().st_size == 0:
        raise ValueError("Missing compiled SwiftUI override")
    result, count = [], 0
    for path in paths:
        if Path(path.strip('"')).parent.name == "SwiftUI.build" and path.endswith('.o'):
            if not count:
                result.append(str(replacement.resolve()))
            count += 1
        else:
            result.append(path)
    if not count:
        raise ValueError("No SwiftUI objects in this link plan")
    return result


def build(shot, work, fit_titles=True, export_ids=False):
    if work.is_relative_to(shot) or shot.is_relative_to(work):
        raise ValueError("Select a separate build directory")
    release = shot / "repo/.build/dev/fw/_scratch/wasm32-unknown-wasip1/release"
    description = json.loads((release / "description.json").read_text())
    recipe, = [c for c in description["swiftCommands"].values() if c["moduleName"] == "SwiftUI"]
    work.mkdir(parents=True, exist_ok=True)
    sources = list(recipe["sources"])
    overrides = {"/Controls/Menu.swift": menu_rows}
    if fit_titles:
        from swift_hold import hold_source
        overrides.update({"/Navigation/Navigation.swift": principal_layout,
                          "/Navigation/ToolbarOverflow.swift": toolbar_context})
        for suffix in ("/Controls/Picker.swift", "/Runtime/Runtime.swift"):
            overrides[suffix] = lambda source, path=Path(suffix): hold_source(path, source)
    if export_ids:
        from swift_ax import snapshot
        runtime = "/Runtime/Runtime.swift"
        previous = overrides.get(runtime, lambda source: source)
        overrides[runtime] = lambda source: snapshot(previous(source))
    for suffix, transform in overrides.items():
        index, = [i for i, file in enumerate(sources) if file.endswith(suffix)]
        target = work / Path(suffix).name
        target.write_text(transform(Path(sources[index]).read_text()))
        sources[index] = str(target)

    flags = list(recipe["otherArguments"])
    if "-whole-module-optimization" not in flags or "-DSC_WASM" not in flags:
        raise ValueError("Expected the SwiftAnywhere release recipe for WASM")
    for flag in ("-emit-objc-header-path", "-num-threads"):
        i = flags.index(flag)
        del flags[i:i+2]
    for flag in ("-serialize-diagnostics", "-emit-objc-header", "-parseable-output"):
        flags.remove(flag)
    flags[flags.index("-module-cache-path") + 1] = str(work / "modules")
    tmp = work / "SwiftUI.next.o"
    tool = shot / "toolchain/usr/bin/swiftc"
    command = [str(tool), "-module-name", "SwiftUI", "-c", "-I", recipe["importPath"],
               *flags, *sources, "-o", str(tmp)]
    print(f"Compiling {len(sources)} SwiftUI files for WASM", flush=True)
    subprocess.run(command, check=True, cwd=work,
                   env=dict(os.environ, HOME=str(work), TMPDIR=str(work),
                            SDKROOT=str(shot / "sysroot")))
    target = work / "SwiftUI.o"
    tmp.replace(target)
    print("Ready", target, target.stat().st_size, "bytes", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shot", required=True, type=Path)
    parser.add_argument("--work", required=True, type=Path)
    parser.add_argument("--menu-only", action="store_true", help="Skip principal title and long press fixes")
    parser.add_argument("--identifiers", action="store_true",
                        help="Read app-local layout identifiers in the AX snapshot. Use with swift_ax_build.py.")
    options = parser.parse_args()
    build(options.shot.resolve(), options.work.resolve(), not options.menu_only, options.identifiers)
