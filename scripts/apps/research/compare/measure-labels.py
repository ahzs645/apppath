"""Check glyph placement and contrast of individual elements on the release screens.

Use STORE_SCALE=3 with test-store.js in Chromium and WebKit. Rectangles
are in iPhone points. Exclude changing trail counts,
map tiles, and other controls that do not have comparable text. Bounding boxes
are thresholded ink extents, not typographic advances. Report relative total
ink in a matching crop to flag missing strokes and obvious weight changes.
For tinted labels report both blue minus red and BT.601 luma. Edge
antialiasing and chroma subsampling can change those estimates independently.
Where the top and bottom margins clear the text, also estimate local luma
from both edges of each column to account for translucent backgrounds.
"""
import argparse
import importlib
import json
from pathlib import Path

import numpy as np

paired = importlib.import_module('measure-store')
# x1, y1, x2, y2 and optional foreground. Distinguish blue icons and
# light type from a white background in the dark and tinted surfaces.
labels = {
    'explorer': {
        'Explorer': (116, 71, 223, 92), 'Map layers': (19, 130, 112, 161),
        'Food': (40, 171, 93, 198), 'Parks': (40, 203, 93, 228),
        'Trails': (40, 234, 93, 260), 'Amenities': (40, 267, 106, 292),
        'Stops': (40, 299, 94, 320),
    },
    'parks': {
        'Parks & Trails': (115, 69, 238, 91),
        'sheet title': (145, 478, 295, 506),
        'Search': (334, 478, 408, 506, 'blue'),
        'Cottonwood Island Park': (41, 567, 275, 592), 'Nature Park': (42, 592, 151, 613, 'secondary'),
        'Directions': (72, 637, 169, 657),
        'Park guide': (73, 710, 193, 735), 'Field notes': (40, 781, 184, 807, 'secondary'),
        'Add field note': (42, 825, 170, 851), 'Add photo and markup': (43, 875, 249, 902),
    },
    'measure': {
        'Parks & Trails': (56, 70, 211, 91), 'survey': (20, 839, 226, 862),
        'Next': (94, 881, 173, 912, 'white'), 'Edit': (236, 886, 272, 908), 'Undo': (319, 886, 366, 908),
    },
    'maps': {
        'Maps': (177, 68, 264, 103),
        'Current map': (30, 119, 171, 153, 'secondary'), 'Explorer': (84, 165, 208, 194),
        'description': (84, 194, 380, 218, 'secondary'), 'Around town': (34, 238, 169, 275, 'secondary'),
        'Food Safety': (30, 350, 134, 378), 'Parks & Trails': (161, 350, 282, 378),
        'Transit': (304, 350, 402, 378), 'EV Chargers': (29, 467, 141, 492),
        'Projects': (166, 467, 273, 492), 'Environment': (30, 526, 188, 553, 'secondary'),
        'Air Quality': (38, 634, 133, 662), 'Heat & Shade': (164, 634, 274, 662),
        'Drinking water': (300, 634, 409, 662),
        'Flood': (38, 751, 131, 777), 'Drought': (164, 751, 278, 777), 'Monitoring': (301, 751, 407, 777),
    },
    'loop': {
        'Sample loops': (113, 74, 266, 107, 'white'), 'Legend': (52, 131, 107, 157, 'white'),
        'Plan a loop': (156, 478, 285, 509, 'white'), 'My location': (75, 544, 194, 572, 'white'),
        'Map centre': (256, 544, 375, 572, 'white'),
        'Distance': (92, 610, 178, 634, 'white'), 'Time': (278, 610, 333, 634, 'white'),
        '3.0 km': (332, 643, 400, 674, 'white'),
        'Loop 1': (97, 715, 180, 739, 'white'), 'Loop 2': (272, 715, 338, 739, 'white'),
        'summary': (42, 750, 190, 773, 'white'), 'Clear': (346, 777, 397, 805, 'white'),
        '3 trails': (42, 834, 138, 864, 'white'),
    },
    'tcger-dashboard': {
        'Dashboard': (15, 116, 235, 165), 'Overview': (10, 175, 160, 208),
        'BINDERS': (58, 225, 160, 251, 'secondary'), '2': (20, 254, 71, 290),
        'UNIQUE CARDS': (266, 225, 400, 251, 'secondary'), '9': (230, 254, 268, 290),
        'TOTAL COPIES': (58, 319, 181, 342, 'secondary'), '12': (20, 348, 81, 383),
        'EST. VALUE': (266, 319, 363, 342, 'secondary'), 'value': (230, 348, 392, 383),
        'Recent Binders': (12, 401, 219, 433), 'Favorites Binder': (54, 452, 227, 481),
        'Trade Binder': (54, 635, 216, 666),
    },
    'tcger-collections': {
        'Binders': (15, 116, 215, 165), 'Search binders': (56, 174, 213, 209, 'secondary'),
        'Last Opened': (56, 236, 161, 268, 'blue'), 'Add': (376, 241, 413, 265, 'white'),
        'Unsorted Library': (54, 310, 236, 345), 'Favorites Binder': (54, 496, 236, 534),
        'Trade Binder': (54, 684, 236, 720),
    },
    'tcger-binder': {
        'Done': (29, 86, 88, 119, 'blue'), 'Select': (242, 86, 310, 119, 'blue'),
        'Edit': (322, 86, 370, 119, 'blue'), 'Search cards': (56, 140, 314, 176, 'secondary'),
        'Favorites Binder': (12, 238, 281, 279), 'description': (12, 283, 336, 307, 'secondary'),
        'TOTAL VALUE': (58, 334, 152, 363, 'secondary'), 'value': (22, 364, 198, 399),
        'CARDS': (266, 334, 378, 363, 'secondary'), '7': (229, 364, 262, 399),
        'Black Lotus': (113, 474, 266, 510), 'Blue-Eyes White Dragon': (113, 627, 344, 663),
        'Charizard ex': (113, 775, 260, 805),
    },
    'tcger-sets': {
        'Sets': (15, 116, 170, 165), 'Search sets': (56, 174, 214, 209, 'secondary'),
        'Yu-Gi-Oh!': (38, 310, 186, 342, 'secondary'), 'Starter Deck': (24, 361, 259, 387),
        'Magic': (38, 475, 239, 507, 'secondary'), 'Double Masters': (24, 524, 208, 546),
        'Limited Edition Alpha': (24, 623, 245, 646), 'Magic 2010': (24, 722, 194, 745),
        'Pokémon': (38, 828, 162, 860, 'secondary'),
    },
    'tcger-wishlists': {
        'Wishlists': (15, 116, 205, 165), 'Search wishlists': (56, 174, 247, 208, 'secondary'),
        'Want List': (59, 238, 191, 269), 'Grails': (59, 316, 187, 344),
        '3 cards': (59, 269, 200, 290, 'secondary'), '1 cards': (59, 346, 200, 365, 'secondary'),
    },
}


