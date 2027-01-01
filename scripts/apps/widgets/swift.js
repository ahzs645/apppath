// The Swift that asks a widget's own code for a picture. The engine draws a
// `#Preview(as:)`, and these previews get their entry from the widget's own
// provider, with the data that the app would have left for it.
import { quoted } from '../github/parse.js';

export const file = 'TCGer/AppPathWidgets.swift';

// What the engine does not have: a suite of settings that the app and the widget share,
// the link that a tap opens, and the parts of AppIntents that the widgets use.
const parts = `import SwiftUI
import WidgetKit

var appPathSuites: [String: UserDefaults] = [:]
func appPathSuite(suiteName: String?) -> UserDefaults? {
    let name = suiteName ?? ""
    if appPathSuites[name] == nil { appPathSuites[name] = UserDefaults(suiteName: name) }
    return appPathSuites[name]
}
extension View {
    func appPathWidgetURL(_ url: URL?) -> some View {
        self.accessibilityElement(children: .contain)
            .accessibilityIdentifier("appPathURL " + (url?.absoluteString ?? ""))
    }
}
struct AppPathContext {
    var isPreview: Bool
    var family: WidgetFamily
    var displaySize: CGSize
}
class AppPathBox { var value: Any? = nil }
struct DisplayRepresentation {
    var title: String
    init(title: String, subtitle: String? = nil, image: Any? = nil) { self.title = title }
}
`;
/** A file of the app with those two in place of the system's. No line moves. */
export const adapted = (text) =>
  text
    .replace(/\bUserDefaults\(suiteName:/g, 'appPathSuite(suiteName:')
    .replace(/\.widgetURL\(/g, '.appPathWidgetURL(');

const literal = (value) => {
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return JSON.stringify(value);
  // The engine has a clock of its own, so a time is so many seconds before it.
  if ('ago' in value) return `Date().timeIntervalSince1970 - ${value.ago}`;
  // Lists travel as the JSON that the app would have written.
  return JSON.stringify(JSON.stringify(value)) + '.data(using: .utf8)!';
};
/** What the app leaves for its widgets: { suite, values }. */
const dataOf = ({ suite, values } = { values: {} }) =>
  'func appPathData() {\n' +
  (suite ? `    let store = appPathSuite(suiteName: ${JSON.stringify(suite)})!\n` : '') +
  Object.entries(values)
    .map(([key, value]) => `    store.set(${literal(value)}, forKey: ${JSON.stringify(key)})\n`)
    .join('') +
  '}\n';

const sizes = {
  systemSmall: [158, 158],
  systemMedium: [338, 158],
  systemLarge: [338, 354],
  systemExtraLargePortrait: [338, 550],
  accessoryCircular: [72, 72],
  accessoryRectangular: [160, 72],
  accessoryInline: [234, 26],
};
const safe = (name) => /^\w+$/.test(name);

/** One picture as a preview. `chosen` has the answers of the person, by parameter. */
export function previewOf(widget, { family, chosen = {}, sample = false }) {
  const { type, provider, style, intent, parameters } = widget;
  const start = `#Preview("widget", as: .${family}) { ${type}() } `;
  if (!style || (style === 'AppIntentTimelineProvider' && !intent))
    return start + `timelineProvider: { ${provider} }\n`;
  const [width, height] = sizes[family];
  const context = `AppPathContext(isPreview: ${sample}, family: .${family}, displaySize: CGSize(width: ${width}, height: ${height}))`;
  if (style === 'TimelineProvider')
    return (
      start +
      `timeline: {
    let _ = appPathData()
    let box = AppPathBox()
    let _ = ${provider}.${sample ? 'getSnapshot' : 'getTimeline'}(in: ${context}) { box.value = $0 }
    ${sample ? 'box.value' : 'box.value.entries[0]'}
}
`
    );
  const lines = parameters.map(({ name, usual, query, choices }) => {
    const answer = chosen[name];
    if (query)
      return answer
        ? `    intent.${name} = try await ${query}().entities(for: [${JSON.stringify(String(answer))}]).first\n`
        : '';
    const value = choices.some(([id]) => id === answer) ? answer : usual;
    return value ? `    intent.${name} = ${value}\n` : '';
  });
  return (
    `func appPathIntent() async throws -> ${intent} {\n    var intent = ${intent}()\n${lines.join('')}    return intent\n}\n` +
    start +
    `timeline: {
    let _ = appPathData()
    let intent = try await appPathIntent()
    ${sample ? `await ${provider}.snapshot(for: intent, in: ${context})` : `await ${provider}.timeline(for: intent, in: ${context}).entries[0]`}
}
`
  );
}
/** The things that a person can choose from, as texts whose identifiers are their ids. */
export const choicesPreview = ({ query }) => `struct AppPathChoices: View {
    let rows: [Any]
    var body: some View {
        VStack { ForEach(rows, id: \\.id) { row in
            Text(row.displayRepresentation.title).accessibilityIdentifier("appPathChoice " + row.id)
        } }
    }
}
func appPathRows() async throws -> [Any] {
    appPathData()
    return try await ${query}().suggestedEntities()
}
#Preview("widget") { AppPathChoices(rows: try await appPathRows()) }
`;
export const symbolPreview = (symbol) =>
  `#Preview("widget") { Image(systemName: ${quoted(symbol)}).font(.system(size: 26, weight: .medium)).foregroundStyle(.white).frame(width: 60, height: 60).accessibilityIdentifier("appPathSymbol") }\n`;
export const source = (preview, data) => parts + dataOf(data) + preview;

/**
 * For a repository's app: a preview of a widget in one family. It shows what the
 * widget's own preview gives it, or else what its provider does.
 */
export const plainPreview = ({ type, provider, shown }, family, name) =>
  `import SwiftUI\nimport WidgetKit\n#Preview(${quoted(name)}, as: .${family}) { ${type}() } ${shown || `timelineProvider: { ${provider} }`}\n`;
