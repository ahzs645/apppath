"""Evaluate the Rune preview project's Swift scene and compile it for the DOM."""
import argparse
import gzip
import shutil
import subprocess
import sys
from pathlib import Path

from cacao import base, compact, root, run, swift, trial

revision = '0b2fa3aa3067f23796709b395ec5a3336b83c0cd'


def stage(source, work, fixture, native):
    if subprocess.check_output(['git','-C',source,'rev-parse','HEAD'],text=True).strip() != revision:
        raise ValueError('Use swiftui-rune-preview revision '+revision)
    dest = work / 'Sources'
    app = dest / 'SceneLab'
    app.mkdir(exist_ok=True,parents=True)
    shutil.copyfile(swift/'Rune.swift', work/'Package.swift')
    for folder in ['UIKitStub','CoreGraphicsStub','SwiftUILinux','CombineStub',
                   'CoreLocationStub','MapKitStub','PreviewRuntime']:
        shutil.copytree(source/'Sources'/folder, dest/folder, dirs_exist_ok=True)
    shutil.copyfile(root/'scripts/lab/ContentView.swift',app/'ContentView.swift')
    shutil.copyfile(swift/'RuneExtras.swift',app/'RuneExtras.swift')
    shutil.copyfile(swift/('RuneDriver.swift' if native else 'RuneBrowser.swift'),app/'Driver.swift')
    # Use the same records and navigation as Cacao. Keep the compact-size
    # statistics layout. Approximate unsupported empty-row styling only.
    s=fixture.read_text().replace('import UIKit\n','import Combine\n').replace('#Preview { TCGerRoot() }\n','')
    s=s[:s.index('    private var statLayout:')] + s[s.index('    private func statButton'):]
    s=s.replace('statLayout {','HStack(spacing: AppSpacing.medium) {')
    s=s.replace('Color(.secondarySystemBackground)','Color.secondarySystemBackground')
    for mod in ['.minimumScaleFactor(0.75)','.minimumScaleFactor(0.8)','.allowsTightening(true)']:
        s=s.replace(mod,'')
    s=s.replace('style: StrokeStyle(lineWidth: 1, dash: [4, 3])','lineWidth: 1')
    s=s.replace('''                    .background(
                        RoundedRectangle(cornerRadius: 4)
                            .fill(Color.secondary.opacity(0.05))
                    )''','''                    .background(Color.secondary.opacity(0.05))''')
    s=s.replace('''        .overlay(
            RoundedRectangle(cornerRadius: 4)
                .stroke(Color.gray.opacity(0.2), lineWidth: 1)
        )''','''        .overlay {
            RoundedRectangle(cornerRadius: 4)
                .stroke(Color.gray.opacity(0.2), lineWidth: 1)
        }''')
    (app/'Cards.swift').write_text(s)


def build(args):
    work = args.work.resolve()/('native' if args.native else 'wasm')
    out=args.output.resolve()
    (out/'rune').mkdir(parents=True,exist_ok=True)
    stage(args.source.resolve(),work,args.fixture,args.native)
    flags=['-j',str(args.jobs),'-Xswiftc','-gnone']
    if args.native:
        run(work,'build','--product','PreviewStack',*flags)
        subprocess.run([sys.executable,swift/'check.py','rune',work,out/'rune'],check=True,cwd=root)
        run(work,'run',*flags,'SceneLab',out/'rune')
        return
    flags+=['--swift-sdk',args.sdk,'--scratch-path','.build/wasm',
            '-Xswiftc','-Xclang-linker','-Xswiftc','-mexec-model=reactor',
            '-Xlinker','-z','-Xlinker','stack-size=8388608']
    for export in ('sceneStart','sceneInput','sceneEvent','sceneBytes'):
        flags+=['-Xlinker','--export='+export]
    config='Debug' if args.debug else 'Release'
    if not args.debug:
        flags+=['-c','release','-Xswiftc','-Osize']
    run(work,'build','--product','SceneLab',*flags)
    binary=next((work/'.build/wasm').glob('**/'+config+'-webassembly-wasm32/SceneLab.wasm'))
    data=gzip.compress(compact(binary.read_bytes()),compresslevel=6,mtime=0)
    (out/'rune.wasm.gz').write_bytes(data)
    print('Wrote',len(data),'compressed bytes')


if __name__ == '__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--source',type=Path,default=base/'swiftui-rune-preview')
    cli.add_argument('--work',type=Path,default=base/'work/apppath-rune')
    cli.add_argument('--fixture',type=Path,default=trial/'applets/TCGer.swift')
    cli.add_argument('--output',type=Path,default=trial)
    cli.add_argument('--jobs',type=int,default=2)
    cli.add_argument('--sdk',default='swift-6.4.4-RELEASE_wasm')
    cli.add_argument('--native',action='store_true')
    cli.add_argument('--debug',action='store_true')
    build(cli.parse_args())