# The tab labels are small enough for a one-point baseline error to be
# noticeable. Test text in every selection state, separately from the icon.
for selection, tab in enumerate(['dashboard', 'collections', 'sets', 'wishlists']):
    for column, caption in enumerate(['Home', 'Collections', 'Sets', 'Wishlists', 'More']):
        mid = round(32+(column+.5)*(440-64)/5)
        style = 'blue' if selection == column else 'plain'
        labels['tcger-'+tab]['tab '+caption] = (mid-33, 912, mid+33, 927, style)


def bounds(im, rect, scale, *, luma=False, local=False):
    x, y, xmax, ymax = [v*scale for v in rect[:4]]
    style = rect[4] if len(rect)>4 else 'plain'
    crop = im[y:ymax, x:xmax, :]
    if luma:
        mono = .299*crop[...,0] + .587*crop[...,1] + .114*crop[...,2]
    elif style == 'blue':
        mono = crop[...,2] - crop[...,0]
    else:
        mono = crop.mean(axis=-1)
    positive = style == 'white' or (style == 'blue' and not luma)
    if local:
        pad=round(8 * scale / 3)
        backdrop=np.linspace(np.median(mono[:pad],axis=0), np.median(mono[-pad:],axis=0), len(mono))
    else:
        backdrop=np.median(mono)
    ink = (mono - backdrop) * (1 if positive else -1)
    peak = np.quantile(ink,.999)
    if peak < 42:
        raise ValueError(f'Low contrast at {rect} ({peak})')
    norm = np.clip(ink / peak, 0, 1)
    row, col = np.nonzero(norm>.45)
    if len(row) <= 8:
        raise ValueError(f'Missing text at {rect}')
    return np.array([col.min()+x, row.min()+y, np.ptp(col)+1, np.ptp(row)+1]), float(norm[norm>.125].sum()), float(peak)


