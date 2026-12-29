"""Build extra free symbol glyphs in SwiftAnywhere's own symbol-pack format.

Install fonttools and unpack @phosphor-icons/core@2.1.1 under work/phosphor.
The generated JSON is a local build input. Include the Phosphor MIT notice.
"""
import argparse
import importlib.util
import json
from pathlib import Path

# Choose icons by function. Apple's unbundled fonts and drawings aren't used.
choices = {
    'rectangle.stack': 'cards',
    'square.stack.3d.up': 'stack',
    'rectangle.and.text.magnifyingglass': 'file-magnifying-glass',
    'camera.viewfinder': 'camera',
    'hand.draw': 'hand-swipe-right',
    'circle.hexagongrid': 'dots-nine',
    'clock.arrow.circlepath': 'clock-counter-clockwise',
    'storefront': 'storefront',
    'safari': 'compass',
    'plus.rectangle.on.rectangle': 'stack-plus',
    'barcode.viewfinder': 'barcode',
    'qrcode.viewfinder': 'qr-code',
    'viewfinder': 'scan',
    'text.viewfinder': 'scan',
    'rectangle.grid.2x2': 'squares-four',
    'square.grid.3x3': 'grid-nine',
    'rectangle.portrait.on.rectangle.portrait': 'cards-three',
    'rectangle.portrait.on.rectangle.portrait.angled': 'cards-three',
    'heart.slash': 'heart-break',
    'rectangle.portrait': 'device-mobile',
    'rectangle.portrait.and.arrow.forward': 'sign-out',
    'cart.badge.plus': 'shopping-cart',
    'camera.aperture': 'aperture',
    'flashlight.off': 'flashlight',
    'flashlight.on': 'flashlight',
    'tablecells': 'table',
    'key.viewfinder': 'key',
    'dollarsign.circle': 'currency-circle-dollar',
    'rectangle.stack.badge.plus': 'stack-plus',
    'link.badge.plus': 'link',
    'line.3.horizontal.decrease.circle': 'funnel',
    'questionmark.folder': 'folder-dashed',
    'ellipsis': 'dots-three',
    'heart.badge.plus': 'list-heart',
    'sparkles.rectangle.stack': 'stack',
    'shippingbox': 'package',
    'shippingbox.and.arrow.backward': 'box-arrow-up',
    'chart.xyaxis.line': 'chart-line-up',
    'wifi.exclamationmark': 'wifi-x',
    'wifi.slash': 'wifi-slash',
    'chart.line.text.clipboard': 'clipboard-text',
    'checklist': 'list-checks',
    'checkmark.shield': 'shield-check',
    'divide.circle': 'divide',
    'externaldrive.badge.wifi': 'network',
    'folder.badge.questionmark': 'folder-dashed',
    'keyboard.badge.ellipsis': 'keyboard',
    'person.2.badge.plus': 'user-plus',
    'rectangle.stack.badge.person.crop': 'identification-badge',
    'square.grid.3x3.square': 'grid-nine',
    'folder.badge.gearshape': 'folder-open',
    'square.and.arrow.up.circle': 'export',
    'wrench.and.screwdriver': 'wrench',
    'speedometer': 'speedometer',
    'internaldrive': 'hard-drive',
    'arrow.triangle.branch': 'git-branch',
    'rotate.right': 'arrow-clockwise',
    'bolt.badge.clock': 'lightning',
    'camera.badge.clock': 'camera-rotate',
    'number.square': 'hash-straight',
    'textformat.size.smaller': 'text-aa',
    'textformat.abc': 'text-aa',
    'clock.badge.exclamationmark': 'clock-countdown',
    'arrow.down.doc': 'file-arrow-down',
    'arrow.up.doc': 'file-arrow-up',
    'calendar.badge.clock': 'calendar-dot',
    'character.book.closed': 'book-bookmark',
    'heart.text.square': 'list-heart',
    '0.5.circle': 'circle-half',
    '1.circle': 'number-circle-one',
    '2.circle': 'number-circle-two',
    'rectangle.stack.badge.minus': 'stack-minus',
    'photo.on.rectangle.angled': 'images',
    'testtube.2': 'test-tube',
    'sparkle': 'sparkle',
    'ladybug': 'bug',
    'record.circle': 'record',
    'film.stack': 'film-strip',
    'square.and.arrow.up.on.square': 'export',
    'exclamationmark.shield': 'shield-warning',
    'iphone.and.arrow.forward': 'device-mobile',
    'doc.badge.plus': 'file-plus',
    'rectangle.dashed': 'selection',
    'text.alignleft': 'text-align-left',
    'xmark.octagon': 'x-circle',
    'suit.club': 'club',
    # Standalone sign-in, lock, scanner and review forms aren't visible
    # to the normal dashboard walk. Use the same open glyphs there.
    'person.crop.circle.badge.checkmark': 'user-circle-check',
    'person.crop.circle.badge.exclamationmark': 'warning-circle',
    'questionmark.app.dashed': 'question',
    'questionmark.square.dashed': 'question',
    'hand.tap': 'hand-tap',
    'touchid': 'fingerprint',
    'lock.open': 'lock-open',
    'shield': 'shield',
    'chart.bar.xaxis': 'chart-bar',
    'chart.bar.doc.horizontal': 'chart-bar-horizontal',
    'point.3.connected.trianglepath.dotted': 'graph',
    'arrow.clockwise.circle': 'arrow-clockwise',
    'circle.dashed': 'circle-dashed',
    'arrow.up.right.square': 'arrow-square-out',
    'arrow.down.right.and.arrow.up.left': 'arrows-in-simple',
    'coloncurrencysign.arrow.trianglehead.2.clockwise.rotate.90': 'arrows-clockwise',
    'crop': 'crop',
    'doc.badge.ellipsis': 'file-text',
    'icloud.slash': 'cloud-slash',
    'list.bullet.rectangle': 'list-bullets',
    'photo.badge.minus': 'minus-square',
    'photo.badge.plus': 'plus-square',
    'photo.slash': 'image-broken',
    'rectangle': 'rectangle',
    'rectangle.on.rectangle.angled': 'cards',
    'rectangle.portrait.slash': 'device-mobile-slash',
    'square.stack.3d.up.trianglebadge.exclamationmark': 'warning',
}

def build(source, assets):
    spec = importlib.util.spec_from_file_location('free_symbols', source / 'Tools/symbols/build_free_icons.py')
    converter = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(converter)
    glyphs = {}
    for name, icon in choices.items():
        glyphs[name] = {key: converter.entry(assets / weight / (icon + ('-' + weight if weight != 'regular' else '') + '.svg'))
                        for key, weight in converter.WEIGHTS}
        glyphs[name+'.fill'] = {'regular': converter.entry(assets / 'fill' / (icon+'-fill.svg'))}
    # The selected ellipsis remains three dots in the tab bar. The
    # Phosphor filled cutout has an additional enclosing capsule.
    glyphs['ellipsis.fill'] = glyphs['ellipsis']
    return glyphs


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source', type=Path, default=Path('.runtimes/exploration/SwiftAnywhere'))
    cli.add_argument('--assets', type=Path, default=Path('.runtimes/exploration/work/phosphor/package/assets'))
    cli.add_argument('--out', type=Path, default=Path('dist/new/free-icons.json'))
    opt = cli.parse_args()
    result = build(opt.source, opt.assets)
    opt.out.write_text(json.dumps(result, separators=(',', ':'))+'\n')
    print(len(result), 'Phosphor glyphs')
