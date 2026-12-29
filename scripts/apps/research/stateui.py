"""Build the StateUI HelloWorld and matched Swift WebAssembly tests."""
from pathlib import Path
import argparse
import gzip
import json
import os
import shutil
import subprocess

HERE = Path(__file__).resolve().parent


def stage(repo, work):
    # A source-only copy of the packages needed by the Web host. Restrict
    # package resolution to the Web trait, keeping all original linker flags.
    work.mkdir(parents=True)
    for name in ['apps/HelloWorld','lib/StateUI.Head','lib/StateUI/Core','lib/StateUI/Foundation',
                 'lib/StateUI/StateUI.Testing','lib/StateUI/StateUI.Host','lib/StateUI/StateUI.Web']:
        shutil.copytree(repo/name,work/name,ignore=shutil.ignore_patterns('.build','.swiftpm'))
    shutil.copyfile(repo/'Package.swift',work/'Package.swift')
    path=work/'lib/StateUI.Head/Package.swift'
    src=path.read_text()
    assert src.count('dependencies: hosts.map')==2
    path.write_text(src.replace('dependencies: hosts.map','dependencies: ["Web"].map'))


def assemble(repo, out, variant):
    folder=out/variant
    app='AppPath' if variant=='sample' else 'HelloWorld'
    assets=repo/'lib/StateUI/StateUI.Web/JavaScript'
    for name in ['stateui-web.js','stateui-web.css']:
        shutil.copyfile(assets/name,folder/name)
    metadata=json.loads((repo/'apps/HelloWorld/stateui.json').read_text())
    if variant=='hello':
        shutil.copytree(repo/'apps/HelloWorld/Resources/Images',folder/'Images',dirs_exist_ok=True)
    else:
        metadata['identifier']='local.apppath.sample'
    (folder/'stateui.json').write_text(json.dumps(metadata)+'\n')
    template=(assets/'index.html').read_text()
    for key,value in {'module':'app.wasm','stamp':'app','application':app,'scripts':'','head':'<title>'+app+'</title>'}.items():
        template=template.replace('{{'+key+'}}',value)
    (folder/'index.html').write_text(template)
    if variant=='sample':
        for filename in ['LICENSE','NOTICE','THIRD-PARTY-NOTICES']:
            shutil.copyfile(repo/filename,out/filename)
        compressed=gzip.compress((folder/'app.wasm').read_bytes(),compresslevel=6,mtime=0)
        (folder/'app.wasm.gz').write_bytes(compressed)
        print('StateUI sample compressed bytes',len(compressed))


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo',type=Path)
    parser.add_argument('--work',type=Path,default=Path('.runtimes/exploration/work/stateui'))
    parser.add_argument('--out',type=Path,default=Path('dist/new/stateui'))
    parser.add_argument('--sdk',default='swift-6.4.4-RELEASE_wasm')
    parser.add_argument('--jobs',type=int,default=1)
    parser.add_argument('--assemble-only',action='store_true')
    parser.add_argument('--only',choices=['hello','sample'])
    args=parser.parse_args()
    repo,work,out=args.repo.resolve(),args.work.resolve(),args.out.resolve()
    if not args.assemble_only and not work.exists():stage(repo,work)
    for variant in [args.only] if args.only else ['hello','sample']:
        folder=out/variant
        folder.mkdir(exist_ok=True,parents=True)
        if not args.assemble_only:
            project=work/'apps/HelloWorld'
            page='Sources/MainPage.swift'
            src=repo/'apps/HelloWorld'/page if variant=='hello' else HERE/'linux/StateUI.swift'
            shutil.copyfile(src,project/page)
            head=project/'Platforms/Web'
            subprocess.run(['swift','build','--swift-sdk',args.sdk,'-j',str(args.jobs),'-c','release',
                            '-Xlinker','--strip-debug'],check=True,cwd=head)
            shutil.copyfile(head/'.build/release/HelloWorldWeb.wasm',folder/'app.wasm')
        assemble(repo,out,variant)


if __name__=='__main__':
    main()
