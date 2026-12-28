"""Run the published Swift calls and the same constraint layout on two Linux hosts."""
import json
from pathlib import Path
import subprocess

root = Path.cwd()
site = root / 'scripts/lab/support'
snippets = json.loads((site / 'probes.json').read_text())


def run(*args, **options):
    subprocess.run(args, check=True, **options)


def check(name, repo, revision, directory, package, module):
    checkout = root / '.runtimes' / directory
    if not (checkout / '.git').exists():
        checkout.mkdir(parents=True, exist_ok=True)
        run('git', 'init', '-q', cwd=checkout)
        run('git', 'fetch', '--depth=1', 'https://github.com/' + repo + '.git', revision, cwd=checkout)
        run('git', 'checkout', '--detach', revision, cwd=checkout)
    if subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=checkout, text=True).strip() != revision:
        raise RuntimeError('Check the revision in ' + directory)
    source = checkout / package
    run('swift', 'build', '--target', module, '-j', '3', cwd=source)
    out = source / '.build/out'
    sdk = out / 'Products/Debug-linux-x86_64'
    includes = [source / 'Sources/UIKitWebCTypes'] if name == 'UIKitWeb' else [
        out / 'Intermediates.noindex/GeneratedModuleMaps-linux-x86_64', source / 'Sources/CPikiRaster/include']
    flags = ['swiftc', '-swift-version', '5', '-parse-as-library', '-I', sdk]
    for include in includes:
        flags.extend(['-I', include])
    folder = root / 'dist/host-checks' / name
    folder.mkdir(exist_ok=True, parents=True)
    imports = 'import Foundation\nimport ' + module + '\n'
    results = []
    for probe in snippets:
        file = folder / (probe['key'] + '.swift')
        code = probe['src']
        if probe['key'] != 'root':
            code = '@MainActor func probe() {\n' + code + '\n}'
        file.write_text(imports + code + '\n')
        result = subprocess.run([*flags, '-typecheck', file], capture_output=True, text=True)
        errors = [line.split('error: ', 1)[1] for line in result.stderr.splitlines() if ': error: ' in line]
        if result.returncode and not errors:
            raise RuntimeError(result.stderr)
        results.append(errors[0] if errors else 'ok')
    layout = next(s['src'] for s in snippets if s['key'] == 'layout')
    swift = folder / 'Frame.swift'
    swift.write_text(imports + '@main struct Frame { @MainActor static func main() {\n' + layout +
                     '\nprint([child.frame.minX, child.frame.minY, child.frame.width, child.frame.height])\n}}\n')
    objects = [p for p in sdk.glob('*.o') if 'Test' not in p.name and 'Fixture' not in p.name]
    run(*flags, swift, *objects, '-o', folder / 'frame')
    frame = json.loads(subprocess.check_output([folder / 'frame'], text=True))
    print(name, results.count('ok'), 'type-checked. Frame', frame)
    return dict(checks=results, frame=frame, revision=revision)


results = {
    'UIKitWeb': check('UIKitWeb', 'iamcgn/swiftui-web', '987c6bd89042acd31d147f297898a1fbb6a173c6',
                      'mobile-uikit', 'Packages/UIKitWeb', 'UIKit'),
    'Piki': check('Piki', '0x63616c/pikisim', 'c7c67e1f5926c9fbb793229ed1c01604d823dabf',
                  'piki', '', 'PikiUIKit'),
}
(site / 'linux.json').write_text(json.dumps(results, indent=2) + '\n')
