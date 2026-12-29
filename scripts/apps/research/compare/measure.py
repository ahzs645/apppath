"""Audit live comparison frames on each supplied WebP's own pixel grid.

Use after test.js at 2x. Exclude only the shell's rounded outline. Report
per-region colour errors and individual label bounds in iPhone points.
These are visual measurements of static samples, never test coverage.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = (402, 874)
AREAS = {
    'groceries': {
        'status': (36, 0, 373, 58),
        'navigation': (0, 58, 402, 105),
        'title + count': (16, 118, 160, 180),
        'entry': (15, 186, 387, 241),
        'list rows': (18, 252, 134, 379),
        'keyboard': (0, 544, 402, 874),
    },
    'chats': {
        'navigation': (10, 56, 391, 112),
        'search': (10, 114, 391, 168),
        'avatars': (14, 175, 79, 781),
        'messages': (84, 175, 390, 781),
        'tab bar and underlying rows': (10, 783, 394, 858),
    },
}
GLYPHS = {
    'groceries': {
        'time': (45, 20, 100, 45),
        'navigation title': (148, 69, 248, 95),
        'large title': (16, 119, 155, 151),
        'item count': (15, 156, 76, 181),
        'Oat milk': (14, 255, 92, 289),
        'Coffee beans': (14, 297, 128, 335),
        'Peaches': (14, 341, 93, 375),
        'suggestion': (20, 558, 117, 590),
        'keyboard q': (9, 606, 39, 638),
        'keyboard 123': (30, 766, 82, 798),
    },
    'chats': {
        'title': (161, 70, 251, 101),
        'Edit': (22, 70, 67, 101),
        'search': (153, 125, 250, 156),
        **{f'name {n+1}': (80, 181+n*76, 255, 204+n*76) for n in range(8)},
        **{f'preview {n+1}': (80, 205+n*76, 300, 226+n*76) for n in range(8)},
    },
}


def keyboxes():
    for row, (letters, first, step) in enumerate([
        ('qwertyuiop', 23.5, 39.45),
        ('asdfghjkl', 43.5, 39.4),
        ('zxcvbnm', 82.5, 39.5),
    ]):
        for col, letter in enumerate(letters):
            if letter == 'q':
                continue
            x, y = first+step*col, 619+54*row
            yield f'keyboard {letter}', (x-15, y-16, x+15, y+16)


# Include light text on saturated backgrounds, low-contrast hints and
# variable-pitch labels. Keep the original 29 baselines separately legible.
DETAIL = {
    'groceries': {
        'placeholder': (28, 199, 163, 226),
        'Add': (324, 199, 371, 229),
        **dict(keyboxes()),
    },
    'chats': {
        **{f'date {i+1}': (342, 183+i*76, 389, 204+i*76) for i in range(8)},
        **{f'avatar {i+1}': (22, 200+i*76, 70, 226+i*76) for i in range(8)},
        **{f'tab {s}': (35+i*88, 830, 101+i*88, 845)
           for i, s in enumerate(['Contacts', 'Calls', 'Chats', 'Settings'])},
    },
}


def components(im, rect, factor, name):
    x, y, end_x, end_y = [round(c*factor) for c in rect]
    sample = im[y:end_y, x:end_x]
    if name.startswith('avatar ') or name == 'Add':
        ink = sample.min(axis=-1) > 212
    elif name == 'placeholder':
        ink = sample.mean(axis=-1) < 209
    else:
        ink = sample.mean(axis=-1) < 172
    rows, cols = np.nonzero(ink)
    if not rows.size:
        raise ValueError(f'Empty label at {rect}')
    return np.array([cols.min()+x, rows.min()+y, np.ptp(cols)+1, np.ptp(rows)+1])


def scores(actual, reference, selector):
    difference = np.abs(actual.astype(float)[selector]-reference[selector])
    return {
        'mean_absolute_channel_error': round(float(difference.mean()), 3),
        'p95_channel_error': round(float(np.percentile(difference, 95)), 2),
        'pixels': len(difference),
    }


def metrics(scene, directory, captures):
    reference = Image.open(directory/(scene+'.webp')).convert('RGB')
    actual = Image.open(captures/(scene+'-live.png')).convert('RGB')
    if actual.size != (804, 1748):
        raise ValueError(f'{scene} requires a 402 × 874 pt frame at 2x, got {actual.size}')
    actual = actual.resize(reference.size, Image.Resampling.LANCZOS)
    factor = reference.width/SIZE[0]
    actual, reference = map(np.array, (actual, reference))
    y, x = np.ogrid[:actual.shape[0], :actual.shape[1]]
    x, y = (x + .5)/factor, (y + .5)/factor
    dx, dy = np.maximum(0, np.abs(x-201)-145), np.maximum(0, np.abs(y-437)-381)
    mask = dx**2 + dy**2 < 55**2
    areas = {'frame': scores(actual, reference, mask)}
    for label, (left, top, right, bottom) in AREAS[scene].items():
        subset = (x >= left) & (y >= top) & (x < right) & (y < bottom)
        areas[label] = scores(actual, reference, mask & subset)
    labels = {}
    for label, bounds in (GLYPHS[scene] | DETAIL[scene]).items():
        a = components(actual, bounds, factor, label)
        b = components(reference, bounds, factor, label)
        labels[label] = {
            'reference_pt': np.round(b/factor, 2).tolist(),
            'live_pt': np.round(a/factor, 2).tolist(),
            'delta_px': (a-b).tolist(),
        }
    deltas = np.abs([value['delta_px'] for value in labels.values()])
    core = np.abs([labels[name]['delta_px'] for name in GLYPHS[scene]])
    print(scene, 'max |x, y, w, h| difference in reference pixels',
          np.max(deltas, axis=0).tolist(), 'across', len(labels), 'labels')
    print('mean absolute error per RGB channel, 0 to 255',
          {k: v['mean_absolute_channel_error'] for k, v in areas.items()})
    return {
        'reference_pixels': [actual.shape[1], actual.shape[0]],
        'areas': areas, 'labels_xywh': labels,
        'original_sample_count': len(core),
        'original_max_component_difference_px': int(core.max()),
        'max_component_difference_px': int(deltas.max()),
        'mean_component_difference_px': round(float(deltas.mean()), 3),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reference', type=Path, default=Path('dist/new/reference'))
    parser.add_argument('--captures', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    captures = args.captures or args.reference/'compare'
    report = {scene: metrics(scene, args.reference, captures) for scene in AREAS}
    (captures/'measurements.json').write_text(json.dumps(report, indent=2)+'\n')
    if args.check:
        for scene, value in report.items():
            assert value['max_component_difference_px'] <= 1, scene
            assert value['mean_component_difference_px'] <= 1, scene


if __name__ == '__main__':
    main()
