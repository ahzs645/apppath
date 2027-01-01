// The instant Swift preview in the viewer: every sample opens, it reacts to
// touches and typing, and an edit shows without compiling.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { sampleScreens } from './instant/pack.js';
import { answerForGithub } from './instant/test-github.js';

const base = process.env.PAGES_URL;
if (!base) throw Error('Set PAGES_URL to a built Pages site');
const only = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--mute-audio'] });
const errors = [];
// The pages share one browser, so TCGer's files are read once. A check of where
// they come from has a browser of its own.
const shared = await browser.newContext();
await answerForGithub(shared);
async function open(query, size = { width: 402, height: 874 }, github) {
  const page = await (github ? browser : shared).newPage({ viewport: size });
  if (github) page.asked = await answerForGithub(page, github);
  else await page.setViewportSize(size);
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => errors.push(query + ' ' + error.message));
  await page.goto(new URL('lab/instant/?' + query, base).href);
  await page.locator('html[data-instant=ready]').waitFor({ timeout: 40000 });
  return page;
}
// How much of the picture is not the background, so an empty screen fails.
const drawn = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const colours = new Set();
    for (let i = 0; i < data.length; i += 4 * 97)
      colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    return colours.size;
  });
// A screen of our own instead of TCGer, with the boxes of its words.
async function probe(body, files = {}, more = '', [width, height] = [402, 874]) {
  const page = await shared.newPage();
  await page.setViewportSize({ width, height });
  page.on('pageerror', (error) => errors.push('probe ' + error.message));
  const sources = { 'TCGer/Probe.swift': 'import SwiftUI\n' + body, ...files };
  await page.route('**/lab/instant/source.json*', (route) =>
    route.fulfill({ json: { sources, path: '', pictures: [] } }),
  );
  await page.goto(new URL('lab/instant/?file=Probe.swift&view=Probe' + more, base).href);
  await page.locator('html[data-instant=ready]').waitFor({ timeout: 40000 });
  await page.waitForFunction(() => !document.documentElement.dataset.pictures);
  const boxes = await page.evaluate(() => {
    const found = {};
    const visit = (node) => {
      if (node.label && node.frame) found[node.label] ??= node.frame;
      node.children?.forEach(visit);
    };
    window.appPathInstant.tree().forEach(visit);
    return found;
  });
  return { page, boxes };
}
// The colours along a line of the screen, in points: [[colour, from, to], …].
const along = (page, x, y, length, down = false) =>
  page.evaluate(
    ([x, y, length, down]) => {
      const canvas = document.querySelector('canvas');
      const scale = canvas.width / 402;
      const [w, h] = down ? [1, length * scale] : [length * scale, 1];
      const { data } = canvas.getContext('2d').getImageData(x * scale, y * scale, w, h);
      const runs = [];
      for (let i = 0; i < data.length; i += 4) {
        const colour = '#' + [...data.slice(i, i + 3)].map((n) => n.toString(16).padStart(2, '0')).join('');
        const at = i / 4 / scale;
        if (runs.at(-1)?.[0] === colour) runs.at(-1)[2] = at + 1 / scale;
        else runs.push([colour, at, at + 1 / scale]);
      }
      return runs;
    },
    [x, y, length, down],
  );
const near = (value, want, off = 0.8) => assert(Math.abs(value - want) < off, value + ' is not ' + want);
const green = ([colour]) => colour === '#00aa55';
const title = (page) => page.evaluate(() => document.documentElement.dataset.screenTitle);

