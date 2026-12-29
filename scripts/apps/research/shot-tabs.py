"""Adapt the Expo container to UIViewRepresentable for SwiftAnywhere."""
from pathlib import Path
import subprocess, sys, re
source = Path('.sources/mobile/pgmaps/apps/mobile')
out = Path(sys.argv[1])
subprocess.run([sys.executable, 'scripts/apps/uikit/stage-tabs.py',
                source/'modules/map-tabs/ios/MapTabsModule.swift',out],check=True)
destinations = re.findall(r"id: '([^']+)', title: '([^']+)', ios: '([^']+)'",
                          (source/'src/components/native/MapNavigation.types.ts').read_text())
assert len(destinations) == 4
items = 'private let mapItems = [\n' + ''.join(
    f'    ["id":"{key}", "title":"{title}", "ios":"{image}"],\n'
    for key,title,image in destinations) + ']\n'
# UITabBarDelegate inherits NSObjectProtocol in this port. Retain a strong
# coordinator from SwiftUI and relay the same payload into its binding.
swift = 'import Foundation\n' + out.read_text().replace(
    'class MapTabsView: UITabBarDelegate', 'class MapTabsView: NSObject, UITabBarDelegate').replace(
    'init() { bar.delegate', 'override init() { super.init(); bar.delegate').replace(
    'var event: String?', 'var event: String? { didSet { if let event { update?(event) } } }\n  var update: ((String) -> Void)?')
base = Path(__file__).parent
if len(sys.argv) > 2:
    if swift.count('UIImage(systemName: ') != 2:
        raise ValueError('Expected a default image and a selected image')
    swift = swift.replace('UIImage(systemName: ', 'imageFor(')
    swift += '\n' + Path(sys.argv[2]).read_text() + '\n'
out.write_text(swift + '\n' + items + (base/'linux/behavior.swift').read_text()+
               '\n'+ (base/'ShotTabs.swift').read_text())
