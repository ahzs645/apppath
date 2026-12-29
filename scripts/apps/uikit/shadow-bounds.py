"""Keep SwiftUIWeb's cached WebGL resolve texture clear over the blur kernel.

Apply to the disposable, pinned mobile-uikit build only. Check both anchors
so a change in the upstream blur radius cannot silently invalidate this fix.
"""
from pathlib import Path
import sys

path = Path(sys.argv[1])
src = path.read_text()
old_resolve = '        resolve(g.target, r);'
old_region = '          const sr = clampInts(r, W, H, Math.ceil(sigma * 3) + 1);'
resolve = '''        // AppPath: the shadow reads outside the current group's painted box.
        // Resolve the transparent padding too, before sampling this reused target.
        const shadowRegion = g.shadow
          ? clampInts(r, W, H, Math.ceil(3 * g.shadow.radius * g.shadow.spread) + 1)
          : r;
        resolve(g.target, shadowRegion);'''
region = '          const sr = shadowRegion;'
if src.count(resolve) != 1 or src.count(region) != 1:
    if src.count(old_resolve) != 1 or src.count(old_region) != 1:
        sys.exit('Check the SwiftUIWeb shadow and resolve regions before rebuilding')
    src = src.replace(old_resolve, resolve).replace(old_region, region)

# On WebKit ports without compositor blur, let the bar draw its small strip
# before the GL back buffer is discarded. Other browsers have no listener.
for renderer, canvas in [('2d', 'canvas'), ('webgl', 'canvas.nextElementSibling')]:
    anchor = f"info.lastMs = ms; info.using = '{renderer}';"
    sample = f'{anchor} window.appPathBarFrame?.({canvas});'
    if src.count(anchor) != 1:
        sys.exit(f'Check the SwiftUIWeb {renderer} frame callback before rebuilding')
    if sample not in src:
        src = src.replace(anchor, sample)
if path.read_text() != src:
    path.write_text(src)
