// Build an offline SwiftUI target. Adapt copies only. Fail on source drift.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkout } from '../sources.js';
const { cwd, source, git } = checkout('tcger');
if (git('rev-parse', 'HEAD') !== source.revision) throw Error('Sync tcger first');
const read = (file) => readFileSync(resolve(cwd, 'mobile-apps/ios/TCGer/TCGer', file + '.swift'), 'utf8');
function take(s, from, until) {
  const start = s.indexOf(from),
    end = until ? s.indexOf(until, start + from.length) : s.length;
  if (start < 0 || end < 0) throw Error('Check the pinned Swift source around ' + from);
  return s.slice(start, end);
}
const dash = read('Views/DashboardView');
const tabs =
  take(read('Models/AppTab'), 'enum AppTab', '    /// Settings stays')
    .replace(': String, CaseIterable, Identifiable, Codable, Sendable', ': Int')
    .replace('var id: String { rawValue }', '') + '}';
const metrics = take(read('Models/TCGModels'), 'var uniqueCards: Int', 'var uniqueGames:');
const stats =
  take(dash, 'private struct StatsSection', '    private var statLayout:')
    .replace(/    @Environment.*\n/g, '')
    .replaceAll('environmentStore.accentColorChoice.color', 'accent')
    .replaceAll('statLayout {', 'HStack(spacing: 12) {')
    .replaceAll(/"\\\((binderCount|totalCards|totalCopies)\)"/g, 'digits($1)') +
  take(dash, '    private func statButton', '// MARK: - Recent Collections').replace(
    '.buttonStyle(.plain)',
    '',
  );
const statItem = take(read('Views/Components/CollectionStatsCard'), 'struct StatItem:', '#Preview')
  .replace(/if let icon \{[\s\S]*?Text\(title.uppercased\(\)\)/, 'Text(title)')
  .replace(/\.minimumScaleFactor\(.*\)|\.allowsTightening\(.*\)|\.monospacedDigit\(\)/g, '')
  .replace('.fontWeight(.semibold)', '.bold()')
  .replace('.frame(maxWidth: .infinity', '.frame(width: 146')
  .replace('Color(.secondarySystemBackground)', 'paper')
  .replace('.clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))', '.cornerRadius(10)');
const recent =
  take(dash, 'private struct RecentCollectionsSection', '    private func accessibilityValue').replace(
    /\.buttonStyle\(\.plain\)[\s\S]*?\.accessibilityHint\("Opens this binder"\)/,
    '',
  ) + '}';
const card =
  take(
    read('Views/Components/CollectionCardView'),
    'struct CollectionCardView:',
    '    private func formatRelativeDate',
  )
    .replace('    @Namespace private var namespace', '')
    .replace(
      /if let imageUrl[\s\S]*?Image\(systemName: "chevron.right"\)/,
      'Image(systemName: "chevron.right")',
    )
    .replace(
      /\/\/ Card Preview Strip[\s\S]*?Text\("\\\(collection.uniqueCards\) cards"\)/,
      'HStack(spacing: 8) {\nText(digits(collection.uniqueCards) + " cards")',
    )
    .replace(/if showUpdatedDate \{[\s\S]*?\n            \}/, '')
    .replaceAll('Color.fromHex(collection.colorHex)', 'collection.color')
    .replaceAll('.fontWeight(.semibold)', '.bold()')
    .replace('Color(.secondarySystemBackground)', 'paper') + '}';
const dashboard = take(dash, '// Stats Section', '                .padding()')
  .replace('environmentStore.showPricing', 'showPricing')
  .replace('environmentStore.openTab(.collections)', 'open(.collections)')
  .replace('environmentStore.showPricing', 'showPricing')
  .replace('selectedCollection = collection', 'onSelect(collection)')
  .trimEnd()
  .slice(0, -1)
  .trimEnd()
  .slice(0, -1);
const empty = take(dash, 'private struct EmptyStateView').replace('folder.badge.plus', 'plus');
const app = readFileSync('scripts/pages/Preview.swift', 'utf8')
  .replace('// DASHBOARD', dashboard)
  .replace('// METRICS', metrics);
const wishlist = take(read('Views/WishlistsView'), 'private struct WishlistRow:')
  .replace('Color.fromHex(wishlist.colorHex)', 'accent')
  .replace('"\\(wishlist.totalCards) cards"', 'digits(wishlist.totalCards) + " cards"')
  .replace(
    '"\\(wishlist.ownedCards)/\\(wishlist.totalCards) owned"',
    'digits(wishlist.ownedCards) + "/" + digits(wishlist.totalCards) + " owned"',
  )
  .replace(
    /ZStack \{[\s\S]*?Text\("\\\(wishlist.completionPercent\)%"\)[\s\S]*?\n                \}/,
    'Text(digits(wishlist.completionPercent) + "%").font(.headline).foregroundColor(accent)',
  );
const generated = [app, tabs, stats, statItem, recent, card, empty, wishlist].join('\n');
mkdirSync('dist/ios-preview', { recursive: true });
writeFileSync('dist/ios-preview/TCGerApp.swift', generated);
console.log('Using SwiftUI components from TCGer ' + source.revision);
