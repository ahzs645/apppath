// Answers for GitHub and jsDelivr from this file, so that a test needs no
// network. `add` gives every page of a browser context the repositories below.
export const commit = 'a'.repeat(40);
export const older = 'b'.repeat(40);

const home = `import SwiftUI

struct HomeView: View {
    @Environment(Basket.self) private var basket
    var body: some View {
        List {
            Text("Fruit in the basket: \\(basket.count)")
            NavigationLink("Apples") { FruitView(name: "Apples") }
            Image("pear")
        }
        .navigationTitle("Orchard")
    }
}
struct FruitView: View {
    let name: String
    var body: some View { Text(name).navigationTitle(name) }
}
`;
export const orchard = {
  LICENSE: 'MIT License\n\nPermission is hereby granted, free of charge, to any person, without restriction',
  'README.md': '# Orchard',
  'Orchard.xcodeproj/project.pbxproj': '// !$*UTF8*$!',
  'Orchard/OrchardApp.swift': `import SwiftUI
import PackageFromElsewhere

@main
struct OrchardApp: App {
    @State private var basket = Basket()
    var body: some Scene {
        WindowGroup {
            NavigationStack { HomeView() }
                .environment(basket)
        }
    }
}
@Observable final class Basket { var count = 3 }
`,
  'Orchard/Views/HomeView.swift': home,
  // What a stranger could put in a name, a text and an address.
  'Orchard/Views/Trick.swift': `import SwiftUI

struct Trick: View {
    @State private var on = false
    var body: some View {
        VStack {
            Text("<img src=x onerror=parent.hacked=1>")
            Button("<b onclick=parent.hacked=1>Press</b>") { on.toggle() }
            AsyncImage(url: URL(string: "https://tracker.example/seen.png"))
            Text(on ? "Pressed" : "Waiting")
        }
    }
}
#Preview("<img src=x onerror=window.hacked=1>") { Trick() }
`,
  'Orchard/Assets.xcassets/pear.imageset/Contents.json':
    '{"images":[{"filename":"pear.png","idiom":"universal"}],"info":{"version":1}}',
  'Orchard/Assets.xcassets/pear.imageset/pear.png': Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAADwAAAAoCAIAAAAt2Q6oAAAAtUlEQVR42u3ZzRFAQAwF4N2MztSgG0fduGhADdpQhgI4RPLE/rw9Ghvf8HYzyMe5pdqGpAoH0US3hh7gFdd9vh+cxgV4iQzc8h65X9AlTKw8Jw6t10DcEilGuSVYDHFLvNg/t7Pm4o+muQLbeOFoVJuw1WE8iCaaaKKbRKNenGx1GI/y0f6EmCv0Fw/PzfbMlV8esTNagHi8FfgXAybTegdkg4ctRI0G1ZIy/J9LZV9N2RGbQ18YeTzrTy4X8gAAAABJRU5ErkJggg==',
    'base64',
  ),
  'OrchardWidget/Widget.swift': `import WidgetKit
import SwiftUI
@main struct OrchardWidget: WidgetBundle { var body: some Widget { FruitWidget() } }
struct FruitEntry: TimelineEntry { var date = Date(); var left = 0 }
struct FruitProvider: TimelineProvider {
    func placeholder(in context: Context) -> FruitEntry { FruitEntry(left: 4) }
    func getSnapshot(in context: Context, completion: @escaping (FruitEntry) -> Void) { completion(FruitEntry(left: 5)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<FruitEntry>) -> Void) {
        completion(Timeline(entries: [FruitEntry(left: 6)], policy: .never))
    }
}
struct FruitWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "fruit", provider: FruitProvider()) { entry in
            Text("Fruit left: \\(entry.left)").containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Fruit left")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
#Preview("Fruit", as: .systemSmall) { FruitWidget() } timeline: { FruitEntry(left: 7) }
struct HomeView: View { var body: some View { Text("The wrong home") } }
`,
  'OrchardTests/HomeTests.swift': 'struct HomeView: View { var body: some View { Text("A test") } }',
};
const large = Object.fromEntries([
  ...Array.from({ length: 1300 }, (_, i) => [`Big/File${i}.swift`, 'import SwiftUI']),
  ['Small/Small.xcodeproj/project.pbxproj', ''],
  [
    'Small/SmallView.swift',
    'import SwiftUI\nstruct SmallView: View { var body: some View { Text("Small") } }',
  ],
]);
export const repos = {
  'someone/orchard': orchard,
  'someone/large': large,
  'someone/uikit': {
    'App.swift': 'import UIKit\n@main class AppDelegate: UIResponder, UIApplicationDelegate {}',
  },
  'someone/expo': { 'package.json': '{"dependencies":{"expo":"58"}}', 'App.tsx': 'export default 1' },
  'someone/words': { 'README.md': 'Words' },
  // One branch has a slash in its name.
  'someone/branches': orchard,
};
const branches = ['main', 'try/new-home'];

