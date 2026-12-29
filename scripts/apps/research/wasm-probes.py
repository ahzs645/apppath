"""Check the same UIKit snippets with SwiftAnywhere or OpenPeach's WASI compiler.

Run from the AppPath root. Point --swiftshot at your local installation
directory (e.g. ~/.local/share/swiftshot/0.1.0) after compiling a sample
with the full SDK. For OpenPeach, use the Swift 6.4.3 toolchain on PATH.
Only use compiler metadata from your own local SwiftAnywhere installation.
"""
import argparse
import json
import os
from pathlib import Path
import subprocess

target = 'wasm32-unknown-wasip1'


def swiftshot_flags(path, out):
    candidates = sorted((path/'repo/.build/dev/fw/_live-deps').glob('full-*/template-0.json'),
                        key=lambda f:f.stat().st_mtime,reverse=True)
    for candidate in candidates:
        base = candidate.parent
        modules = base/'deps/Modules'
        if not (modules/'UIKit.swiftmodule').exists():
            continue
        key = json.loads(candidate.read_text())['key']
        info = json.loads((base/'shapes'/(key+'.json')).read_text())
        argv = info['compileArgs']
        # Reuse the SDK flags after swiftc's module/output arguments. Drop
        # the original file list and all build and diagnostic destinations.
        prefix = argv.index('-serialize-diagnostics')+1
        if argv[argv.index('-target')+1] != target or Path(argv[0]).name != 'swiftc':
            raise ValueError('Unexpected SwiftAnywhere compiler settings')
        old = str(Path(info['scratch'])/target/'release')
        args = [argv[0],'-parse-as-library','-typecheck','-I',str(modules),'-target',target]
        for v in argv[prefix:]:
            if v == '-parseable-output':
                continue
            args.append(v.replace(old+'/ModuleCache',str(out/'cache')).replace(old,str(base/'deps')))
        return args
    raise SystemExit('Compile a sample with the full SwiftAnywhere SDK first.')


def openpeach_flags(repo, sdk, compiler):
    root = repo/'swift/OpenPeachSDK'
    modules = root/'.build/out/Products/Release-webassembly-wasm32'
    if not (modules/'UIKit.swiftmodule').exists():
        raise SystemExit('Build the OpenPeach UIKit target for WASI in release mode first.')
    return [compiler,'-target',target,'-sdk',sdk/'WASI.sdk','-resource-dir',
            sdk/'swift.xctoolchain/usr/lib/swift_static','-static-stdlib','-swift-version','5',
            '-parse-as-library','-I',modules,'-I',root/'Sources/OpenPeachCommit/include','-typecheck']


def check(opts):
    out = (opts.output/('type' if opts.engine=='swiftanywhere' else 'op')).resolve()
    out.mkdir(exist_ok=True,parents=True)
    flags = (swiftshot_flags(opts.swiftshot.resolve(),out) if opts.engine=='swiftanywhere'
             else openpeach_flags(opts.openpeach.resolve(),opts.sdk.resolve(),opts.swiftc))
    results=[]
    probes=json.loads(Path('scripts/lab/support/probes.json').read_text())
    for probe in probes:
        key, body = probe['key'],probe['src']
        f = out/(key+'.swift')
        if key!='root':
            body = '@MainActor func probe() {\n'+body+'\n}'
        f.write_text('import Foundation\nimport UIKit\n'+body+'\n')
        r=subprocess.run([*flags,f],capture_output=True,text=True)
        (out/(key+'.log')).write_text(r.stderr)
        err=next((line.split('error: ',1)[-1] for line in r.stderr.splitlines() if 'error: ' in line),'')
        if r.returncode and (not err or any(m in err for m in (
            'no such module','unknown argument','could not build C module',
            'missing required module','missing a dependency','unable to load standard library'))):
            raise RuntimeError(r.stderr[:700])
        value=err if r.returncode else 'ok'
        results.append(dict(key=key,result=value))
        print(key,value[:110],flush=True)
    (out/'results.json').write_text(json.dumps(results,indent=2)+'\n')
    print('Passed',sum(row['result']=='ok' for row in results),'/',len(probes))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine',choices=['swiftanywhere','openpeach'])
    parser.add_argument('--output',type=Path,default=Path('dist/new'))
    parser.add_argument('--swiftshot',type=Path,default=Path.home()/'.local/share/swiftshot/0.1.0')
    parser.add_argument('--openpeach',type=Path,default=Path('.runtimes/exploration/openpeach'))
    parser.add_argument('--swiftc',default=os.environ.get('SWIFTC','swiftc'))
    parser.add_argument('--sdk',type=Path,default=Path.home()/'.swiftpm/swift-sdks/swift-6.4.3-RELEASE_wasm.artifactbundle/swift-6.4.3-RELEASE_wasm'/target)
    check(parser.parse_args())
