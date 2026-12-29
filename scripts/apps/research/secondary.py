"""Stage Isomer's Linux drawing host or SwiftOpenUI's browser backend in a fresh directory."""
from pathlib import Path
import argparse
import gzip
import shutil
import subprocess

from cacao import base, compact, replace, root, swift, trial

pins={
    'isomer': '68b33f337bacd2265cd425f46bb4fa689cd87c9b',
    'SwiftOpenUI': '128c53ff6a4b319e0e3def3cb2d06bcc4f223bbe',
}


def stage(folder, engine):
    source=base/engine
    revision=pins[engine]
    if subprocess.check_output(['git','-C',source,'rev-parse','HEAD'],text=True).strip()!=revision:
        raise ValueError('Use '+engine+' at '+revision)
    # Only read paths from the pinned tree. Never edit an original checkout.
    folder.mkdir(parents=True,exist_ok=False)
    args=['git','-C',source,'archive',revision]
    if engine=='SwiftOpenUI':
        args+=['Package.swift','Examples','Plugins','Resources','Sources','Tests']
    archive=subprocess.check_output(args)
    subprocess.run(['tar','-x','-C',folder],input=archive,check=True)


def isomer(work,out,cli):
    stage(work,'isomer')
    manifest=work/'Package.swift'
    replace(manifest,'        .executableTarget(\n',
            '        .executableTarget(name: "AppPath", dependencies: ["SwiftUI", "IsomerSwiftUI", '
            '"IsomerSwiftUICore"], path: "AppPath", swiftSettings: [.define("PORTABLE")]),\n'
            '        .executableTarget(\n')
    app=work/'AppPath'
    app.mkdir()
    shutil.copyfile(work/'shared/no_process_host/NoProcessHost.swift', app/'NoProcessHost.swift')
    shutil.copyfile(root/'scripts/lab/ContentView.swift',app/'ContentView.swift')
    shutil.copyfile(swift/'IsomerDriver.swift',app/'App.swift')
    host=app/'Host.swift'
    shutil.copyfile(work/'tests/snapshot/RecordingHost.swift',host)
    replace(host,'import IsomerCore\n','import IsomerSwiftUICore\nimport CoreGraphics\n')
    replace(host,'func beginFrame(width: Double, height: Double) {}',
            'func beginFrame(width: Double, height: Double) { lines.removeAll() }')
    fixture=app/'TCGer.swift'
    fixture.write_text(cli.fixture.read_text().replace('Color(.secondarySystemBackground)','Color(white: 0.95)'))
    replace(fixture,'import UIKit\n','import Combine\n')
    replace(fixture,'#Preview { TCGerRoot() }\n','')
    replace(fixture,'                .allowsTightening(true)\n','')
    # In this renderer the ungrouped rows overlapped and the wrong "+" fired.
    replace(fixture,'ForEach(collection.cards) { card in','VStack(spacing: 0) { ForEach(collection.cards) { card in')
    replace(fixture,'                        }.padding()\n                    }\n                }',
            '                        }.padding()\n                    } }\n                }')
    if cli.stage_only:return
    for name,extra,frames,proof in [
          ('isoactions',[],5,['$42','$84','Stop 180053 saved']),
          ('isotc',['cards'],8,['$129.00','$143.00','Trade binder'])]:
        data=subprocess.check_output(['swift','run','-j',str(cli.jobs),'AppPath',*extra],cwd=work,text=True)
        if data.count(' ==\n')!=frames or not all(text in data for text in proof):
            raise RuntimeError('Unexpected '+name+' drawing trace')
        (out/(name+'.txt')).write_text(data)
        print('Passed',name,frames,'frames')


def web(work,out,cli):
    stage(work,'SwiftOpenUI')
    manifest=work/'Package.swift'
    text=manifest.read_text()
    if text.count('#if os(Linux)')!=2:raise ValueError('Unexpected platform guards')
    # Omit GTK and opt into the existing WASI backend on a Linux build host.
    manifest.write_text(text.replace('#if os(Linux)','#if os(Windows) && os(Linux)'))
    for guard in ['targets += [\n    .target(\n        name: "BackendWeb",','let deps: [Package.Dependency] = [\n    // 0.64']:
        replace(manifest,'#if os(macOS)\n'+guard,'#if os(macOS) || os(Linux)\n'+guard)
    replace(manifest,'.upToNextMinor(from: "0.64.0")','exact: "0.64.0"')
    point='    .executableTarget(\n        name: "Calculator",'
    replace(manifest,point,'    .executableTarget(name: "AppPath", dependencies: exampleDeps, '
            'path: "Examples/Showcase/AppPath", linkerSettings: exampleLinkerSettings),\n'+point)
    app=work/'Examples/Showcase/AppPath'
    app.mkdir()
    sample=(root/'scripts/lab/ContentView.swift').read_text()
    sample=sample.replace('import SwiftUI','import SwiftOpenUI\nimport BackendWeb')
    sample=sample.replace('#if !PORTABLE','#if WITHGLASS')
    (app/'main.swift').write_text(sample+'''
struct Sample: App {
  var body: some Scene { WindowGroup("AppPath") { ContentView() } }
}
WebBackend().run(Sample.self)
''')
    if cli.stage_only:return
    for name,product in [('calc','Calculator'),('sample','AppPath')]:
        subprocess.run(['swift','package','--swift-sdk',cli.sdk,'--scratch-path','.build/wasm',
                        '-j',str(cli.jobs),'js','--product',product,'--use-cdn'],cwd=work,check=True)
        build=out/'openui'/name
        shutil.copytree(work/'.build/wasm/plugins/PackageToJS/outputs/Package',build,dirs_exist_ok=True)
        subprocess.run(['bash',root/'scripts/lab/localize.sh',root,build],check=True)
        (build/'index.html').write_text(
            '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<style>*{box-sizing:border-box;padding:0;margin:0}body{font:16px system-ui}body,html{height:100%;width:100%}</style>'
            '<body><script type="module">import {init} from \'./index.js\'; await init()</script></body></html>\n')
        if product=='AppPath':
            wasm=compact((build/'AppPath.wasm').read_bytes())
            (build/'AppPath.wasm.gz').write_bytes(gzip.compress(wasm,compresslevel=6,mtime=0))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine',choices=pins)
    parser.add_argument('--work',type=Path,help='A new directory for the staged package.')
    parser.add_argument('--output',type=Path,default=trial)
    parser.add_argument('--fixture',type=Path,default=trial/'applets/TCGer.swift')
    parser.add_argument('--stage-only',action='store_true')
    parser.add_argument('--jobs',type=int,default=2)
    parser.add_argument('--sdk',default='swift-6.4.4-RELEASE_wasm')
    opts=parser.parse_args()
    work=opts.work or base/'work'/('test-'+opts.engine)
    opts.output.mkdir(parents=True,exist_ok=True)
    (isomer if opts.engine=='isomer' else web)(work.resolve(),opts.output.resolve(),opts)