def margins_clear(box, rect, scale):
    top = box[1] - rect[1] * scale
    bottom = rect[3] * scale - box[1] - box[3]
    return min(top, bottom) >= round(8 * scale / 3) + 1


def evaluate(folder, key, device=True):
    ll, rr, scale = paired.read_pair(folder,key,device)
    result={}
    for name,rect in labels[key].items():
        ref, rf, rc = bounds(ll,rect,scale)
        seen, sf, sc = bounds(rr,rect,scale)
        first, ref_luma, _ = bounds(ll,rect,scale,luma=True)
        second, live_luma, _ = bounds(rr,rect,scale,luma=True)
        delta = (seen - ref) / scale
        result[name]={
            'rect': rect[:4], 'scale': scale, 'reference': ref.tolist(),
            'live': seen.tolist(), 'differencePt': delta.round(3).tolist(),
            'relativeInk': round(sf/rf,3), 'relativeContrast': round(sc/rc,3),
            'blue': rect[-1] == 'blue', 'relativeLumaInk': round(live_luma/ref_luma,3),
        }
        if all(margins_clear(box,rect,scale) for box in [ref,seen,first,second]):
            _, ref_local, _ = bounds(ll,rect,scale,luma=True,local=True)
            _, live_local, _ = bounds(rr,rect,scale,luma=True,local=True)
            result[name]['relativeLocalInk'] = round(live_local/ref_local,3)
    return result


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('pgmaps',type=Path)
    p.add_argument('tcger',type=Path,nargs='?')
    p.add_argument('--css',action='store_true')
    p.add_argument('--views',nargs='+',default=labels)
    p.add_argument('--all',action='store_true')
    p.add_argument('--out',type=Path)
    p.add_argument('--max-error',type=float,help='Fail on an x, y, width or height error above this many points.')
    args=p.parse_args()
    results={}
    for key in args.views:
        path=args.tcger if args.tcger and key.startswith('tcger-') else args.pgmaps
        results[key]=evaluate(path,key,not args.css)
        for name,row in results[key].items():
            ratio=row['relativeInk']
            delta=row['differencePt']
            if args.all or max(map(abs,delta))>1 or abs(ratio-1)>.12:
                print(key,name,delta,ratio,row['relativeContrast'],'luma',row['relativeLumaInk'],
                      'local',row.get('relativeLocalInk'))
    measured=[s for k in results.values() for s in k.values()]
    delta=np.abs(np.array([v['differencePt'] for v in measured]))
    ink=np.array([v['relativeInk'] for v in measured])
    luma=np.array([v['relativeLumaInk'] for v in measured])
    total=len(ink)
    absolute=np.max(delta,axis=1)
    print(total,'labels. Within 1pt',int((absolute<=1).sum()),'within 2pt',int((absolute<=2).sum()),
          'median/max (xywh)', np.median(delta,axis=0).round(2).tolist(),np.max(delta,axis=0).tolist())
    print('Ink (10th, 50th and 90th percentile)',np.percentile(ink,[10,50,90]).round(3).tolist())
    print('Luma ink (10th, 50th and 90th percentile)',np.percentile(luma,[10,50,90]).round(3).tolist())
    summary = {'samples': total, 'withinOnePoint': int((absolute<=1).sum()),
               'withinTwoPoints': int((absolute<=2).sum()), 'maxPt': float(absolute.max()),
               'meanPt': round(float(delta.mean()),3)}
    if args.out:
        args.out.write_text(json.dumps({'method':__doc__, 'summary':summary, 'screens':results},indent=2)+'\n')
    if args.max_error is not None and summary['maxPt'] > args.max_error:
        p.error(f'Text bounds changed by up to {summary["maxPt"]} pt')


if __name__=='__main__':
    main()
