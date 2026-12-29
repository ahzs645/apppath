"""Build and exercise three local apps using isim 0.36.0 on Linux.

Run from the repository root. The input dashboard is the same fixture that
the SwiftAnywhere, Cacao and Rune tests compile. No server login is involved.
"""
from pathlib import Path
import argparse
import json
import os
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from isim import apps, base

names=['CardTest','Sample','PGControls']


def write_app(name,work,out):
    project=work/name
    subprocess.run(['isim','new',name,*(['--uikit'] if name=='PGControls' else [])],cwd=work,check=True)
    dest=project/name
    if name=='Sample':
        sample=(base/'scripts/lab/ContentView.swift').read_text()
        (dest/'ContentView.swift').write_text(sample.replace('#if !PORTABLE','#if WITHGLASS'))
    elif name=='CardTest':
        view=(out.parent/'applets/TCGer.swift').read_text()
        (dest/'ContentView.swift').write_text(view.replace('#Preview { TCGerRoot() }',''))
        entry=dest/'CardTestApp.swift'
        entry.write_text(entry.read_text().replace('ContentView()','TCGerRoot()'))
    else:
        # A real NSObject is required here because this SDK models the
        # Objective-C UITabBarDelegate protocol. The Swift selection methods
        # come from PGMaps. Their result drives our label in the controller.
        target=out/'Tabs.swift'
        subprocess.run([sys.executable,apps/'research/shot-tabs.py',target],cwd=base,check=True)
        source=target.read_text().split('import SwiftUI')[0]
        probes=json.loads((base/'scripts/lab/support/probes.json').read_text())
        layout=next(x['src'] for x in probes if x['key']=='layout')
        source+='\n@MainActor func frameResults() -> [Int] {\n'+layout+'''
return [child.frame.minX, child.frame.minY,child.frame.width,child.frame.height].map{Int($0)}
}
'''
        (dest/'ViewController.swift').write_text(source+(apps/'research/linux/IsimBar.swift').read_text())
    subprocess.run(['isim','build','-project',name+'.xcodeproj','-scheme',name],check=True,cwd=project)


def run(work,out):
    states=[]
    def app(name,steps):
        sequence=['wait 2']
        for state,points,_ in steps:
            for x,y in points:
                sequence.extend([f'tap {x} {y}','wait 0.65'])
            sequence.extend(['shot '+state+'.png','dump views '+state+'.txt'])
        with (out/(name+'-steps.log')).open('w') as log:
            subprocess.run(['isim','run',work/name/'build'/(name+'.app'),'--headless','--os','26',
                   '--device','iphone16pro','--script','; '.join([*sequence,'quit'])],
                   cwd=out,check=True,timeout=135,stdout=log,stderr=subprocess.STDOUT)
        for state,_,proof in steps:
            text=(out/(state+'.txt')).read_text()
            png=(out/(state+'.png')).read_bytes()
            assert png[1:4]==b'PNG' and int.from_bytes(png[16:20],'big')==804 and int.from_bytes(png[20:24],'big')==1748
            for hit in proof:
                assert hit in text,(name,state,hit)
            if state in ('private','undo'):
                assert ('$' if state=='private' else '180053 saved') not in text
            states.append({'app':name,'id':state,'observed':proof})
            print('OK',name,state,flush=True)
    app('Sample',[
        ('Sample',[],['$42','text=Stop 180053']),
        ('copy',[(225,398)],['$84']),
        ('saved',[(197,562)],['$84','180053 saved']),
        ('removed',[(158,398)],['$42','180053 saved']),
        ('undo',[(197,562)],['$42','text=Stop 180053'])])
    app('CardTest',[
        ('dashboard',[],['$129.00','text=12','text=First editions']),
        ('first',[(116,523)],['Sunburst','text=2']),
        ('increment',[(380,171)],['Sunburst','text=3']),
        ('updated',[(40,88)],['$143.00','text=13','$104.00']),
        ('collections',[(201,812)],['text=Collections','Trade binder']),
        ('trade',[(117,374)],['Twilight','North Star']),
        ('settings',[(42,89),(337,812)],['Show pricing','text=on']),
        ('pricing-off',[(357,167)],['text=off']),
        ('private',[(65,812)],['text=13','text=First editions']),
        ('returned',[(337,812),(357,167),(65,812)],['$143.00','text=13'])])
    app('PGControls',[
        ('explore',[],['id=selection text=Explore']),
        ('maps',[(148,816)],['id=selection text=Maps']),
        ('bookmarks',[(249,816)],['id=selection text=Saved']),
        ('field',[(352,816)],['id=selection text=Field']),
        ('home',[(52,816)],['id=selection text=Explore'])])
    test=(out/'home.txt').read_text()
    def number(label):
        return int(re.search(re.escape(label)+r'\s+(\d+)',test).group(1))
    events={'buttonCalls':number('Button actions'),'onWrite':number('Events on text assignment'),
        'onEditingEvent':number('Text events'),'navigation':number('Navigation')}
    frame=json.loads(re.search(r'Auto Layout\s+(\[.+\])',test).group(1))
    assert frame==[12,18,120,44]
    assert events==dict(buttonCalls=2,onWrite=0,onEditingEvent=1,navigation=1)
    (out/'runtime.json').write_text(json.dumps(dict(tabMethods='ok',frame=frame,actions=events,
         host='NSObject tab coordinator',states=states),indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output',type=Path,default=base/'dist/new/isim')
    parser.add_argument('--work',type=Path,help='A new directory to keep the apps for the local lab')
    parser.add_argument('--existing',action='store_true',help='Test existing builds in --work')
    args=parser.parse_args()
    if args.existing and not args.work:parser.error('Supply --work with --existing')
    out=args.output.resolve()
    out.mkdir(exist_ok=True,parents=True)
    with TemporaryDirectory(prefix='apppath-isim-') as tmp:
        work=args.work.resolve() if args.work else Path(tmp)/'demo'
        os.environ['ISIM_DATA']=tmp+'/device'
        if not args.existing:
            work.mkdir(parents=True,exist_ok=False)
            for name in names:write_app(name,work,out)
        run(work,out)