/** `state.limit` uses up GitHub's limit, and `state.down` takes the network away. */
export async function add(context, state = {}) {
  state.asked = [];
  const head = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After',
  };
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => {
    const url = new URL(route.request().url());
    const path = decodeURIComponent(url.pathname);
    state.asked.push(url.host + path);
    if (state.down) return route.abort('internetdisconnected');
    const send = (status, body, more) =>
      route.fulfill({
        status,
        headers: { ...head, ...more },
        ...(typeof body === 'string' ? { body } : { json: body }),
      });
    const files = (name) => repos[name.toLowerCase()];
    const sizes = (all) => Object.entries(all).map(([name, text]) => [name, text.length]);
    if (url.host === 'api.github.com') {
      if (state.limit)
        return send(
          403,
          { message: 'API rate limit exceeded' },
          {
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + 1800),
          },
        );
      const [, name, rest] = path.match(/^\/repos\/([^/]+\/[^/]+)\/(.*)$/) || [];
      const all = name && files(name);
      if (!all) return send(404, { message: 'Not Found' });
      const [, ref] = rest.match(/^commits\/(?:heads\/)?(.*)$/) || [];
      if (ref === 'HEAD' || branches.includes(ref)) return send(200, commit);
      if (ref) return send(422, { message: 'No commit found for SHA: ' + ref });
      const [, start] = rest.match(/^git\/matching-refs\/heads\/(.*)$/) || [];
      if (start)
        return send(
          200,
          branches.filter((one) => one.startsWith(start)).map((one) => ({ ref: 'refs/heads/' + one })),
        );
      if (rest.startsWith('git/matching-refs/')) return send(200, []);
      const [, folder = ''] = rest.match(/^git\/trees\/[0-9a-f]{40}(?::(.*))?$/) || [];
      const inside = sizes(all).filter(([file]) => !folder || file.startsWith(folder + '/'));
      if (!inside.length) return send(404, { message: 'Not Found' });
      return send(200, {
        tree: inside.map(([file, size]) => ({
          path: folder ? file.slice(folder.length + 1) : file,
          size,
          type: 'blob',
          mode: '100644',
        })),
        truncated: false,
      });
    }
    if (url.host === 'data.jsdelivr.com') {
      const [, name] = path.match(/^\/v1\/packages\/gh\/([^@]+)@[0-9a-f]{40}$/) || [];
      const all = name && files(name);
      return all
        ? send(200, { files: sizes(all).map(([file, size]) => ({ name: '/' + file, size })) })
        : send(404, { status: 404 });
    }
    if (url.host === 'raw.githubusercontent.com') {
      const [, name, file] = path.match(/^\/([^/]+\/[^/]+)\/[0-9a-f]{40}\/(.*)$/) || [];
      const body = name && files(name)?.[file];
      return body === undefined
        ? send(404, '404: Not Found')
        : route.fulfill({ body, headers: { ...head, 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    return route.abort();
  });
  return state;
}
