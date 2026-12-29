"""Keep PGMaps' actual tab item creation, selection and delegate in the WebAssembly target."""
from pathlib import Path
import sys

module, destination = map(Path, sys.argv[1:])
source = module.read_text()
# The Expo module registry, host view and constraints are platform glue. Swift
# still owns the item objects and delegate. The browser supplies its viewport.
def between(start, end):
    pos = source.index(start)
    return source[pos:source.index(end, pos)]


staged = '''// Generated from PGMaps MapTabsModule.swift by stage-tabs.py.
import UIKit

@MainActor
final class MapTabsView: UITabBarDelegate {
  let bar = UITabBar()
  var event: String?
  private func onSelectionChange(_ payload: [String: String]) { event = payload["tab"] }
  init() { bar.delegate = self }
''' + between('  var selectedTab = ', '  required init(') + source[source.index('  private func syncSelection()'):]
for required in ['selectedImage', 'item.accessibilityLabel', 'item.accessibilityIdentifier',
                 'bar.selectedItem = item', 'func tabBar(', 'onSelectionChange(["tab": id])']:
    if required not in staged:
        raise SystemExit(f'PGMaps tab contract changed: missing {required}')
destination.write_text(staged)
