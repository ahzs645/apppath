"""Build AppPath's SVG host from an isolated copy of Cacao and local sample views."""
from pathlib import Path
import argparse
import gzip
import os
import shutil
import subprocess
import sys

here = Path(__file__).resolve().parent
root = here.parents[2]
swift = here/'linux'
sys.path.insert(0,str(root/'scripts/lab'))
from compact import compact

revision = '44cd7c37a3199b84eef82602ff2bdf8422945a09'
base = root/'.runtimes/exploration'
trial = root/'dist/new'


def replace(path, old, new):
    text = path.read_text()
    if text.count(old) != 1:
        raise ValueError(f'Expected one match for {old!r} in {path}')
    path.write_text(text.replace(old,new))


def stage(source, work, fixture, web):
    if subprocess.check_output(['git','-C',source,'rev-parse','HEAD'],text=True).strip() != revision:
        raise ValueError('Use the pinned Cacao checkout '+revision)
    if work.is_symlink() or work.exists() and not (work/'.apppath').is_file():
        raise ValueError('Choose an empty new work directory, separate from Cacao')
    if work.is_relative_to(source) or source.is_relative_to(work):
        raise ValueError('Source and generated directories must be independent')
    work.mkdir(parents=True,exist_ok=True)
    (work/'.apppath').touch()
    sources = work/'Sources'
    app = sources/'AppPath'
    app.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(swift/'Cacao.swift',work/'Package.swift')
    for name in ('CacaoRender','CacaoTokens','CacaoSymbols','Cacao','Combine','SwiftUI'):
        shutil.copytree(source/'Sources'/name,sources/name,dirs_exist_ok=True)
    shutil.copytree(source/'Tests/CacaoTests',work/'Tests/CacaoTests',dirs_exist_ok=True)
    replace(sources/'SwiftUI/SwiftUI.swift','@_exported import CacaoSDL\n','')
    shutil.copyfile(swift/'CacaoSVG.swift',app/'CacaoSVG.swift')
    shutil.copyfile(root/'scripts/lab/ContentView.swift',app/'ContentView.swift')
    # Preserve the same fixture in the browser, native driver and comparison.
    cards = app/'Cards.swift'
    shutil.copyfile(fixture,cards)
    replace(cards,'import UIKit\n','import Combine\n')
    replace(cards,'#Preview { TCGerRoot() }\n','')
    replace(cards,'    @Environment(\\.dynamicTypeSize) private var dynamicTypeSize\n','')
    replace(cards,'dynamicTypeSize.isAccessibilitySize\n            ? AnyLayout(VStackLayout(spacing: AppSpacing.medium))\n            : AnyLayout','AnyLayout')
    cards.write_text(cards.read_text().replace('Color(.secondarySystemBackground)','Color(white:0.95)'))
    if not web:
        shutil.copyfile(swift/'CacaoDriver.swift',app/'Driver.swift')
        return
    shutil.copyfile(swift/'CacaoBrowser.swift',app/'Driver.swift')
    shutil.copyfile(swift/'BrowserText.swift',app/'BrowserText.swift')
    replace(work/'Package.swift','"CacaoRender", "Cacao"]),',
            '"CacaoRender", "Cacao"], swiftSettings: [.define("PORTABLE"), .enableExperimentalFeature("Extern")]),')
    # WASI Preview 1 does not provide these desktop services. No file writes,
    # shared surfaces, drag sessions or timer subscriptions are required here.
    with (sources/'CacaoRender/ExternalSurface.swift').open('a') as output:
        output.write('\n#if os(WASI)\nprivate func dup(_ fd: Int32) -> Int32 { -1 }\n#endif\n')
    cacao = sources/'Cacao'
    shutil.copyfile(swift/'WASI.swift',cacao/'WASI.swift')
    original = '            try contents.write(to: url, options: options.contains(.atomic) ? .atomic : [])'
    replace(cacao/'App/Documents.swift',original,
            '            #if os(WASI)\n            try contents.write(to: url, options: [])\n            #else\n'+original+'\n            #endif')
    publishers = cacao/'State/Publishers.swift'
    replace(publishers,'extension Timer {','#if !os(WASI)\nextension Timer {')
    replace(publishers,'#endif\n\n// MARK: - onReceive','#endif\n#endif\n\n// MARK: - onReceive')
    # This build is English only. Bundle.main is unavailable in a WASI reactor.
    text = cacao/'Text/Text.swift'
    replace(text,'        let bundle = bundle ?? .main','        #if os(WASI)\n        self.init(verbatim: key.key)\n        #else\n        let bundle = bundle ?? .main')
    value = '        self.init(verbatim: key.hasFormatArguments ? key.key : string)'
    replace(text,value,value+'\n        #endif')


def run(work,*args):
    env = os.environ.copy()
    env.pop('SWIFTPM_MODULECACHE_OVERRIDE',None)
    subprocess.run(['swift',*args],check=True,cwd=work,env=env)


def build(args):
    web = not args.native
    work = args.work.resolve()/('wasm' if web else 'native')
    stage(args.cacao.resolve(),work,args.fixture,web)
    args.output.mkdir(parents=True,exist_ok=True)
    if args.stage_only:
        return
    flags = ['-j',str(args.jobs),'-Xswiftc','-gnone']
    if web:
        flags += ['--swift-sdk',args.sdk,'--scratch-path','.build/wasm',
                  '-Xswiftc','-Xclang-linker','-Xswiftc','-mexec-model=reactor',
                  '-Xlinker','-z','-Xlinker','stack-size=8388608']
        for export in ('labStart','labDraw','labBytes','labTap','labScroll'):
            flags += ['-Xlinker','--export='+export]
        config = 'Debug' if args.debug else 'Release'
        if not args.debug:
            flags += ['-c','release','-Xswiftc','-Osize']
        run(work,'build','--product','AppPath',*flags)
        binary = next((work/'.build/wasm').glob('**/'+config+'-webassembly-wasm32/AppPath.wasm'))
        data = gzip.compress(compact(binary.read_bytes()),compresslevel=6,mtime=0)
        result = args.output/'cacao.wasm.gz'
        result.write_bytes(data)
        print('Wrote',result,len(data),'bytes')
    else:
        flags += ['-Xswiftc','-DPORTABLE']
        run(work,'test',*flags)
        run(work,'run',*flags,'AppPath',args.output.resolve()/'cacao-sample')
        run(work,'run',*flags,'-Xswiftc','-DCARDS','AppPath',args.output.resolve()/'cacao-cards')


if __name__ == '__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cacao',type=Path,default=base/'Cacao')
    cli.add_argument('--work',type=Path,default=base/'work/apppath-cacao')
    cli.add_argument('--fixture',type=Path,default=trial/'applets/TCGer.swift')
    cli.add_argument('--output',type=Path,default=trial)
    cli.add_argument('--jobs',type=int,default=2)
    cli.add_argument('--sdk',default='swift-6.4.4-RELEASE_wasm')
    cli.add_argument('--native',action='store_true')
    cli.add_argument('--debug',action='store_true')
    cli.add_argument('--stage-only',action='store_true')
    build(cli.parse_args())
