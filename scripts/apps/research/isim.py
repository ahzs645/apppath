"""Type-check UIKit calls against the isim simulator SDK on Linux."""
import argparse
import json
from pathlib import Path
import subprocess
import sys

base=Path(__file__).resolve().parents[3]
apps=base/'scripts/apps'
pgmaps=base/'.sources/mobile/pgmaps/apps/mobile/modules/map-tabs/ios/MapTabsModule.swift'


def check(name,source,out):
    swift=out/(name+'.swift')
    swift.write_text(source)
    cmd=['isim','swiftc','-swift-version','5','-parse-as-library','-typecheck',swift]
    result=subprocess.run(cmd,capture_output=True,text=True)
    (out/(name+'.log')).write_text(result.stderr)
    if result.returncode==0:return 'ok'
    error=next((line.split('error: ',1)[1] for line in result.stderr.splitlines() if 'error: ' in line),'')
    if not error or any(e in error for e in ('no such module','unknown argument','could not build C module',
           'missing a dependency','unable to load standard library','requires that the Swift standard library')):
        raise RuntimeError(result.stderr[:500])
    return error


def probes(out):
    out.mkdir(exist_ok=True,parents=True)
    items=json.loads((base/'scripts/lab/support/probes.json').read_text())
    results=[]
    for item in items:
        key=item['key']
        code=item['src']
        if key!='root':code='@MainActor func probe() {\n'+code+'\n}'
        value=check(key,'import Foundation\nimport UIKit\n'+code+'\n',out)
        print(key,value[:116],flush=True)
        results.append({'key':key,'result':value})
    (out/'results.json').write_text(json.dumps(results,indent=2)+'\n')
    print('Passed',sum(r['result']=='ok' for r in results),'/',len(items),flush=True)
    path=out/'MapTabsView.swift'
    subprocess.run([sys.executable,apps/'uikit/stage-tabs.py',pgmaps,path],check=True)
    extra={'tabMethods':check('staged',path.read_text(),out)}
    print('PGMaps tab methods:',extra['tabMethods'],flush=True)
    extra['events']=check('events','import Foundation\nimport UIKit\n'+(apps/'research/linux/behavior.swift').read_text(),out)
    print('Event test:',extra['events'],flush=True)
    (out/'methods.json').write_text(json.dumps(extra,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=base/'dist/new/isim')
    probes(parser.parse_args().output)
