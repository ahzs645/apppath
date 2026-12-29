"""Run the site's unchanged Swift snippets on an already-built Linux UIKit.

Run from the repository root with Swift 6.4.4 in PATH. Pass --flags followed
by optional Swift flags for locally unpacked headers and libraries.
"""
import argparse
import json
import subprocess
from pathlib import Path
import sys

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument('name', choices=['openkit', 'quill', 'canvas', 'rune'])
cli.add_argument('package', type=Path)
cli.add_argument('out', type=Path)
cli.add_argument('--flags', nargs=argparse.REMAINDER, default=[])
opts = cli.parse_args()
package, out = opts.package.resolve(), opts.out.resolve()
out.mkdir(exist_ok=True, parents=True)
product = package / '.build/out/Products/Debug-linux-x86_64'
modules = package / '.build/out/Intermediates.noindex/GeneratedModuleMaps-linux-x86_64'
if not (product / 'UIKit.swiftmodule').is_dir():
    raise SystemExit('First build the UIKit target')
paths = {
    'openkit': ['CQuartz/include', 'CSTBTrueType/include', 'CPortableIO/include'],
    'quill': ['CGdkPixbuf'],
    'canvas': ['UIKitWebCTypes'],
    'rune': [],
}
flags = ['swiftc', '-swift-version', '5', '-parse-as-library', '-I', product, '-I', modules]
for name in paths[opts.name]:
    flags += ['-I', package / 'Sources' / name]
if opts.name == 'openkit':
    for target in ('CPortableIO', 'CSTBTrueType'):
        flags += ['-Xcc', '-fmodule-map-file='+str(modules / (target+'.modulemap'))]
flags += opts.flags
probes = json.loads(Path('scripts/lab/support/probes.json').read_text())
results = []
imports = 'import Foundation\nimport UIKit\n'


def check(name, source, link=False):
    target = out / (name+'.swift')
    target.write_text(source)
    run = subprocess.run([*flags, *([] if link else ['-typecheck']), target,
                          *(link_args if link else []), *(['-o', out / name] if link else [])],
                         capture_output=True, text=True)
    (out / (name+'.log')).write_text(run.stderr)
    if run.returncode == 0:
        return 'ok'
    err = next((line.split('error: ', 1)[-1] for line in run.stderr.splitlines() if 'error: ' in line), '')
    if not err or any(k in err for k in ('no such module', 'missing required module',
                                         'could not build C module', 'missing a dependency')):
        raise RuntimeError(run.stderr[:900])
    return err


for probe in probes:
    key, body = probe['key'], probe['src']
    if key != 'root':
        body = '@MainActor func probe() {\n'+body+'\n}'
    result = check(key, imports+body+'\n')
    print(opts.name, key, result[:124], flush=True)
    results.append({'key': key, 'result': result})
(out / 'results.json').write_text(json.dumps(results, indent=2)+'\n')
print('Passed', sum(row['result']=='ok' for row in results), '/', len(results), flush=True)

source = Path('.sources/mobile/pgmaps/apps/mobile/modules/map-tabs/ios/MapTabsModule.swift')
staged = out / 'MapTabsView.swift'
subprocess.run([sys.executable, 'scripts/apps/uikit/stage-tabs.py', source, staged], check=True)
bar = check('staged', staged.read_text())
print('PGMaps tab methods', bar, flush=True)
layout = next(row['src'] for row in probes if row['key']=='layout')
link_args = list(product.glob('*.o'))
if opts.name == 'openkit':
    link_args += ['-lc++' if sys.platform == 'darwin' else '-lstdc++']
summary = dict(tabMethods=bar)
if next(row for row in results if row['key']=='layout')['result']=='ok':
    program = imports+'@main struct Entry { @MainActor static func main() {\n'+layout
    program += '\nprint([child.frame.minX, child.frame.minY, child.frame.width, child.frame.height])\n}}\n'
    if check('Frame', program, link=True) != 'ok':
        raise RuntimeError('Frame link failed. See Frame.log.')
    value = subprocess.check_output([out / 'Frame'], cwd=package, text=True)
    summary['frame'] = json.loads(value.strip().splitlines()[-1])
    print('Frame', summary['frame'], flush=True)
behavior = imports + Path(__file__).with_name('behavior.swift').read_text() + '''
@main struct Entry {
    @MainActor static func main() {
        let result = actionResults()
        print(String(decoding: try! JSONSerialization.data(withJSONObject: result), as: UTF8.self))
    }
}
'''
failed = check('Actions', behavior, link=True)
if failed == 'ok':
    result = subprocess.check_output([out / 'Actions'], cwd=package, text=True)
    summary['actions'] = json.loads(result.strip().splitlines()[-1])
    print('Events', summary['actions'], flush=True)
else:
    print('Events unavailable', failed, flush=True)
    summary['actionError'] = failed
(out / 'runtime.json').write_text(json.dumps(summary, indent=2)+'\n')
