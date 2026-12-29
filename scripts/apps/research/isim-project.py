"""Build a disposable TCGer iOS project with isim's Linux toolchain.

Keep the original Swift sources intact. Only the Core ML resource display
name and the Swift build flags are adjusted in the second build.
"""
import argparse
import collections
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


def summarize(log,dest,code):
    lines=log.read_text(errors='replace').splitlines()
    messages=[]
    for line in lines:
        found=re.search(r'([^/ ]+\.swift):(\d+):(\d+): error: (.*)',line)
        if not found:continue
        name,row,col,detail=found.groups()
        detail=re.sub(r'/(?:workspace|dev/shm|tmp)/[^ \t]+','<local path>',detail)
        messages.append({'file':name,'line':int(row),'column':int(col),'diagnostic':detail[:350]})
    report={'exit':code,'completed':code!=124,'errors':len(messages),
            'files':len(set(row['file'] for row in messages)),'diagnostics':messages}
    dest.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print('Build exit',code,'Swift diagnostics',len(messages),'files',report['files'])
    for msg,count in collections.Counter(r['diagnostic'] for r in messages).most_common(7):
        print(count,msg[:120])


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',type=Path,default=Path('dist/new/mobile-apps/ios/TCGer'))
    parser.add_argument('--output',type=Path,default=Path('dist/new/isim/source'))
    parser.add_argument('--original',action='store_true')
    args=parser.parse_args()
    out=args.output.resolve()
    out.mkdir(parents=True,exist_ok=True)
    stem='original' if args.original else 'settings'
    log=out/(stem+'.log')
    with tempfile.TemporaryDirectory(prefix='isim-full-') as tmp:
        project=Path(tmp)/'TCGer'
        shutil.copytree(args.source,project)
        flags=[]
        if not args.original:
            model=project/'TCGer/Resources/ScanIndex/CardEmbeddings-arcface.mlpackage'
            model.rename(model.with_name('CardEmbeddingsArcface.mlpackage'))
            flags=['SWIFT_ENABLE_BARE_SLASH_REGEX=YES',
                'OTHER_SWIFT_FLAGS=-default-isolation MainActor -enable-upcoming-feature NonisolatedNonsendingByDefault '
                '-enable-upcoming-feature InferIsolatedConformances -enable-upcoming-feature GlobalActorIsolatedTypesUsability '
                '-enable-upcoming-feature DisableOutwardActorInference -enable-upcoming-feature InferSendableFromCaptures']
        with log.open('w') as output:
            task=subprocess.run(['isim','build','-project','TCGer.xcodeproj','-scheme','TCGer',
                '-skip-script-phases',*flags],cwd=project,env={**os.environ,'ISIM_MIN_IOS':'26.0'},
                stdout=output,stderr=subprocess.STDOUT)
        summarize(log,out/(stem+'.json'),task.returncode)
        if task.returncode and not any('error:' in line for line in log.read_text(errors='replace').splitlines()):
            raise RuntimeError('Could not start compilation. See '+str(log))
        raise SystemExit(task.returncode)