const checks = {
  async samples() {
    const names = sampleScreens();
    const work = async () => {
      for (let name = names.shift(); name; name = names.shift()) {
        const page = await open('view=' + encodeURIComponent(name));
        assert((await drawn(page)) > 5, name + ' is empty');
        await page.close();
      }
    };
    await Promise.all([work(), work()]);
  },
  // Sizes read from the same views in the iOS 27.2 Simulator.
  async layout() {
    const { page, boxes } = await probe(`struct Probe: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading) { Text("Side one").padding(.horizontal); Text("Side two").padding(.horizontal) }
            VStack(alignment: .leading) { Text("Padded one").padding(.bottom, 8); Text("Padded two").padding(.top, 8) }
            VStack(alignment: .leading) { Text("Over line").font(.largeTitle); Divider(); Text("Under line") }
            Text("Hidden words").redacted(reason: .placeholder)
        }
    }
}`);
    const gap = (above, below) => boxes[below][1] - boxes[above][1] - boxes[above][3];
    near(gap('Side one', 'Side two'), 2);
    near(gap('Padded one', 'Padded two'), 24);
    near(gap('Over line', 'Under line'), 20.6 + 6.7 + 0.5);
    // A bar has one colour, where words have many shades.
    const [x, y, width, height] = boxes['Hidden words'];
    const shades = await page.evaluate(
      ([x, y, width, height]) => {
        const canvas = document.querySelector('canvas');
        const scale = canvas.width / 402;
        const { data } = canvas
          .getContext('2d')
          .getImageData((x + 4) * scale, (y + height / 2) * scale, (width - 8) * scale, 1);
        return new Set(Array.from({ length: data.length / 4 }, (_, i) => data[i * 4])).size;
      },
      [x, y, width, height],
    );
    assert.equal(shades, 1, 'Redacted words show');
    await page.close();
  },
  // Lines, headers and a bar of buttons, as the iOS 27.2 Simulator draws them.
  async lists() {
    const { page, boxes } = await probe(`struct Probe: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Over") {
                    Text("Row one").listRowSeparatorTint(.red)
                    Text("Row two").alignmentGuide(.listRowSeparatorLeading) { _ in 60 }.listRowSeparatorTint(.red)
                    Text("Row three")
                    Text("Row four").listRowSeparator(.hidden)
                    Text("Row five")
                }
            }
            .navigationTitle("Title").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Save", systemImage: "checkmark") {} } }
        }
    }
}`);
    // A row starts 20 points inside its card, which starts 16 from the side.
    near(boxes['Row one'][0], 36);
    const lineUnder = async (row) => {
      const [, y, , height] = boxes[row];
      const runs = await along(page, 200, y + height, 24, true);
      return runs.length > 1 ? y + height + runs[1][1] : undefined;
    };
    const one = await lineUnder('Row one');
    assert(one, 'The first row has no line');
    const two = await lineUnder('Row two');
    // A row hides the lines on both of its sides.
    assert.equal(await lineUnder('Row three'), undefined, 'A hidden line shows');
    assert.equal(await lineUnder('Row four'), undefined, 'A hidden line shows');
    const start = async (y) => 17 + (await along(page, 17, y + 0.1, 200))[1][1];
    near(await start(one), 36);
    near(await start(two), 96);
    // The button that confirms is filled with the accent.
    const [x, y, , height] = boxes.Save;
    const [[fill]] = await along(page, x + 1, y + height / 2, 1);
    assert.match(fill, /^#00[78]/, 'The button is not filled: ' + fill);
    await page.close();
  },
  // A name that the engine did not know was a neutral square.
  async symbols() {
    const names = [
      'bell.badge.plus',
      'wifi.slash',
      'barcode.viewfinder',
      'rectangle.portrait',
      'nothing.like.it',
    ];
    const { page } = await probe(`struct Probe: View {
    var body: some View {
        VStack(spacing: 0) { ForEach(${JSON.stringify(names)}, id: \\.self) { Image(systemName: $0).font(.system(size: 60)).frame(width: 100, height: 100) } }
    }
}`);
    const shapes = await page.evaluate((count) => {
      const canvas = document.querySelector('canvas');
      const scale = canvas.width / 402;
      const top = canvas.height / 2 - (count * 100 * scale) / 2;
      return Array.from({ length: count }, (_, i) => {
        const { data } = canvas
          .getContext('2d')
          .getImageData(151 * scale, top + i * 100 * scale, 100 * scale, 100 * scale);
        let shape = '';
        for (let at = 0; at < data.length; at += 4 * 7) shape += data[at] < 128 ? 1 : 0;
        return shape;
      });
    }, names.length);
    assert.equal(new Set(shapes).size, names.length, 'Two symbols look the same');
    await page.close();
  },
  // Pictures of the app and of the web. Each is a green card in this test.
  async pictures() {
    const home = await open('view=Home');
    await home.waitForFunction(() => {
      const canvas = document.querySelector('canvas');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      let green = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 0 && data[i + 1] === 170 && data[i + 2] === 85) green++;
      return green > 5000;
    });
    assert.deepEqual(
      (await home.evaluate(() => window.appPathInstant.missing())).filter((text) => text.includes('asset')),
      [],
    );
    await home.close();
    const { page, boxes } = await probe(`struct Own<Content: View>: View {
    let url: URL?
    let content: (AsyncImagePhase) -> Content
    init(url: URL?, @ViewBuilder content: @escaping (AsyncImagePhase) -> Content) { self.url = url; self.content = content }
    var body: some View { content(.empty) }
}
struct Probe: View {
    @State private var count = 0
    let url = URL(string: "https://images.pokemontcg.io/one/1.png")
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button("Count \\(count)") { count += 1 }.frame(height: 40)
            AsyncImage(url: url) { $0.resizable().scaledToFit() } placeholder: { Color.red }.frame(height: 88)
            AsyncImage(url: url) { phase in
                if let image = phase.image { image.resizable().scaledToFit() } else { Color.red }
            }.frame(height: 88)
            AsyncImage(url: url, scale: 2)
            Own(url: url) { phase in
                switch phase {
                case .success(let image): image.resizable().scaledToFit()
                default: Color.red
                }
            }.frame(height: 88)
            AsyncImage(url: URL(string: "http://images.pokemontcg.io/one/2.png")) { $0.resizable() } placeholder: { Color.red }
        }.frame(width: 300, alignment: .leading)
    }
}`);
    await page.waitForFunction(() => {
      const canvas = document.querySelector('canvas');
      const scale = canvas.width / 402;
      const { data } = canvas.getContext('2d').getImageData(60 * scale, 0, 1, canvas.height);
      let green = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] === 0 && data[i + 1] === 170) green++;
      return green / scale > 300;
    });
    const [x, y, , height] = boxes['Count 0'];
    const top = y + height / 2 + 20;
    // A card is 63 wide for 88, and half of that at twice the scale.
    for (const [at, width] of [
      [40, 63],
      [130, 63],
      [195, 31.5],
      [260, 63],
    ]) {
      const [first] = await along(page, 51, top + at, 200);
      assert(green(first), 'No picture at ' + at + ': ' + first);
      near(first[2] - first[1], width);
    }
    // Only a safe address is asked for.
    const under = await along(page, 60, top + 88 * 3 + 44 + 20, 1);
    assert(!green(under[0]), 'A picture without https loaded');
    // What the screen knew stays when a picture arrives and later.
    await page.mouse.click(x + 20, y + height / 2);
    await page.locator('#controls [role=button][aria-label="Count 1"]').waitFor({ state: 'attached' });
    await page.close();
  },
  async touch() {
    const page = await open('view=TCGer');
    assert.equal(await page.locator('#controls [role=tab]').count(), 5);
    await page.mouse.click(145, 820);
    await page.waitForFunction(() => document.documentElement.dataset.screenTitle === 'Binders');
    // A keyboard and a recording press the control itself.
    await page.locator('#controls [role=tab]').first().click({ force: true, noWaitAfter: true });
    await page.waitForFunction(() => document.documentElement.dataset.screenTitle !== 'Binders');
    await page.close();
  },
  // A list follows the finger and the wheel.
  async scrolling() {
    const page = await open('view=Settings');
    const first = await page.evaluate(() => document.querySelector('#controls [role=button]').ariaLabel);
    const moved = (low, high) =>
      page.waitForFunction(
        ([name, from, to]) => {
          const el = [...document.querySelectorAll('#controls [role]')].find(
            (item) => item.ariaLabel === name,
          );
          const y = el ? el.getBoundingClientRect().y : -Infinity;
          return y >= from && y <= to;
        },
        [first, low, high],
      );
    const start = await page.evaluate(
      () => document.querySelector('#controls [role=button]').getBoundingClientRect().y,
    );
    await page.mouse.move(200, 600);
    await page.mouse.down();
    await page.mouse.move(200, 560, { steps: 8 });
    await page.mouse.up();
    await moved(-Infinity, start - 20);
    await page.mouse.wheel(0, -900);
    await moved(start - 1, start + 1);
    await page.close();
  },
  async typing() {
    const page = await open('view=Collections');
    const field = page.locator('#controls input').first();
    const { x, y, width, height } = await field.boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2);
    assert(await field.evaluate((el) => el === document.activeElement), 'The field did not take the focus');
    await page.keyboard.type('trade');
    await page.waitForFunction(
      () =>
        ![...document.querySelectorAll('#controls [aria-label]')].some((el) =>
          /Favorites/.test(el.ariaLabel),
        ),
    );
    assert(await page.locator('#controls [aria-label*="Trade"]').count());
    await page.close();
  },
  async binder() {
    const page = await open('view=TCGer');
    await page.mouse.click(137, 820);
    await page.locator('#controls [aria-label="Add"]').waitFor();
    await page.mouse.click(39, 84);
    await page.locator('#controls [aria-label^="New Binder"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('data-presented'), 'menu');
    await page.mouse.click(85, 127);
    const name = page.locator('#controls input[aria-label="Binder Name"]');
    // Loading the card backs can reset sample data. Finish that reload before saving.
    await page.waitForFunction(() => !document.documentElement.dataset.pictures);
    const box = await name.boundingBox();
    // The search box behind the sheet covers this exact point too.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert(await name.evaluate((el) => el === document.activeElement), 'Typing would go behind the sheet');
    await page.keyboard.type('parity');
    await page.locator('#controls [aria-label="Create"]:not([aria-disabled])').waitFor();
    await page.mouse.click(346, 83);
    await page.locator('#controls [aria-label="Create"]').waitFor({ state: 'detached' });
    const search = page.locator('#controls input[aria-label="Search binders"]');
    assert.equal(await search.inputValue(), '', 'Search changed');
    assert(await page.locator('#controls [aria-label^="Favorites"]').count());
    // Search for the new binder. Its position in the list depends on card images.
    const field = await search.boundingBox();
    await page.mouse.click(field.x + field.width / 2, field.y + field.height / 2);
    await page.keyboard.type('parity');
    await page.locator('#controls [aria-label^="parity 0 cards"]').waitFor();
    // The new binder can be on the screen before the search ends.
    await page.locator('#controls [aria-label^="Favorites"]').waitFor({ state: 'detached' });
  },
  // A slider follows the finger, a wheel turns, and the date and colour pickers open.
  async pickers() {
    const { page, boxes } = await probe(`struct Probe: View {
    @State private var size = 20.0
    @State private var edits = 0
    @State private var day = Date(timeIntervalSince1970: 1_760_000_000)
    @State private var colour = Color.blue
    @State private var row = 2
    var body: some View {
        VStack(spacing: 24) {
            Text("Size \\(Int(size.rounded())), \\(edits) edits")
            Slider(value: $size, in: 0...100, onEditingChanged: { _ in edits += 1 }).frame(height: 40)
            DatePicker("Day", selection: $day, displayedComponents: .date)
            ColorPicker("Colour", selection: $colour)
            Picker("Row", selection: $row) { ForEach(0..<9) { Text("Item \\($0)").tag($0) } }.pickerStyle(.wheel)
            Text("Row \\(row)")
        }.padding(.horizontal, 20)
    }
}`);
    const says = (text) =>
      page.waitForFunction(
        (text) => {
          const found = (node) => node.label?.includes(text) || node.children?.some(found);
          return window.appPathInstant.tree().some(found);
        },
        text,
        { timeout: 5000 },
      );
    const drag = async (x, y, toX, toY) => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(toX, toY, { steps: 6 });
      await page.mouse.up();
    };
    const [, y, , height] = boxes['Size 20, 0 edits'];
    const track = y + height + 24 + 20;
    // The knob is 38 wide, so that its middle goes 324 points for the 100.
    await drag(39 + 324 * 0.2, track, 39 + 324 * 0.7, track);
    await says('Size 70, 2 edits');
    const [, item, , tall] = boxes['Item 2'];
    await drag(200, item + tall / 2, 200, item + tall / 2 - 64);
    await says('Row 4');
    const day = Object.keys(boxes).find((label) => label.startsWith('Day '));
    await page.mouse.click(330, boxes[day][1] + boxes[day][3] / 2);
    await says('October 2025');
    await page.mouse.click(200, 30);
    await page.waitForTimeout(500);
    await page.mouse.click(368, boxes.Colour[1] + boxes.Colour[3] / 2);
    await says('Spectrum');
    await page.close();
  },
  // The other fonts come when a text needs them, and not before.
  async fonts() {
    const asked = [];
    const note = (request) => /fonts\/(\w+)/.test(request.url()) && asked.push(RegExp.$1);
    shared.on('request', note);
    const latin = await probe('struct Probe: View { var body: some View { Text("Hello") } }');
    await latin.page.close();
    assert.deepEqual(asked, [], 'A Latin screen asked for a font');
    const { page } = await probe(`struct Probe: View {
    var body: some View { VStack { Text("你好").font(.largeTitle); Text("Serif").fontDesign(.serif) } }
}`);
    await page.waitForFunction(() => !document.documentElement.dataset.fonts);
    assert.deepEqual(asked.sort(), ['han', 'serif']);
    const missing = await page.evaluate(() => window.appPathInstant.missing());
    assert.deepEqual(missing, []);
    // Two characters, not twice the box for a missing one.
    const [one, two] = await page.evaluate(() => {
      const found = (node) => (node.label === '你好' ? node.frame : node.children?.map(found).find(Boolean));
      const [x, y, width, height] = window.appPathInstant.tree().map(found).find(Boolean);
      const canvas = document.querySelector('canvas');
      const scale = canvas.width / 402;
      return [0, width / 2].map((from) =>
        canvas
          .getContext('2d')
          .getImageData((x + from) * scale, y * scale, (width / 2) * scale, height * scale)
          .data.join(),
      );
    });
    assert.notEqual(one, two);
    shared.off('request', note);
    await page.close();
  },
  async settings() {
    const page = await open('view=Home&ap-device=se&ap-scheme=dark&ap-locale=rtl', {
      width: 375,
      height: 667,
    });
    const state = (height) => {
      const at = (label) => {
        const el = [...document.querySelectorAll('#controls *')].find((item) =>
          (item.ariaLabel || item.textContent).startsWith(label),
        );
        return el?.getBoundingClientRect();
      };
      const canvas = document.querySelector('canvas');
      const corner = canvas.getContext('2d').getImageData(3, canvas.height / 2, 1, 1).data[0];
      const text = at('Overview')?.height;
      if (height !== undefined) return text > height * 1.4 && corner > 200;
      return {
        title: at('Dashboard').right,
        size: [parseFloat(canvas.parentElement.style.width), parseFloat(canvas.parentElement.style.height)],
        corner,
        text,
      };
    };
    const first = await page.evaluate(state);
    assert.deepEqual(first.size, [375, 667]);
    assert(first.title > 340, 'The title stays on the left');
    assert(first.corner < 40, 'Dark mode is light');
    assert(first.text > 0);
    await page.evaluate(() => window.AppPathDevice.settings.set({ text: 'AXL', scheme: 'light' }));
    // A second phone may be using the renderer. Wait for the new frame.
    await page.waitForFunction(state, first.text);
    await page.close();
  },
  async tools() {
    const page = await open('view=Collections');
    const found = await page.evaluate(() => {
      const { checks, speech, sourceAt } = window.appPathInstant;
      return { checks: checks(), speech: speech(), source: sourceAt(200, 300) };
    });
    assert(
      found.checks.some(
        ({ kind, place }) => kind === 'contrast' && /CollectionCardView\.swift:\d+$/.test(place),
      ),
    );
    assert(found.speech.some(({ speech }) => /Favorites Binder/.test(speech)));
    assert.match(found.source.lines[0], /^TCGer\/Views\/.+\.swift:\d+$/);
    await page.close();
  },
  // TCGer comes from its own repository: its newest release, else the commit
  // that this site was tested with.
  async versions() {
    const phone = { width: 402, height: 874 };
    const version = (page) => page.evaluate(() => window.appPathInstant.version());
    const tested = await open('view=TCGer', phone, {});
    assert.match((await version(tested)).name, /^TCGer [0-9a-f]{7}$/);
    const count = tested.asked.filter((path) => path.endsWith('.swift')).length;
    assert(count > 100, count + ' Swift files');
    // A second visit has them already.
    tested.asked.length = 0;
    await tested.reload();
    await tested.locator('html[data-instant=ready]').waitFor({ timeout: 40000 });
    assert.deepEqual(tested.asked, []);
    await tested.close();

    const edit = (name, text) =>
      name.endsWith('/CollectionsView.swift')
        ? text.replaceAll('.navigationTitle("Binders")', '.navigationTitle("My shelves")')
        : text;
    const released = await open('view=TCGer', phone, { release: 'v2.0', edit });
    assert.equal((await version(released)).name, 'TCGer v2.0');
    assert.match((await version(released)).url, /\/releases\/tag\/v2\.0$/);
    await released.mouse.click(145, 820);
    await released.waitForFunction(() => document.documentElement.dataset.screenTitle === 'My shelves');
    await released.close();

    // A release that this engine cannot draw.
    const broken = await open('view=TCGer', phone, { release: 'v3.0', edit: () => 'struct {' });
    assert.match((await version(broken)).name, /^TCGer [0-9a-f]{7}$/);
    assert((await drawn(broken)) > 5);
    await broken.close();

    const page = await browser.newPage({ viewport: phone });
    await answerForGithub(page, { down: true });
    await page.goto(new URL('lab/instant/?view=TCGer', base).href);
    await page.locator('#status[data-error]').waitFor();
    assert.match(await page.locator('#status').textContent(), /Could not load TCGer's source from GitHub/);
    await page.close();
  },
  // iOS 27, 26 and 18: what `#available` is true for, and how the bars look.
  // What a person chooses on the phone reaches the app and the drawing.
  async choices() {
    const words = `struct Probe: View {
      @Environment(\\.accessibilityReduceMotion) var still
      @Environment(\\.accessibilityReduceTransparency) var solid
      @Environment(\\.colorSchemeContrast) var contrast
      let day = Date(timeIntervalSince1970: 1_749_462_060)
      var tokyo: String { let f = DateFormatter(); f.timeZone = TimeZone(identifier: "Asia/Tokyo"); f.dateFormat = "HH:mm Z"; return f.string(from: day) }
      var now: String { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd HH:mm"; return f.string(from: Date()) }
      var body: some View { NavigationStack { VStack {
        Color.blue.frame(width: 100, height: 50)
        Text("motion \\(still ? 1 : 0)")
        Text("solid \\(solid ? 1 : 0)")
        Text("contrast \\(contrast == .increased ? 1 : 0)")
        Text("here " + day.formatted(date: .omitted, time: .shortened))
        Text("there " + tokyo)
        Text("now " + now)
      }.toolbar { Button("Add", systemImage: "plus") {} } } } }`;
    const see = async (more) => {
      const { page, boxes } = await probe(words, {}, more);
      const [x, y] = [201, boxes['motion 0']?.[1] ?? boxes['motion 1'][1]];
      const [[blue]] = await along(page, x, y - 40, 1);
      return { page, blue, has: (text) => assert(boxes[text], `${more}: ${text} in ${Object.keys(boxes)}`) };
    };
    const usual = await see('&ap-clock=test&ap-zone=America/Vancouver');
    for (const text of ['motion 0', 'solid 0', 'contrast 0', 'here 2:41\u202fAM', 'there 18:41 +0900'])
      usual.has(text);
    usual.has('now 2026-06-09 09:41');
    assert.equal(usual.blue, '#0088ff');
    assert.equal(await usual.page.locator('#borders i').count(), 0);

    const other = await see(
      '&ap-clock=test&ap-zone=Asia/Kolkata&ap-motion=reduce&ap-transparency=reduce&ap-contrast=more&ap-borders=1',
    );
    for (const text of ['motion 1', 'solid 1', 'contrast 1', 'here 3:11\u202fPM', 'there 18:41 +0900'])
      other.has(text);
    // Apple's blue for Increase Contrast.
    assert.equal(other.blue, '#1e6ef4');
    assert((await other.page.locator('#borders i').count()) > 8);

    // The real clock, and a phone whose own system asks for less motion.
    const { page } = await probe(words, {}, '&ap-zone=Asia/Tokyo');
    const shows = (text) =>
      page.waitForFunction(
        (text) => [...document.querySelectorAll('#controls span')].some((el) => el.textContent === text),
        text,
      );
    const real = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo' }).slice(0, 14);
    assert(
      await page
        .locator('#controls span')
        .evaluateAll((all, real) => all.some((el) => el.textContent.startsWith('now ' + real)), real),
      real,
    );
    await shows('motion 0');
    await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' });
    await shows('motion 1');
    await shows('contrast 1');
    for (const one of [usual.page, other.page, page]) await one.close();
  },
  // The glass of a bar: clear, tinted and solid. A strong colour is behind it.
  async glass() {
    const words = `struct Probe: View { var body: some View { TabView { Color.red.ignoresSafeArea().tabItem { Text("One") }
      Text("Two").tabItem { Text("Two") } } } }`;
    const seen = {};
    for (const [name, more] of Object.entries({
      clear: '',
      tinted: '&ap-glass=tinted',
      half: '&ap-glass=tinted&ap-tint=60',
      solid: '&ap-transparency=reduce',
    })) {
      const { page, boxes } = await probe(words, {}, more);
      const [x, y, width] = boxes.Two;
      const [[colour]] = await along(page, x + width - 16, y + 27, 1);
      // How much of the other channels is there: red lets none through.
      seen[name] = parseInt(colour.slice(3, 5), 16);
      await page.close();
    }
    assert.equal(seen.solid, 255);
    assert(seen.clear < seen.half && seen.half < seen.tinted && seen.tinted < 255, JSON.stringify(seen));
  },
  async systems() {
    const words = `struct Probe: View {
      var name: String { if #available(iOS 27, *) { "new" } else if #available(iOS 26, *) { "glass" } else { "flat" } }
      var body: some View { TabView { Text(name + " " + UIDevice.current.systemVersion).tabItem { Text("First") }
        Text("Two").tabItem { Text("Second") } } } }`;
    for (const [ios, text, device, size] of [
      ['27', 'new 27.2', '17-pro', [402, 874]],
      ['26', 'glass 26.5', '17-pro', [402, 874]],
      ['18', 'flat 18.7', '17-pro', [402, 874]],
      ['27', 'new 27.2', 'se', [375, 667]],
    ]) {
      const { page, boxes } = await probe(words, {}, `&ap-ios=${ios}&ap-device=${device}`, size);
      assert(boxes[text], `${ios}: ${Object.keys(boxes)}`);
      const [, top, , height] = boxes.First;
      const below = size[1] - top - height;
      // The glass bar floats 21 points over the edge, also on a phone with a Home button.
      if (ios !== '18') assert(below >= 21 && below < 60, `${device} ${ios}: ${below}`);
      await page.close();
    }
  },
  async edits() {
    const page = await open('view=TCGer');
    const worth = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('#controls *')].filter((el) =>
            /\$[1-9]/.test(el.ariaLabel || el.textContent),
          ).length,
      );
    const before = await worth();
    assert(before > 0);
    const kept = await page.evaluate(async () => {
      const { own } = await (await fetch('./source.json')).json();
      const [[path, text]] = Object.entries(own);
      return window.appPathInstant.update({ [path]: text + '\n// An edit' });
    });
    assert(!kept.error, kept.error);
    await page.waitForTimeout(600);
    assert.equal(await worth(), before, 'The edit lost the sample cards');
    await page.mouse.click(145, 820);
    const result = await page.evaluate(async () => {
      const { repo, path: folder, commit, files: names } = await (await fetch('./source.json')).json();
      const name = names.find((name) => name.endsWith('/CollectionsView.swift'));
      const path = 'TCGer/' + name;
      const address = `https://raw.githubusercontent.com/${repo}/${commit}/${folder}/${name}`;
      const files = { [path]: await (await fetch(address)).text() };
      const { update } = window.appPathInstant;
      const good = update({
        [path]: files[path].replace('.navigationTitle("Binders")', '.navigationTitle("My shelves")'),
      });
      const bad = update({
        [path]: files[path].replace('var body: some View {', 'var body: some View { VStack( {'),
      });
      return { changed: files[path].includes('.navigationTitle("Binders")'), good, bad };
    });
    assert(result.changed, 'The sample edit no longer matches TCGer');
    assert(result.good.used && result.good.ms < 3000, JSON.stringify(result.good));
    assert.match(result.bad.error, /CollectionsView\.swift:\d+\n/);
    await page.waitForTimeout(500);
    // The mistake leaves the last good screen, still on the same tab.
    assert.equal(await title(page), 'My shelves');
    console.log('  An edit took', result.good.ms, 'ms');
    await page.close();
  },
};
try {
  // The first page keeps the files for the others.
  await (await open('view=Home')).close();
  const waiting = Object.entries(checks).filter(([name]) => !only || name === only);
  const run = async () => {
    for (let next; (next = waiting.shift());) {
      const [name, check] = next;
      await check().catch((error) => {
        throw Object.assign(error, { message: name + ': ' + error.message });
      });
      console.log('OK', name);
    }
  };
  // Each page runs an engine, so only a few are open at once.
  await Promise.all([run(), run()]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
