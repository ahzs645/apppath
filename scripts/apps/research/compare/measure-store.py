"""Compare live and native columns captured together by test-store.js.

Both visible screens are read on the 440 x 956 CSS point grid. Compute
unshifted colour errors across each screen. Separately find the best
integer overlap for predeclared regions. With --device, sample the full
resolution capture and convert measured shifts to fractions of a point.
A zero offset says nothing about glyph shapes or pixel equality. No image
from Apple is bundled with AppPath.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

# Release geometry for both listings, in iPhone points. Include regions
# that change with live data and controls in addition to plain text.
regions = {
    'explorer': {
        'header': (10, 66, 430, 114), 'legend': (12, 122, 143, 333),
        'central markers': (68, 384, 363, 751), 'tabs': (20, 872, 420, 936),
    },
    'parks': {
        'header': (10, 66, 430, 114), 'park boundary': (92, 175, 367, 405),
        'navigation': (26, 467, 414, 517), 'park details': (43, 565, 355, 683),
        'guide': (42, 703, 386, 761), 'notes': (43, 780, 280, 911),
    },
    'measure': {
        'park': (92, 355, 414, 749), 'label': (18, 833, 244, 863),
        'tools': (12, 871, 428, 923),
    },
    'maps': {
        'title': (179, 68, 259, 105), 'current map': (20, 125, 417, 225),
        'around town': (20, 245, 417, 506), 'environment': (20, 527, 417, 791),
        'tabs': (20, 872, 420, 936),
    },
    'loop': {
        'map': (74, 165, 358, 427), 'header': (28, 469, 412, 518),
        'position': (26, 539, 414, 575), 'distance': (44, 606, 397, 679),
        'loop summary': (43, 709, 397, 806), 'trails': (44, 830, 395, 865),
    },
    'tcger-dashboard': {
        'title': (15, 113, 221, 163), 'overview': (16, 185, 424, 403),
        'cards': (16, 437, 424, 797), 'tabs': (20, 872, 420, 936),
    },
    'tcger-collections': {
        'search': (20, 167, 420, 218), 'controls': (16, 230, 424, 271),
        'library': (16, 300, 424, 478), 'cards': (16, 486, 424, 853),
    },
    'tcger-binder': {
        'toolbar': (17, 77, 422, 132), 'search': (20, 135, 412, 184),
        'heading': (16, 234, 344, 305), 'totals': (16, 322, 424, 414),
        'rows': (16, 459, 424, 930),
    },
    'tcger-sets': {
        'search': (20, 167, 420, 218), 'first group': (16, 312, 424, 452),
        'sets': (16, 465, 424, 817), 'tabs': (20, 872, 420, 936),
    },
    'tcger-wishlists': {
        'search': (20, 167, 420, 218), 'list': (20, 228, 420, 381),
        'labels': (30, 242, 228, 370), 'progress': (319, 242, 383, 371),
    },
}


def measure(left, right, rect, scale=1):
    x1, y1, x2, y2 = [v * scale for v in rect]
    ref = left[y1:y2, x1:x2]
    def difference(dx, dy):
        return float(np.abs(right[y1+dy:y2+dy, x1+dx:x2+dx] - ref).mean())
    best = min((difference(x, y), abs(x)+abs(y), x, y)
               for y in range(-8, 9) for x in range(-5, 6))
    shift = best[2:] if scale == 1 else [round(i/scale, 3) for i in best[2:]]
    return {'rect': rect, 'mae': round(difference(0, 0), 3), 'bestShift': shift,
            'alignedMae': round(best[0], 3)}


def read_pair(path, key, device=False):
    record = json.loads((path / (key+'.json')).read_text())
    source_size = [1284, 2778] if key.startswith('tcger-') else [1320, 2868]
    assert record['reference'] == source_size and record['font'] == 'sf-pro', key
    scale = record['scale'] if device else 1
    if device and scale not in (2, 3):
        raise ValueError('Use STORE_SCALE=2 or 3 for a device-pixel capture')
    page = np.asarray(Image.open(path / (key+('-device.png' if device else '.png'))).convert('RGB'), dtype=np.int16)
    assert page.shape == (1230*scale, 1190*scale, 3)
    def screen(rect):
        x, y = [round(i * scale) for i in rect[:2]]
        return page[y:y+956*scale, x:x+440*scale]
    left = screen(record.get('source', [118, 180]))
    right = screen(record.get('frame', [632, 180]))
    assert left.shape == right.shape == (956*scale, 440*scale, 3)
    for screen_pixels in (left, right):
        interior = screen_pixels[56*scale:-56*scale:scale, 20*scale:-20*scale:scale]
        assert np.ptp(interior) > 100 and interior.std() > 10, f'Empty screen for {key}'
    return left, right, scale


def compare(path, key, device=False):
    left, right, scale = read_pair(path, key, device)
    difference = np.abs(left-right)
    return {
        'scale': scale,
        'mae': round(float(difference.mean()), 3),
        'p95': float(np.percentile(difference, 95)),
        'identical': bool(np.array_equal(left, right)),
        'regions': {name: measure(left, right, rect, scale) for name, rect in regions[key].items()},
    }


def run():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('pgmaps', type=Path)
    cli.add_argument('tcger', nargs='?', type=Path)
    cli.add_argument('--out', type=Path)
    cli.add_argument('--device', action='store_true')
    cli.add_argument('--check', action='store_true',
                     help='Check placement within one point and mean absolute colour error below 8/255.')
    args = cli.parse_args()
    results = {}
    for key in regions:
        folder = args.tcger if args.tcger and key.startswith('tcger-') else args.pgmaps
        result = results[key] = compare(folder, key, args.device)
        print(key, result['mae'], '   '.join(
            name+' '+str(tuple(r['bestShift'])) for name, r in result['regions'].items()
            if any(r['bestShift'])))
    deltas = [max(map(abs, r['bestShift'])) for s in results.values() for r in s['regions'].values()]
    summary = {'screens': len(results), 'regions': len(deltas),
               'exactPlacement': deltas.count(0), 'withinOnePoint': sum(i <= 1 for i in deltas),
               'identicalScreens': sum(r['identical'] for r in results.values())}
    print(summary)
    target = args.out or args.pgmaps/('device-measurements.json' if args.device else 'measurements.json')
    target.write_text(json.dumps({'method': __doc__, 'summary': summary, 'screens': results}, indent=2)+'\n')
    if args.check:
        for key, screen in results.items():
            if screen['mae'] >= 8:
                cli.error(f'{key} has a mean colour error of {screen["mae"]}')
            for region, metric in screen['regions'].items():
                if max(map(abs, metric['bestShift'])) > 1:
                    cli.error(f'{key} {region} moved by {metric["bestShift"]} pt')


if __name__ == '__main__':
    run()
