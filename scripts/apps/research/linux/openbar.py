"""Build and run the OpenUIKit test with the same PGMaps source methods."""
from pathlib import Path
import re, sys, subprocess
package, out = (Path(v).resolve() for v in sys.argv[1:3])
out.mkdir(exist_ok=True, parents=True)
source = Path('.sources/mobile/pgmaps/apps/mobile')
base = Path(__file__).resolve().parent
staged = out / 'PGMaps.swift'
subprocess.run([sys.executable,'scripts/apps/uikit/stage-tabs.py',
                source/'modules/map-tabs/ios/MapTabsModule.swift', staged],check=True)
items = re.findall(r"id: '([^']+)', title: '([^']+)', ios: '([^']+)'",
                   (source/'src/components/native/MapNavigation.types.ts').read_text())
assert len(items) == 4
staged.write_text(staged.read_text()+'\nlet mapItems = [\n' + ''.join(
    f'    ["id":"{key}", "title":"{title}", "ios":"{image}"],\n'
    for key,title,image in items)+']\n'+(base/'behavior.swift').read_text())
product = package/'.build/out/Products/Debug-linux-x86_64'
modules = package/'.build/out/Intermediates.noindex/GeneratedModuleMaps-linux-x86_64'
flags = ['swiftc','-swift-version','5','-parse-as-library','-I',product,'-I',package/'Sources/CQuartz/include']
for target in ('CPortableIO','CSTBTrueType'):
    flags += ['-Xcc','-fmodule-map-file='+str(modules/(target+'.modulemap'))]
subprocess.run([*flags,staged,base/'MapBar.swift',*product.glob('*.o'),'-lstdc++','-o',out/'bar'],check=True)
art = [Path(sys.argv[3]).resolve()] if len(sys.argv) == 4 else []
subprocess.run([out/'bar',out,*art],cwd=package,check=True)
